import { Player, Stance } from '../actors/player';
import { GUEST } from '../actors/robe';
import type { Game } from '../game';
import type { GameData } from '../settings';
import { journal } from '../journal';
import { Door, Wire, knock, newCode, openDoor } from './link';
import { FromGuest, FromHost, Gazette, HostPose, PROTOCOL, Welcome, pack, readHostPose, readStance, towardHour, unpack, visitOf } from './messages';
import type { Progress } from '../gameplay/progress';
import { stats } from '../stats';

/** Secondes entre deux nouvelles : des gestes, et de la clairière. */
const STEP = 1 / 15, NEWS = 2.5;
/** Sans nouvelles depuis ce temps, l'autre a mis en pause ou regarde ailleurs. */
const SILENT = 4;

/** L'autre promeneur, tel qu'on le voit. */
export class Friend {
  readonly body: Player;
  private last: Stance | null = null;
  private age = 0;

  constructor(private game: Game, guest: boolean) {
    this.body = new Player(game.world, guest ? GUEST : undefined);
  }

  hear(stance: Stance) {
    if (!this.last) {
      this.body.position.set(stance.x, stance.y, stance.z);
      this.game.scene.add(this.body.group, this.body.track.mesh);
    }
    this.last = stance;
    this.age = 0;
  }

  get here() {
    return !!this.last;
  }

  get silent() {
    return this.age > SILENT;
  }

  update(dt: number, time: number) {
    this.age += dt;
    if (this.last) this.body.mimic(dt, time, this.last, this.age);
  }

  leave() {
    this.last = null;
    this.body.group.removeFromParent();
    this.body.track.mesh.removeFromParent();
  }
}

/** Ce que l'interface a besoin de savoir d'une balade à deux. */
export interface Stroll {
  readonly friend: Friend | null;
  update(dt: number, time: number): void;
  close(): void;
}

/** Chez soi : on ouvre la porte, on raconte la clairière. */
export class Hosting implements Stroll {
  friend: Friend | null = null;
  code = '';
  onChange: () => void = () => {};
  private door: Door | null = null;
  private wire: Wire | null = null;
  private gazette = new Gazette();
  private step = 0;
  private news = 0;
  private telling = false;

  constructor(private game: Game) {}

  async open() {
    // Un code déjà pris par quelqu'un d'autre : on en tire un nouveau.
    for (let tries = 0; !this.door; tries++) {
      this.code = newCode();
      try {
        this.door = await openDoor(this.code, (wire) => this.greet(wire));
      } catch (error) {
        if ((error as { type?: string }).type !== 'unavailable-id' || tries > 3) throw error;
      }
    }
  }

  private get pose(): HostPose {
    const { player, companion, weather, hour } = this.game, { x, z } = companion.position;
    return { me: player.stance, trunk: { x, z, turn: companion.turn, open: companion.opened }, hour, sky: weather.current };
  }

  private greet(wire: Wire) {
    const say = (message: FromHost) => wire.send(message);
    // Une seule place à côté de la malle.
    if (this.wire) {
      say({ kind: 'complet' });
      setTimeout(() => wire.close(), 1000);
      return;
    }
    this.wire = wire;
    const friend = new Friend(this.game, true);
    wire.onClose = () => {
      clearTimeout(idle);
      friend.leave();
      this.wire = this.friend = this.game.companion.friend = null;
      this.onChange();
    };
    // Quelqu'un qui n'entre pas ne garde pas la place.
    const idle = setTimeout(() => wire.close(), 60000);
    wire.onMessage = (raw) => {
      const message = raw as FromGuest;
      if (message?.kind === 'bonjour') void this.tellAll(wire);
      else if (message?.kind === 'pas') {
        const stance = readStance(message.pose);
        if (!stance) return;
        friend.hear(stance);
        if (this.friend) return;
        clearTimeout(idle);
        this.friend = friend;
        this.game.companion.friend = friend.body.position;
        stats.count('balade/a-deux');
        this.onChange();
      }
    };
  }

  /** Tout, une fois ; ensuite seulement ce qui change. */
  private async tellAll(wire: Wire) {
    this.gazette = new Gazette();
    this.news = NEWS;
    const welcome: Welcome = { protocol: PROTOCOL, seed: this.game.data.seed, pose: this.pose };
    wire.send({ kind: 'accueil', welcome, world: await pack(this.gazette.next(this.game.gameplay.progress)!) } satisfies FromHost);
  }

