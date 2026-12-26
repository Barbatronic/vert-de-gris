/**
 * Le labo : une page de carnet pour régler l'équilibre de la prairie.
 * Chaque curseur change la partie en cours et relance la même simulation que le jeu, en accéléré.
 */
import { RULES, RuleName, Rules, SIZE, defaultRules } from './gameplay/eco';
import { Run, SCENARIOS, Sample, Scenario, simulate } from './gameplay/eco-lab';

const CHARTS: { key: keyof Sample; title: string; unit: string; digits: number; floor: number }[] = [
  { key: 'area', title: 'Terre vivante', unit: ' m²', digits: 0, floor: 600 },
  { key: 'balance', title: 'Équilibre', unit: '', digits: 2, floor: 1 },
  { key: 'plants', title: 'Plantes', unit: '', digits: 0, floor: 60 },
  { key: 'trees', title: 'Arbres vivants', unit: '', digits: 0, floor: 5 },
  { key: 'insects', title: 'Insectes', unit: '', digits: 1, floor: 8 },
  { key: 'birds', title: 'Oiseaux', unit: '', digits: 1, floor: 4 },
];
const W = 260, H = 84;
const DRY = [214, 186, 138], GREEN = [92, 122, 48];
const fr = (n: number, digits: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: digits, minimumFractionDigits: digits });

export interface LabHost {
  readonly rules: Rules;
  /** Fait avancer la vraie partie. */
  skip(days: number): void;
  restart(rules: Rules): void;
}

export class Lab {
  private host: LabHost | null = null;
  private inputs = new Map<RuleName, HTMLInputElement>();
  private run: Run | null = null;
  private ghost: Sample[] | null = null;
  private job: Generator<Run> | null = null;
  private wait = 0;
  /** Jour regardé, ou null pour le dernier. */
  private day: number | null = null;
  private map: HTMLCanvasElement;
  private status: HTMLElement;
  private scenario: HTMLSelectElement;
  private span: HTMLSelectElement;

