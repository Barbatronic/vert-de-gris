import { Rules, defaultRules } from './eco';

/** Façon de vivre la partie, choisie en la commençant (idée de Barbatronic). */
export type Level = 'balade' | 'aventure' | 'survie';

export interface LevelInfo {
  label: string;
  text: string;
  /** Force du vent sec et de la rouille sur les rouages : 0, ils n'y peuvent rien. */
  harsh: number;
  /** Règles de la prairie qui changent ; les autres restent celles d'origine. */
  rules: Partial<Rules>;
}

export const LEVELS: Record<Level, LevelInfo> = {
  balade: {
    label: 'Balade',
    text: "La lanterne tient toute la nuit, rien ne rouille, et la terre met trois fois plus de temps à mourir.",
    harsh: 0,
    rules: { lampNight: 400, lampDry: 200, soilDown: 0.3, growth: 1.3, wind: 1.5 },
  },
  aventure: {
    label: 'Aventure',
    text: "Le jeu classique, tel qu'il a été pensé.",
    harsh: 1,
    rules: {},
  },
  survie: {
    label: 'Survie',
    text: "Une lanterne plus faible, un vent rude, et plus aucune graine portée par le vent.",
    harsh: 1.6,
    rules: { lampNight: 170, lampDry: 55, soilDown: 1.3, wind: 0 },
  },
};

export const rulesOf = (level: Level): Rules => ({ ...defaultRules(), ...LEVELS[level].rules });
