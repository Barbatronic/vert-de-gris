import type { Stance } from '../actors/player';
import type { Lead } from '../actors/companion';
import { Progress, completeProgress, newProgress } from '../gameplay/progress';
import { SKIES, SkyName } from '../render/weather';

/** À augmenter dès qu'un message change de forme : deux versions différentes ne se comprennent pas. */
export const PROTOCOL = 1;

/** L'hôte, plusieurs fois par seconde : lui, la malle, l'heure et le ciel. */
export interface HostPose { me: Stance; trunk: Lead & { open: boolean }; hour: number; sky: SkyName }

export interface Welcome { protocol: number; seed: string; pose: HostPose }

export type FromHost =
  | { kind: 'accueil'; welcome: Welcome; world: Uint8Array | string }
  | { kind: 'pas'; pose: HostPose }
  | { kind: 'monde'; world: Uint8Array | string }
  | { kind: 'complet' };

export type FromGuest = { kind: 'bonjour'; protocol: number } | { kind: 'pas'; pose: Stance };

/** Ce qui se voit dans la clairière. Le carnet, les dessins et le contenu de la malle restent chez l'hôte. */
const SHARED = ['beds', 'dropped', 'placed', 'logs', 'places', 'energy', 'ponds', 'healed', 'camp', 'hatches', 'taken', 'fitted', 'machines', 'day', 'lamp', 'lantern', 'asleep', 'rules'] as const satisfies readonly (keyof Progress)[];

/** Le millimètre suffit, et le message est deux fois plus court. */
const short = (value: unknown) => JSON.stringify(value, (_, v: unknown) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v));

/** Ne raconte que ce qui a changé depuis la dernière fois. */
export class Gazette {
  private told = new Map<string, string>();

  /** Un texte JSON, ou null s'il n'y a rien de neuf. */
  next(progress: Progress): string | null {
    const parts: string[] = [], eco: string[] = [];
    const tell = (into: string[], group: string, key: string, value: unknown) => {
      const text = short(value) ?? 'null';
      if (this.told.get(group + key) === text) return;
      this.told.set(group + key, text);
      into.push(`"${key}":${text}`);
    };
    for (const key of SHARED) tell(parts, '', key, progress[key]);
    const { life, bank: _bank, wish: _wish, ...rest } = progress.eco;
    // La vie du sol change partout à la fois : deux chiffres la rendent plus calme.
    tell(eco, 'eco.', 'life', life.map((l) => Math.round(l * 100) / 100));
    for (const [key, value] of Object.entries(rest)) if (key !== 'age' && value !== undefined) tell(eco, 'eco.', key, value);
    if (eco.length) parts.push(`"eco":{${eco.join()}}`);
    return parts.length ? `{${parts.join()}}` : null;
  }
}

/** La partie d'un invité : la clairière de l'hôte, et un carnet vide qui ne sera jamais gardé. */
export function visitOf(world: Partial<Progress>): Progress {
  const fresh = newProgress();
  return completeProgress({ ...fresh, ...world, eco: { ...fresh.eco, ...world.eco }, intro: 'libre' });
}

const REACH = 200;
const real = (v: unknown, most = REACH) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-most, Math.min(most, v)) : 0);

/** Un message vient d'un autre ordinateur : on n'y prend que des nombres et des oui ou non. */
export function readStance(raw: unknown): Stance | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  if (typeof s.x !== 'number' || typeof s.z !== 'number') return null;
  return {
    x: real(s.x), y: real(s.y), z: real(s.z), vx: real(s.vx, 12), vy: real(s.vy, 30), vz: real(s.vz, 12), turn: real(s.turn, 1000), look: real(s.look, 1.05),
    grounded: s.grounded !== false, sitting: s.sitting === true, bench: s.bench === true, painting: s.painting === true,
  };
}

export function readHostPose(raw: unknown): HostPose | null {
  const p = raw as Partial<HostPose> | null, me = readStance(p?.me);
  if (!p || !me || !p.trunk) return null;
  const { trunk } = p;
  return { me, trunk: { x: real(trunk.x), z: real(trunk.z), turn: real(trunk.turn, 1000), open: trunk.open === true }, hour: ((real(p.hour, 24) % 24) + 24) % 24, sky: typeof p.sky === 'string' && Object.hasOwn(SKIES, p.sky) ? p.sky : 'clair' };
}

/** Avance vers une heure par le chemin le plus court : minuit n'est pas un mur. */
export function towardHour(from: number, to: number, share: number): number {
  const gap = ((((to - from) % 24) + 36) % 24) - 12;
  return (((from + gap * share) % 24) + 24) % 24;
}

const stream = async (data: BlobPart, through: CompressionStream | DecompressionStream) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(through as ReadableWritablePair<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>)).arrayBuffer());

/** Environ cinq fois plus léger. Un vieux navigateur envoie le texte tel quel. */
export const pack = async (text: string): Promise<Uint8Array | string> => (typeof CompressionStream === 'undefined' ? text : stream(text, new CompressionStream('gzip')));

export async function unpack(data: unknown): Promise<Partial<Progress>> {
  if (typeof data === 'string') return JSON.parse(data);
  const bytes = data instanceof Uint8Array ? data.slice() : new Uint8Array(data as ArrayBuffer);
  return JSON.parse(new TextDecoder().decode(await stream(bytes, new DecompressionStream('gzip'))));
}
