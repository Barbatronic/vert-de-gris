/**
 * Clavier, souris et manette réunis en intentions de jeu.
 * Les touches sont lues par position physique : ZQSD et WASD marchent sans réglage.
 */
const KEYS = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  run: ['ShiftLeft', 'ShiftRight'],
  jump: ['Space'],
  act: ['KeyE', 'Enter'],
  bag: ['KeyI', 'Tab'],
  menu: ['Escape'],
  options: ['KeyO'],
  pause: ['KeyP', 'Pause'],
  book: ['KeyH', 'KeyC'],
  sit: ['KeyR'],
} as const;

// Numéros de boutons de la « Standard Gamepad ».
const PAD = { run: [7, 5], jump: [0], act: [2], bag: [3], book: [8], sit: [1], menu: [9] } as const;

export type Button = 'run' | 'jump' | 'act' | 'bag' | 'menu' | 'book' | 'sit' | 'options' | 'pause' | 'click' | 'hold' | 'aside';

/** Déplacement, en pixels, à partir duquel un clic devient un glissement. */
/** Durée d'un appui maintenu, en secondes. */
export const HOLD = 0.45;
const DRAG_FROM = 7, SWIPE_FROM = 12;

const deadzone = (v: number) => (Math.abs(v) < 0.18 ? 0 : v);

export class Input {
  readonly move = { x: 0, y: 0 };
  /** Rotation et zoom demandés depuis la dernière image. */
  readonly look = { turn: 0, tilt: 0, zoom: 0, /** Hauteur de la caméra : clic droit glissé, ou deux doigts. */ rise: 0 };
  usingPad = false;
  usingMouse = false;
  /** Joue au doigt : cibles plus larges, pas de touches à afficher. */
  usingTouch = false;
  /** Curseur sur la scène, de 0 à 1. */
  readonly pointer = { x: 0.5, y: 0.5, over: false, turning: false, /** Depuis combien de temps on appuie sans bouger, en part de HOLD. */ held: 0 };

  private held = new Set<string>();
  private pressed = new Set<Button>();
  private padDown = new Set<Button>();
  /** Sens du glissé vertical de la souris : -1, glisser vers le bas baisse les yeux. */
  tiltSense: 1 | -1 = 1;
  /** Bouton de la souris qui agit quand on le garde appuyé : 0 à gauche, 2 à droite. */
  holdButton: 0 | 2 = 0;
  private pressing = false;
  private consumed = false;
  private drag = 0;
  private dragY = 0;
  private wheel = 0;
  /** Doigts posés sur la scène, et écart entre les deux premiers. */
  private fingers = new Map<number, { x: number; y: number }>();
  private spread = 0;
  private middle = 0;
  private lift = 0;

  constructor(surface: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (isTyping(e.target)) return;
      if (!e.repeat) {
        for (const b of ['jump', 'act', 'bag', 'menu', 'book', 'sit', 'options', 'pause'] as const) {
          if ((KEYS[b] as readonly string[]).includes(e.code)) this.pressed.add(b);
        }
      }
      if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault();
      this.held.add(e.code);
      this.usingPad = this.usingMouse = false;
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => {
      this.held.clear();
      this.pointer.turning = false;
    });