  update(dt: number, time: number) {
    this.friend?.update(dt, time);
    const { wire } = this;
    if (!wire || !this.friend) return;
    if ((this.step -= dt) <= 0) {
      this.step = STEP;
      wire.send({ kind: 'pas', pose: this.pose } satisfies FromHost);
    }
    if ((this.news -= dt) > 0 || this.telling) return;
    this.news = NEWS;
    const text = this.gazette.next(this.game.gameplay.progress);
    if (!text) return;
    this.telling = true;
    void pack(text).then((world) => wire.send({ kind: 'monde', world } satisfies FromHost)).catch((error) => journal.note(error, 'balade')).finally(() => (this.telling = false));
  }

  /** Raccompagne l'invité et ferme la porte. */
  close() {
    this.wire?.close();
    this.door?.close();
  }
}

/** Chez l'autre : on reçoit la clairière, on montre où l'on marche. */
export class Visit implements Stroll {
  friend: Friend | null = null;
  onEnd: () => void = () => {};
  private pose: HostPose;
  private game: Game | null = null;
  private waiting: Partial<Progress>[] = [];
  private queue = Promise.resolve();
  private step = 0;
  private over = false;

  private constructor(private wire: Wire, private welcome: Welcome, private world: Partial<Progress>) {
    this.pose = welcome.pose;
    wire.onMessage = (raw) => this.hear(raw as FromHost);
    wire.onClose = () => {
      this.over = true;
      this.onEnd();
    };
  }

  /** Lève une erreur lisible si on ne peut pas entrer. */
  static async join(code: string): Promise<Visit> {
    const wire = await knock(code).catch(() => {
      throw new Error("Personne ne répond. Vérifie le code avec ton ami : il change chaque fois que son jeu se ferme.");
    });
    return new Promise((resolve, reject) => {
      const fail = (text: string) => {
        clearTimeout(late);
        wire.onClose = () => {};
        wire.close();
        reject(new Error(text));
      };
      const late = setTimeout(() => fail('La clairière met trop de temps à arriver. Recharge la page pour réessayer.'), 25000);
      wire.onClose = () => fail('La liaison s\'est coupée. Recharge la page pour réessayer.');
      wire.onMessage = async (raw) => {
        const message = raw as FromHost;
        if (message?.kind === 'complet') return fail('Vous êtes déjà deux dans cette clairière.');
        if (message?.kind !== 'accueil') return;
        const { welcome, world } = message, pose = readHostPose(welcome?.pose);
        if (welcome?.protocol !== PROTOCOL || !pose) return fail('Vous n\'avez pas la même version du jeu. Rechargez la page tous les deux.');
        try {
          const whole = await unpack(world);
          clearTimeout(late);
          resolve(new Visit(wire, { ...welcome, seed: String(welcome.seed).slice(0, 40), pose }, whole));
        } catch {
          fail('La clairière est arrivée abîmée. Recharge la page pour réessayer.');
        }
      };
      wire.send({ kind: 'bonjour', protocol: PROTOCOL } satisfies FromGuest);
    });
  }

  /** La partie à ouvrir : la clairière de l'hôte, avec les réglages de l'invité. */
  data(own: GameData): GameData {
    const { seed, pose: { me, hour, sky } } = this.welcome;
    return { seed, hour, player: { x: me.x + 1.6, z: me.z + 0.6 }, progress: visitOf(this.world), settings: { ...own.settings, timeFlows: false, sky } };
  }

  enter(game: Game) {
    this.game = game;
    game.gameplay.visiting = true;
    game.companion.led = this.pose.trunk;
    this.friend = new Friend(game, false);
    this.friend.hear(this.pose.me);
    if (this.over) this.onEnd();
  }

  private hear(message: FromHost) {
    if (message?.kind === 'pas') {
      const pose = readHostPose(message.pose);
      if (!pose) return;
      this.pose = pose;
      this.friend?.hear(pose.me);
    } else if (message?.kind === 'monde') {
      const { world } = message;
      // L'ordre compte : une nouvelle ne double jamais la précédente.
      this.queue = this.queue.then(async () => void this.waiting.push(await unpack(world))).catch((error) => journal.note(error, 'balade'));
    }
  }

  update(dt: number, time: number) {
    const { game, pose, friend } = this;
    if (!game || !friend) return;
    for (const news of this.waiting.splice(0)) game.gameplay.receive(news);
    game.companion.led = pose.trunk;
    if (pose.trunk.open) game.companion.open(0.25);
    game.hour = towardHour(game.hour, pose.hour, 1 - Math.exp(-3 * dt));
    game.weather.choice = pose.sky;
    friend.update(dt, time);
    if ((this.step -= dt) > 0) return;
    this.step = STEP;
    this.wire.send({ kind: 'pas', pose: game.player.stance } satisfies FromGuest);
  }

  close() {
    this.over = true;
    this.wire.onClose = () => {};
    this.wire.close();
  }
}
