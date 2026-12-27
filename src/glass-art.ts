const TAU = Math.PI * 2;
type Ink = CanvasRenderingContext2D;
type Dot = [number, number];

/** Une branche peinte : écorce sombre dessous, lumière d'en haut à gauche, fibres et nœuds. `wide` donne sa largeur le long du trait. */
function branch(c: Ink, line: Dot[], wide: (u: number) => number, rnd: () => number, tone = ['#3b2919', '#6d5038', '#9a7650', '#c39a68']) {
  const n = line.length - 1, side = line.map((_, i) => {
    const p = line[Math.max(0, i - 1)], q = line[Math.min(n, i + 1)], d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return [-(q[1] - p[1]) / d, (q[0] - p[0]) / d] as Dot;
  });
  const bump = line.map(() => 0.88 + rnd() * 0.24);
  // La lumière glisse d'un bord à l'autre à mesure que la branche tourne : jamais de cassure.
  const lit = side.map(([sx, sy]) => sx * -0.6 + sy * -0.8);
  const band = (shift: number, half: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    const edge = (i: number, k: number) => {
      const w = (wide(i / n) / 2) * bump[i] * (lit[i] * shift + k * half);
      return [line[i][0] + side[i][0] * w, line[i][1] + side[i][1] * w] as Dot;
    };
    for (let i = 0; i <= n; i++) c.lineTo(...edge(i, 1));
    for (let i = n; i >= 0; i--) c.lineTo(...edge(i, -1));
    c.fill();
  };
  band(0, 1, tone[0]);
  band(0.12, 0.84, tone[1]);
  band(0.36, 0.46, tone[2]);
  band(0.55, 0.13, tone[3]);
  c.lineCap = 'round';
  for (let k = 0; k < n * 1.4; k++) {
    const i = Math.floor(rnd() * (n - 3)) + 1, off = (rnd() - 0.5) * 0.8, long = 1 + Math.floor(rnd() * 3);
    c.strokeStyle = rnd() < 0.7 ? 'rgba(38,24,12,.5)' : 'rgba(226,190,138,.35)';
    c.lineWidth = Math.max(0.8, wide(0.5) * 0.035);
    c.beginPath();
    for (let j = i; j <= Math.min(n, i + long); j++) c.lineTo(line[j][0] + side[j][0] * wide(j / n) * off, line[j][1] + side[j][1] * wide(j / n) * off);
    c.stroke();
  }
}

/** Tours de filasse serrés en travers d'une branche. `turn` : direction de la branche. */
function binding(c: Ink, x: number, y: number, turn: number, wide: number, turns: number, rnd: () => number) {
  const step = wide * 0.2;
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.lineCap = 'round';
  for (let i = 0; i < turns; i++) {
    const at = (i - (turns - 1) / 2) * step, slant = (rnd() - 0.5) * step * 1.2 + step * 0.35, half = wide * (0.56 + rnd() * 0.05);
    for (const [color, w, shift] of [['#4d3a1b', 1.12, 0.08], ['#b3924f', 0.86, 0], ['#dcc185', 0.3, -0.2]] as const) {
      c.strokeStyle = color;
      c.lineWidth = step * w;
      c.beginPath();
      c.moveTo(at - slant + shift * step, -half);
      c.quadraticCurveTo(at + shift * step, 0, at + slant + shift * step, half);
      c.stroke();
    }
  }
  // Deux brins qui dépassent.
  c.strokeStyle = '#c9ab6b';
  c.lineWidth = Math.max(1, step * 0.3);
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(0, wide * 0.5);
    c.quadraticCurveTo(s * wide * 0.3, wide * 0.9, s * wide * (0.25 + rnd() * 0.5), wide * (1 + rnd() * 0.4));
    c.stroke();
  }
  c.restore();
}

