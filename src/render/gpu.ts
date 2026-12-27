/** « ANGLE (NVIDIA, NVIDIA GeForce RTX 2060 (0x1F08) Direct3D11 vs_5_0 ps_5_0, D3D11) » devient « NVIDIA GeForce RTX 2060 ». */
export function gpuName(card: string): string {
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(card)) return 'sans carte graphique !';
  const inside = /^ANGLE \((.*)\)$/.exec(card.trim())?.[1] ?? card, part = inside.split(', ')[1] ?? inside;
  return part.replace(/^ANGLE Metal Renderer: /, '').replace(/^Mesa /, '').replace(/ ?(\(0x[0-9a-f]+\)|Direct3D|OpenGL|\/PCIe).*$/i, '').trim() || card;
}

/** Une petite puce intégrée : sur un portable, il y a souvent une vraie carte à côté, qui ne sert pas. */
export const isSmall = (name: string) => /intel|uhd|iris|sans carte|radeon\(tm\) graphics|vega \d/i.test(name) && !/arc/i.test(name);

/** Ce qu'il faut faire pour que le navigateur prenne la bonne carte. */
export function gpuHelp(name: string, windows: boolean): { text: string; steps: string[]; after: string } {
  if (!isSmall(name)) return { text: 'Le jeu utilise ta carte graphique. Tout va bien de ce côté.', steps: [], after: 'Si ça rame quand même, choisis « Légère » ou coche « Rendu simple ».' };
  if (/sans carte/.test(name)) return { text: "Le navigateur dessine sans carte graphique : ce sera lent.", steps: ["Ouvre les paramètres du navigateur, puis « Système ».", "Active l'accélération graphique.", 'Ferme tout le navigateur et rouvre-le.'], after: '' };
  const text = 'Le jeu tourne sur la petite puce de ton ordinateur. Si tu as aussi une carte NVIDIA ou AMD, tu peux la lui donner.';
  return windows
    ? { text, steps: ['Dans Windows : Paramètres, Système, Affichage, Graphiques.', 'Choisis ton navigateur, ou ajoute-le.', 'Options : « Hautes performances ».', 'Ferme tout le navigateur et rouvre-le.'], after: 'Pas de deuxième carte ? Choisis « Légère » ou coche « Rendu simple ».' }
    : { text, steps: [], after: 'Le réglage dépend de ton système. Sinon, choisis « Légère » ou coche « Rendu simple ».' };
}