    // Clic court : agir ou se déplacer. Bouton maintenu et souris qui glisse : tourner la caméra.
    let start: { x: number; left: boolean; lastX: number; lastY: number; y: number } | null = null;
    const locate = (e: PointerEvent) => {
      const box = surface.getBoundingClientRect();
      this.pointer.x = (e.clientX - box.left) / Math.max(1, box.width);
      this.pointer.y = (e.clientY - box.top) / Math.max(1, box.height);
      this.pointer.over = true;
    };
    surface.addEventListener('pointerdown', (e) => {
      this.usingTouch = e.pointerType === 'touch';
      if (this.usingTouch) this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.fingers.size > 1) {
        // Deuxième doigt : on pince pour zoomer, le premier ne compte plus comme un appui.
        this.spread = this.gap();
        this.middle = this.mid();
        this.pointer.turning = true;
        surface.setPointerCapture(e.pointerId);
        return;
      }
      if (start) return;
      surface.setPointerCapture(e.pointerId);
      locate(e);
      start = { x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, left: e.button === 0 };
      this.usingMouse = true;
      this.usingPad = false;
      this.pressing = this.usingTouch || e.button === this.holdButton;
      this.consumed = false;
      this.pointer.held = 0;
      if (e.button !== 0) e.preventDefault();
    });
    surface.addEventListener('pointermove', (e) => {
      const finger = this.fingers.get(e.pointerId);
      if (finger) Object.assign(finger, { x: e.clientX, y: e.clientY });
      if (this.fingers.size > 1) {
        const gap = this.gap();
        this.wheel += (this.spread - gap) / 45;
        this.spread = gap;
        const middle = this.mid();
        this.lift += middle - this.middle;
        this.middle = middle;
        return;
      }
      locate(e);
      if (!start) return;
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > (this.usingTouch ? SWIPE_FROM : DRAG_FROM)) this.pointer.turning = true;
      if (this.pointer.turning) {
        this.drag += e.clientX - start.lastX;
        this.dragY += e.clientY - start.lastY;
        if (!start.left) this.lift += e.clientY - start.lastY;
      }
      start.lastX = e.clientX;
      start.lastY = e.clientY;
    });
    surface.addEventListener('pointerleave', () => (this.pointer.over = false));
    surface.addEventListener('pointerup', (e) => {
      const pinched = this.fingers.size > 1;
      this.fingers.delete(e.pointerId);
      if (pinched || (this.fingers.size === 0 && this.spread)) {
        // Fin du pincement : on attend que tous les doigts soient levés.
        this.pressing = false;
        if (!this.fingers.size) {
          this.spread = 0;
          this.pointer.turning = false;
        }
        start = null;
        return;
      }
      locate(e);
      if (start?.left && !this.pointer.turning && !this.consumed) this.pressed.add('click');
      // Clic droit bref, sans glisser.
      if (start && !start.left && !this.pointer.turning && !this.usingTouch && !this.consumed) this.pressed.add('aside');
      this.pressing = false;
      start = null;
      this.pointer.turning = false;
    });
    surface.addEventListener('pointercancel', () => {
      this.pressing = false;
      this.fingers.clear();
      this.spread = 0;
      start = null;
      this.pointer.turning = false;
    });
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
    surface.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.wheel += Math.sign(e.deltaY);
    }, { passive: false });
  }

  /** À appeler une fois par image, avant de lire les valeurs. */
  poll(dt: number) {
    // Appui maintenu sans glisser : un geste volontaire, différent du simple clic.
    if (this.pressing && !this.pointer.turning && !this.consumed) {
      this.pointer.held = Math.min(1, this.pointer.held + dt / HOLD);
      if (this.pointer.held >= 1) {
        this.consumed = true;
        this.pressed.add('hold');
      }
    } else this.pointer.held = 0;
    let x = Number(this.any('right')) - Number(this.any('left'));
    let y = Number(this.any('down')) - Number(this.any('up'));
    this.look.turn = this.drag * -0.005;
    this.look.tilt = this.dragY * 0.003 * this.tiltSense;
    this.look.zoom = this.wheel * 0.12;
    this.look.rise = this.lift * 0.005;
    this.drag = this.dragY = this.wheel = this.lift = 0;

    const pad = this.pad();
    if (pad) {
      const px = deadzone(pad.axes[0] ?? 0), py = deadzone(pad.axes[1] ?? 0);
      if (px || py) {
        x = px;
        y = py;
        this.usingPad = true;
      }
      this.look.turn -= deadzone(pad.axes[2] ?? 0) * 2 * dt;
      this.look.zoom += deadzone(pad.axes[3] ?? 0) * 1.2 * dt;
      for (const b of ['jump', 'act', 'bag', 'menu', 'book', 'sit'] as const) {
        const down = PAD[b].some((i) => pad.buttons[i]?.pressed);
        if (down && !this.padDown.has(b)) {
          this.pressed.add(b);
          this.usingPad = true;
        }
        if (down) this.padDown.add(b);
        else this.padDown.delete(b);
      }
    }
    const length = Math.hypot(x, y);
    this.move.x = length > 1 ? x / length : x;
    this.move.y = length > 1 ? y / length : y;
  }

  /** Oublie tout ce qui vient d'être pressé : rien ne doit partir tout seul à la reprise. */
  flush() {
    this.pressed.clear();
    this.drag = this.dragY = this.wheel = this.lift = 0;
    Object.assign(this.look, { turn: 0, tilt: 0, zoom: 0, rise: 0 });
    this.pressing = false;
    this.pointer.held = 0;
  }

  private mid() {
    const [a, b] = [...this.fingers.values()];
    return (a.y + b.y) / 2;
  }

  private gap() {
    const [a, b] = [...this.fingers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  isHeld(button: 'run' | 'jump' | 'act'): boolean {
    return this.any(button) || !!this.pad()?.buttons.some((b, i) => b.pressed && (PAD[button] as readonly number[]).includes(i));
  }

  /** Vrai une seule fois par appui. */
  take(button: Button): boolean {
    return this.pressed.delete(button);
  }

  private any(action: keyof typeof KEYS) {
    return KEYS[action].some((code) => this.held.has(code));
  }

  private pad(): Gamepad | null {
    try {
      return navigator.getGamepads?.().find((p) => p?.connected) ?? null;
    } catch {
      return null; // Certaines pages intégrées interdisent la manette.
    }
  }
}

function isTyping(target: EventTarget | null) {
  return target instanceof HTMLElement && !!target.closest('input, textarea, select, dialog');
}
