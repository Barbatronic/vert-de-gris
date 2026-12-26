/** Simulation accélérée pour régler l'équilibre : des façons de jouer, et la courbe de ce qu'ils provoquent. */
import { createRng } from '@shared/rng';
import { Eco, HABITS, Kind, Rules, balanceOf, breakBranch, countKind, isTreeKind, lifeAt, livingArea, newEco, ripe, sowAt, stepEco, uproot, KINDS } from './eco';
import { isMushroom } from './species';

export const SCENARIOS = {
  jardinier: { label: 'on en prend soin', hint: 'On cueille un peu, on ressème au bord de la terre sèche, et on pose une mangeoire pour les oiseaux.' },
  rien: { label: 'on ne touche à rien', hint: 'La nature se débrouille seule.' },
  cueilleur: { label: 'on cueille sans ressemer', hint: 'Chaque jour, on prend des fleurs mûres et des branches, et on ne remet rien en terre.' },
  ravage: { label: "on arrache tout, puis on s'en va", hint: "Le troisième jour, il ne reste plus une plante. Ensuite, on regarde si la prairie s'en remet." },
} as const;
export type Scenario = keyof typeof SCENARIOS;

export interface Sample { day: number; area: number; balance: number; plants: number; trees: number; insects: number; birds: number; variety: number }
export interface Run { samples: Sample[]; eco: Eco; counts: Record<Kind, number>; snapshots: { day: number; life: number[] }[] }

const STEP = 0.04;

export function* simulate(rules: Rules, scenario: Scenario, days: number, seed = 7): Generator<Run> {
  const rng = createRng(seed), eco = newEco(rng), samples: Sample[] = [], snapshots: Run['snapshots'] = [];
  const seeds: Kind[] = [];
  const sample = (day: number) => {
    const b = balanceOf(eco, rules);
    samples.push({
      day, area: livingArea(eco), balance: b.total, plants: eco.plants.filter((p) => !isTreeKind(p.kind) && !isMushroom(p.kind)).length,
      trees: eco.plants.filter((p) => isTreeKind(p.kind) && !p.dead).length, insects: eco.insects, birds: eco.birds, variety: KINDS.filter((k) => k !== 'herbe' && countKind(eco, k) > 0).length,
    });
    snapshots.push({ day, life: eco.life.slice() });
  };
  const result = (): Run => ({ samples, eco, snapshots, counts: Object.fromEntries(KINDS.map((k) => [k, countKind(eco, k)])) as Run['counts'] });
  sample(0);
  const perDay = Math.round(1 / STEP);
  for (let n = 1; n <= days * perDay; n++) {
    const day = n / perDay, tends = scenario === 'jardinier';
    const field = tends ? [-3.9, -2.4, -0.9].map((x) => ({ x, z: 4.6, g: 0.7 })) : [];
    stepEco(eco, STEP, rules, rng, undefined, { gites: 0, feeders: tends && day > 0.9 && eco.insects > 1.5 ? 1 : 0, beds: tends ? 1 : 0, field });
    // Ce que trois buttes donnent en trop, une fois la lanterne nourrie.
    if (tends && n % Math.round(perDay / 4) === 0 && seeds.length < 8) seeds.push('lueur');
    if (n % 5 === 0) act(eco, rules, scenario, (n / perDay), rng, seeds);
    if (n % Math.max(1, Math.round(perDay / 4)) === 0) sample(n / perDay);
    if (n % perDay === 0) yield result();
  }
  yield result();
}

/** Cinq gestes par jour environ, comme une vraie partie : on est lent, on marche, on regarde. */
function act(eco: Eco, rules: Rules, scenario: Scenario, day: number, rng: () => number, seeds: Kind[]) {
  if (scenario === 'rien') return;
  if (scenario === 'ravage') {
    if (Math.abs(day - 3) < 0.11) for (const p of [...eco.plants]) if (!isTreeKind(p.kind)) uproot(eco, p.id); else p.wood = Math.min(p.wood ?? 1, 0.02);
    return;
  }
  const flowers = eco.plants.filter((p) => ripe(p) && p.kind !== 'herbe' && !isTreeKind(p.kind) && !isMushroom(p.kind));
  if (scenario === 'cueilleur') {
    for (const p of [...flowers, ...eco.plants.filter((q) => q.kind === 'herbe' && ripe(q))].sort(() => rng() - 0.5).slice(0, 6)) uproot(eco, p.id);
    const tree = eco.plants.find((p) => isTreeKind(p.kind) && !p.dead && p.g > 0.6);
    if (tree) breakBranch(tree, rules);
    return;
  }
  // Il ne prend jamais le dernier pied, et préfère l'espèce la plus commune.
  const many = new Map<Kind, number>();
  for (const p of flowers) many.set(p.kind, (many.get(p.kind) ?? 0) + 1);
  const common = flowers.filter((p) => many.get(p.kind)! >= 2 || rng() < 0.12).sort((a, b) => many.get(b.kind)! - many.get(a.kind)!)[0];
  if (common && seeds.length < 6 && uproot(eco, common.id)) for (let i = 0; i < rules.seedsPicked; i++) seeds.push(common.kind);
  // Il sème là où la terre commence juste à accepter la graine.
  const around = eco.plants.filter((p) => !p.dead && !isMushroom(p.kind));
  for (let tries = 0, sown = 0; tries < 60 && sown < 2 && seeds.length; tries++) {
    const kind = seeds[0], near = around[Math.floor(rng() * around.length)];
    if (!near) break;
    const a = rng() * 6.28, d = 1.5 + rng() * 2.5, x = near.x + Math.cos(a) * d, z = near.z + Math.sin(a) * d;
    const soil = lifeAt(eco, x, z);
    if (soil > HABITS[kind].soil + 0.3 || sowAt(eco, kind, x, z) !== 'ok') continue;
    seeds.shift();
    sown++;
  }
}