function foliole(c: Ink, x: number, y: number, turn: number, long: number) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.fillStyle = '#6f8438';
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(long * 0.45, -long * 0.42, long, 0);
  c.quadraticCurveTo(long * 0.45, long * 0.36, 0, 0);
  c.fill();
  c.strokeStyle = '#a9b862';
  c.lineWidth = Math.max(1, long * 0.035);
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(long * 0.9, 0);
  c.stroke();
  c.restore();
}

/** Le verre et ce qui le tient, peints une fois. Tout est fait à la main : des branches et de la filasse autour d'un œil de machine. */
export function paintGlass(c: Ink, w: number, h: number, loupe: boolean) {
  const x = w / 2, y = h / 2, r = Math.min(w, h) * 0.42;
  let s = loupe ? 7 : 3;
  const rnd = () => ((s = (s * 16807) % 2147483647) % 10000) / 10000;
  // Autour : le tube sombre de la longue-vue, ou le monde flou derrière la loupe.
  c.fillStyle = loupe ? 'rgba(28,22,14,.72)' : '#14100b';
  c.beginPath();
  c.rect(0, 0, w, h);
  c.arc(x, y, r, 0, TAU, true);
  c.fill();

  c.save();
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.clip();
  const edge = c.createRadialGradient(x, y, r * 0.62, x, y, r);
  edge.addColorStop(0, 'rgba(60,42,16,0)');
  edge.addColorStop(0.75, 'rgba(60,42,16,.22)');
  edge.addColorStop(1, 'rgba(20,14,6,.82)');
  c.fillStyle = edge;
  c.fillRect(0, 0, w, h);
  // Rayures fines, en tous sens : ce verre a beaucoup servi.
  c.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    const a = rnd() * 6.283, d = Math.sqrt(rnd()) * r, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d, t = rnd() * 6.283, l = r * (0.03 + rnd() * rnd() * 0.5);
    c.strokeStyle = `rgba(255,246,220,${0.05 + rnd() * 0.15})`;
    c.lineWidth = 0.5 + rnd() * 1.1;
    c.beginPath();
    c.moveTo(px, py);
    c.quadraticCurveTo(px + Math.cos(t + 0.2) * l * 0.5, py + Math.sin(t + 0.2) * l * 0.5, px + Math.cos(t) * l, py + Math.sin(t) * l);
    c.stroke();
  }
  // Un éclat au bord, des poussières, et une vieille trace de doigt.
  const ca = 2.4 + rnd();
  c.strokeStyle = 'rgba(255,250,232,.4)';
  for (let i = 0; i < 5; i++) {
    c.lineWidth = 1.2 - i * 0.15;
    c.beginPath();
    c.moveTo(x + Math.cos(ca) * r, y + Math.sin(ca) * r);
    const t = ca + Math.PI + (i - 2) * 0.34, l = r * (0.1 + rnd() * 0.13);
    c.lineTo(x + Math.cos(ca) * r + Math.cos(t) * l, y + Math.sin(ca) * r + Math.sin(t) * l);
    c.stroke();
  }
  for (let i = 0; i < 60; i++) {
    const a = rnd() * 6.283, d = Math.sqrt(rnd()) * r;
    c.fillStyle = rnd() < 0.6 ? `rgba(30,22,12,${0.12 + rnd() * 0.25})` : `rgba(255,248,226,${0.1 + rnd() * 0.2})`;
    c.beginPath();
    c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.6 + rnd() * rnd() * 3.4, 0, TAU);
    c.fill();
  }
  c.save();
  c.translate(x + r * 0.46, y + r * 0.4);
  c.rotate(0.6);
  c.strokeStyle = 'rgba(255,244,214,.075)';
  c.lineWidth = r * 0.012;
  for (let i = 1; i < 8; i++) {
    c.beginPath();
    c.ellipse(0, 0, r * 0.026 * i, r * 0.038 * i, 0, 0.2, 5.9);
    c.stroke();
  }
  c.restore();
  // Reflet en croissant, doux sur les bords.
  c.filter = `blur(${Math.round(r * 0.018)}px)`;
  c.fillStyle = 'rgba(255,252,238,.2)';
  c.beginPath();
  c.arc(x, y, r * 0.93, Math.PI * 1.04, Math.PI * 1.5);
  c.arc(x + r * 0.09, y + r * 0.09, r * 0.93, Math.PI * 1.47, Math.PI * 1.07, true);
  c.fill();
  c.filter = 'none';
  c.restore();

  if (loupe) {
    // Une branche fourchue : le manche, puis ses deux bras refermés autour du verre.
    const thick = r * 0.135, mid = r + thick * 0.32, down = 0.95;
    const arc = (from: number, to: number, out: number): Dot[] => Array.from({ length: 46 }, (_, i) => {
      const u = i / 45, a = from + (to - from) * u, far = mid + (rnd() - 0.5) * r * 0.012 + Math.sin(u * 7 + out) * r * 0.012 + (u > 0.86 ? (u - 0.86) * r * out : 0) + (u < 0.06 ? (0.06 - u) * r * 1.6 : 0);
      return [x + Math.cos(a) * far, y + Math.sin(a) * far];
    });
    const stick = (from: number, long: number, bend: number): Dot[] => Array.from({ length: 24 }, (_, i) => {
      const u = i / 23, d = r + thick * 0.3 + long * u, a = down + Math.sin(u * 3) * bend;
      return [x + Math.cos(a) * d + from * thick, y + Math.sin(a) * d - from * thick];
    });
    branch(c, stick(0, r * 1.6, 0.035), (u) => thick * (1.25 + u * 0.35), rnd);
    branch(c, arc(down + 0.07, down - Math.PI - 0.2, 1.1), (u) => thick * (1.12 - u * 0.62), rnd);
    branch(c, arc(down - 0.07, down + Math.PI + 0.24, 0.5), (u) => thick * (1.05 - u * 0.6), rnd, ['#33241a', '#604731', '#8a6a48', '#b48f60']);
    // Un rameau, et la dernière feuille.
    const ta = down + 1.25, tx = x + Math.cos(ta) * (mid + thick * 0.4), ty = y + Math.sin(ta) * (mid + thick * 0.4);
    branch(c, Array.from({ length: 9 }, (_, i): Dot => [tx - i * r * 0.018, ty + i * r * 0.016 + i * i * r * 0.0012]), (u) => thick * (0.42 - u * 0.24), rnd);
    foliole(c, tx - r * 0.14, ty + r * 0.2, 2.2, r * 0.17);
    const tie = (a: number, turns: number, k: number) => binding(c, x + Math.cos(a) * mid, y + Math.sin(a) * mid, a + Math.PI / 2, thick * k, turns, rnd);
    tie(down - Math.PI, 5, 1.05);
    tie(down - 1.62, 3, 0.98);
    tie(down + 1.75, 3, 0.95);
    binding(c, x + Math.cos(down) * (r + thick * 0.95), y + Math.sin(down) * (r + thick * 0.95), down, thick * 1.45, 7, rnd);
    return;
  }

  // Autour, le noir du tube. La badine courbée qui serre le verre, ficelée au fagot.
  const thick = r * 0.062;
  branch(c, Array.from({ length: 72 }, (_, i): Dot => {
    const u = i / 71, a = 2.3 + u * (TAU + 0.3), far = r * 1.012 + Math.sin(a * 3) * r * 0.006 + (u > 0.95 ? (u - 0.95) * r * 1.2 : 0);
    return [x + Math.cos(a) * far, y + Math.sin(a) * far];
  }), (u) => thick * (1.15 - u * 0.4), rnd);
  for (const [a, turns] of [[2.45, 5], [0.35, 4], [4.4, 4]] as const) binding(c, x + Math.cos(a) * r * 1.02, y + Math.sin(a) * r * 1.02, a + Math.PI / 2, thick * 1.5, turns, rnd);
}
