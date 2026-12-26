const KEY = 'regain/journal', KEPT = 20;

interface Entry { when: string; what: string; where: string; times: number }

/** Les erreurs du jeu, gardées dans ce navigateur. Rien ne part sans que le joueur le copie lui-même. */
class Journal {
  onNote: () => void = () => {};
  private entries: Entry[] = read();

  constructor() {
    addEventListener('error', (e) => this.note(e.error ?? e.message));
    addEventListener('unhandledrejection', (e) => this.note(e.reason));
  }

  get size() {
    return this.entries.length;
  }

  note(error: unknown, where = '') {
    const what = error instanceof Error ? `${error.message}\n${(error.stack ?? '').split('\n').slice(0, 7).join('\n')}` : String(error);
    const last = this.entries[this.entries.length - 1];
    // La même erreur à chaque image : une seule ligne, et un compteur.
    if (last?.what === what) {
      last.times++;
      if (last.times % 100) return;
    } else {
      this.entries.push({ when: new Date().toISOString(), what, where, times: 1 });
      this.entries = this.entries.slice(-KEPT);
      console.error(error);
      this.onNote();
    }
    try {
      localStorage.setItem(KEY, JSON.stringify(this.entries));
    } catch {
      // Sans stockage, le journal reste lisible jusqu'à la fermeture.
    }
  }

  text() {
    return [`Vert-de-gris ${__VERSION__}`, navigator.userAgent, ...this.entries.map((e) => `${e.when} (${e.times} fois) ${e.where}\n${e.what}`)].join('\n\n');
  }
}

function read(): Entry[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export const journal = new Journal();