  constructor(private page: HTMLDialogElement) {
    const $ = <T extends HTMLElement>(q: string) => page.querySelector<T>(q)!;
    this.map = $('#lab-map');
    this.map.width = this.map.height = SIZE;
    this.status = $('#lab-status');
    this.scenario = $('#lab-scenario');
    this.span = $('#lab-span');
    for (const [name, s] of Object.entries(SCENARIOS)) this.scenario.add(new Option(s.label, name));
    this.buildSliders($('#lab-rules'));
    $('#lab-charts').innerHTML = CHARTS.map((c) => `<figure data-key="${c.key}"><figcaption>${c.title} <strong></strong></figcaption>
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${c.title} au fil des jours"><path class="base" d="M0 ${H - 1}H${W}"/><path class="tip"/><path class="ghost"/><path class="line"/><path class="cursor"/></svg></figure>`).join('');

    this.scenario.onchange = this.span.onchange = () => {
      this.ghost = null;
      this.start();
    };
    const charts = $('#lab-charts');
    charts.onpointermove = charts.onpointerdown = (e) => {
      const svg = (e.target as Element).closest('figure')?.querySelector('svg');
      if (!svg) return;
      const box = svg.getBoundingClientRect();
      this.day = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)) * this.days;
      this.draw();
    };
    charts.onpointerleave = () => {
      this.day = null;
      this.draw();
    };
    $('#lab-close').onclick = () => page.close();
    $('#lab-default').onclick = () => this.adopt(defaultRules(), "Valeurs d'origine remises.");
    $('#lab-copy').onclick = async () => {
      try {
        await navigator.clipboard.writeText(this.text);
        this.say('Réglages copiés : tu peux les coller dans la conversation.');
      } catch {
        this.say(this.text);
      }
    };
    $('#lab-skip').onclick = () => {
      this.host?.skip(1);
      this.say("Ta partie a avancé d'un jour. Ferme cette page pour voir.");
    };
    $('#lab-restart').onclick = () => this.host?.restart({ ...this.host.rules });
  }

  get isOpen() {
    return this.page.open;
  }

  /** Seulement ce qui diffère des valeurs d'origine. */
  private get text() {
    const rules = this.host!.rules, origin = defaultRules();
    const changed = (Object.keys(RULES) as RuleName[]).filter((k) => rules[k] !== origin[k]);
    return changed.length ? `Réglages Vert-de-gris\n${changed.map((k) => `${RULES[k].label} (${k}) : ${rules[k]} au lieu de ${origin[k]}`).join('\n')}` : "Réglages Vert-de-gris : valeurs d'origine";
  }

  open(host: LabHost) {
    this.host = host;
    this.page.showModal();
    this.read();
    this.start();
  }

  private say(text: string) {
    this.status.textContent = text;
  }

  private adopt(rules: Rules, text: string) {
    Object.assign(this.host!.rules, rules);
    this.read();
    this.start();
    this.say(text);
  }

  private buildSliders(root: HTMLElement) {
    const groups = new Map<string, HTMLElement>();
    for (const name of Object.keys(RULES) as RuleName[]) {
      const rule = RULES[name];
      let group = groups.get(rule.group);
      if (!group) {
        group = document.createElement('fieldset');
        group.innerHTML = `<legend>${rule.group}</legend>`;
        groups.set(rule.group, group);
        root.append(group);
      }
      const label = document.createElement('label');
      label.innerHTML = `<span>${rule.label}</span><output></output><input type="range" min="${rule.min}" max="${rule.max}" step="${rule.step}"><small>${rule.hint}</small>`;
      const input = label.querySelector('input')!;
      input.oninput = () => {
        this.host!.rules[name] = Number(input.value);
        this.show(name);
        this.start(250);
      };
      this.inputs.set(name, input);
      group.append(label);
    }
  }

  private read() {
    for (const [name, input] of this.inputs) {
      input.value = String(this.host!.rules[name]);
      this.show(name);
    }
  }

  private show(name: RuleName) {
    const input = this.inputs.get(name)!, value = Number(input.value), label = input.parentElement!;
    label.querySelector('output')!.textContent = value.toLocaleString('fr-FR');
    label.classList.toggle('changed', value !== RULES[name].value);
  }

  private get days() {
    return Number(this.span.value);
  }

  /** Relance la simulation, par petites tranches pour ne pas figer la page. */
  private start(delay = 0) {
    clearTimeout(this.wait);
    this.wait = window.setTimeout(() => {
      // La courbe précédente reste en pâle, pour comparer.
      if (this.run && !this.job) this.ghost = this.run.samples;
      if (this.ghost && this.ghost[this.ghost.length - 1].day !== this.days) this.ghost = null;
      this.page.querySelector('#lab-hint')!.textContent = SCENARIOS[this.scenario.value as Scenario].hint;
      this.job = simulate({ ...this.host!.rules }, this.scenario.value as Scenario, this.days);
      this.step(this.job);
    }, delay);
  }

  private step(job: Generator<Run>) {
    if (job !== this.job || !this.page.open) return;
    const until = performance.now() + 14;
    while (performance.now() < until) {
      const next = job.next();
      if (next.done) {
        this.job = null;
        break;
      }
      this.run = next.value;
    }
    this.draw();
    if (this.job) requestAnimationFrame(() => this.step(job));
  }

  private draw() {
    const { run } = this;
    if (!run) return;
    const { samples } = run, day = Math.min(this.day ?? Infinity, samples[samples.length - 1].day);
    const nearest = <T extends { day: number }>(list: T[]) => list.reduce((a, b) => (Math.abs(b.day - day) < Math.abs(a.day - day) ? b : a));
    const now = nearest(samples), x = (d: number) => (d / this.days) * W;
    for (const chart of CHARTS) {
      const figure = this.page.querySelector(`figure[data-key=${chart.key}]`)!;
      const all = this.ghost ? [...samples, ...this.ghost] : samples;
      const top = Math.max(chart.floor, ...all.map((s) => s[chart.key])) * (chart.key === 'balance' ? 1 : 1.06);
      const y = (v: number) => H - 1 - (v / top) * (H - 4);
      const line = (list: Sample[]) => list.map((s, i) => `${i ? 'L' : 'M'}${x(s.day).toFixed(1)} ${y(s[chart.key]).toFixed(1)}`).join('');
      figure.querySelector('.line')!.setAttribute('d', line(samples));
      figure.querySelector('.ghost')!.setAttribute('d', this.ghost ? line(this.ghost) : '');
      figure.querySelector('.cursor')!.setAttribute('d', this.day === null ? '' : `M${x(now.day)} 0V${H}`);
      // Au-dessus de ce trait, la prairie s'étend seule.
      if (chart.key === 'balance') figure.querySelector('.tip')!.setAttribute('d', `M0 ${y(this.host!.rules.tip)}H${W}`);
      figure.querySelector('strong')!.textContent = `${fr(now[chart.key], chart.digits)}${chart.unit}`;
    }
    this.page.querySelector('#lab-day')!.textContent = `Jour ${Math.round(now.day)}`;
    const c = this.map.getContext('2d')!, image = c.createImageData(SIZE, SIZE);
    nearest(run.snapshots).life.forEach((life, i) => {
      const t = Math.min(1, life);
      for (let k = 0; k < 3; k++) image.data[i * 4 + k] = DRY[k] + (GREEN[k] - DRY[k]) * t;
      image.data[i * 4 + 3] = 255;
    });
    c.putImageData(image, 0, 0);
  }
}
