import { FileStore, SaveStore } from '@shared/save';
import { Progress, completeProgress, newProgress, upgradeProgress } from './gameplay/progress';
import type { SkyChoice } from './render/weather';
import type { Clicks } from './gameplay/mouse-play';
import { CLEARING } from './world/clearing';

export interface Quality {
  label: string;
  /** Hauteur de l'image de base, avant agrandissement. */
  height: number;
  samples: number;
  shadow: number;
  grass: number;
  /** Densité du feuillage. */
  leaves: number;
  shafts: number;
  motes: number;
  drops: number;
  vapour: number;
}

export const QUALITIES = {
  legere: { label: 'Légère', height: 360, samples: 0, shadow: 1024, grass: 14000, leaves: 0.6, shafts: 10, motes: 160, drops: 500, vapour: 70 },
  normale: { label: 'Normale', height: 480, samples: 4, shadow: 2048, grass: 32000, leaves: 1, shafts: 16, motes: 260, drops: 900, vapour: 120 },
  belle: { label: 'Belle', height: 720, samples: 4, shadow: 2048, grass: 60000, leaves: 1.7, shafts: 20, motes: 360, drops: 1300, vapour: 170 },
} satisfies Record<string, Quality>;

export type QualityName = keyof typeof QUALITIES;

export interface GameData {
  seed: string;
  hour: number;
  player: { x: number; z: number };
  progress: Progress;
  settings: { quality: QualityName; sound: boolean; timeFlows: boolean; sky: SkyChoice; /** Allège l'image tout seul si le jeu rame. */ adapt?: boolean; /** Volumes, de 0 à 1. */ ambience?: number; tune?: number; /** Premier essai des commandes à deux boutons, remplacé par `clicks`. */ split?: boolean; clicks?: Clicks; /** Longue-vue : sens inversé, à l'horizontale et à la verticale. */ flipX?: boolean; flipY?: boolean };
}

// Nom de code d'origine : le changer ferait perdre les parties déjà enregistrées.
/** Aquarelles du carnet : une image par page, hors de la partie. */
export const pictures = new FileStore('regain');

/** Trois chiffres suffisent pour la vie du sol : la partie enregistrée reste légère. */
export const slim = (progress: Progress): Progress => ({ ...progress, eco: { ...progress.eco, life: progress.eco.life.map((l) => Math.round(l * 1000) / 1000) } });

export const saves = new SaveStore<GameData>({
  game: 'regain',
  version: 20,
  migrate: (data) => {
    const old = data as Partial<GameData>;
    return old.progress ? { ...old, progress: upgradeProgress(old.progress) } : old;
  },
  complete: (data) => ({ ...data, progress: completeProgress(data.progress) }),
  defaults: () => ({
    seed: 'mousse',
    // En fin de matinée : cinq minutes de jour pour comprendre, avant la première nuit.
    hour: 11,
    player: { ...CLEARING.start },
    progress: newProgress(),
    settings: { quality: globalThis.matchMedia?.('(pointer: coarse)').matches ? 'legere' : 'normale', sound: true, timeFlows: true, sky: 'auto' },
  }),
});

/** Une partie d'essai vit à part, le temps de cet onglet : la vraie n'est jamais touchée. */
const TRIAL_KEY = 'regain/essai';
const session = (use: (s: Storage) => string | null): string | null => {
  try {
    return use(sessionStorage);
  } catch {
    return null;
  }
};
/** Les réglages de la partie d'essai en cours, ou null dans la vraie partie. */
export const trialNote = session((s) => s.getItem(TRIAL_KEY));
/** Faux si le navigateur refuse de retenir. */
export const noteTrial = (note: string) => session((s) => (s.setItem(TRIAL_KEY, note), s.getItem(TRIAL_KEY))) === note;
export const forgetTrial = () => session((s) => (s.removeItem(TRIAL_KEY), null));
/** Où s'enregistre la partie ouverte dans cet onglet. */
export const SLOT = trialNote === null ? 'auto' : 'essai';

/** Donne la partie en fichier, dessins compris. */
export async function download(data: GameData, images: string[]) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([saves.exportText(data, await pictures.pack(images))], { type: 'application/json' }));
  link.download = 'vert-de-gris-sauvegarde.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
