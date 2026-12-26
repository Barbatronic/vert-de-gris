/**
 * Sauvegarde locale au navigateur (IndexedDB), avec version et export/import.
 * Si le navigateur refuse le stockage, la partie continue en mémoire.
 */
export interface SaveFile<T> {
  game: string;
  version: number;
  savedAt: string;
  data: T;
}

export interface SaveOptions<T> {
  game: string;
  version: number;
  defaults: () => T;
  /** Convertit les données d'une ancienne version vers la version actuelle. */
  migrate?: (data: unknown, fromVersion: number) => unknown;
  /** Toujours appelé, même sans changement de version : complète ce qui manquerait, pour ne jamais bloquer une partie. */
  complete?: (data: T) => T;
}

const DB = 'barbatronic-game';
const STORE = 'saves';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore<R>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<R>): Promise<R> {
  const db = await openDb();
  try {
    return await new Promise<R>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = run(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export class SaveStore<T extends object> {
  persistent = true;

  constructor(private readonly options: SaveOptions<T>) {}

  async load(slot = 'auto'): Promise<T> {
    try {
      const raw = await withStore('readonly', (s) => s.get(this.key(slot)));
      return raw === undefined ? this.options.defaults() : this.parse(raw);
    } catch {
      return this.options.defaults();
    }
  }

  async save(data: T, slot = 'auto'): Promise<void> {
    try {
      await withStore('readwrite', (s) => s.put(this.wrap(data), this.key(slot)));
      this.persistent = true;
    } catch {
      this.persistent = false;
    }
  }

  defaults(): T {
    return this.options.defaults();
  }

  /** `files` : images à joindre, telles que données par FileStore.pack(). */
  exportText(data: T, files?: Record<string, string>): string {
    return JSON.stringify({ ...this.wrap(data), files }, null, 2);
  }

  /** Lève une erreur lisible si le texte n'est pas une sauvegarde de ce jeu. */
  importText(text: string): T {
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      throw new Error("Ce fichier n'est pas une sauvegarde lisible.");
    }
    return this.parse(raw);
  }

  /** Images jointes à une partie exportée. */
  importFiles(text: string): Record<string, string> {
    return (JSON.parse(text) as { files?: Record<string, string> }).files ?? {};
  }

  private parse(raw: unknown): T {
    const file = raw as Partial<SaveFile<unknown>> | null;
    if (!file || file.game !== this.options.game || typeof file.version !== 'number' || !file.data) {
      throw new Error("Cette sauvegarde ne vient pas de ce jeu.");
    }
    if (file.version > this.options.version) {
      throw new Error('Cette sauvegarde vient d\'une version plus récente du jeu.');
    }
    const data = file.version < this.options.version && this.options.migrate
      ? this.options.migrate(file.data, file.version)
      : file.data;
    const whole = { ...this.options.defaults(), ...(data as T) };
    return this.options.complete?.(whole) ?? whole;
  }

  private wrap(data: T): SaveFile<T> {
    return { game: this.options.game, version: this.options.version, savedAt: new Date().toISOString(), data };
  }

  private key(slot: string) {
    return `${this.options.game}/${slot}`;
  }
}

/**
 * Fichiers lourds d'une partie (images…), rangés à côté de la sauvegarde.
 * Chacun n'est écrit qu'une fois, alors que la partie est réécrite toutes les quelques secondes.
 */
export class FileStore {
  private cache = new Map<string, Promise<string | null>>();

  constructor(private readonly game: string) {}

  /** Garde un fichier. En cas de refus du navigateur, il reste disponible jusqu'à la fermeture. */
  async put(id: string, file: Blob): Promise<boolean> {
    this.cache.set(id, Promise.resolve(URL.createObjectURL(file)));
    try {
      await withStore('readwrite', (s) => s.put(file, this.key(id)));
      return true;
    } catch {
      return false;
    }
  }

  /** Adresse utilisable dans une image, ou null si le fichier n'existe plus. */
  url(id: string): Promise<string | null> {
    let found = this.cache.get(id);
    if (!found) this.cache.set(id, (found = this.read(id).then((file) => (file ? URL.createObjectURL(file) : null))));
    return found;
  }

  /** Efface tout ce qui n'est plus cité par la partie. À faire au chargement. */
  async keepOnly(ids: readonly string[]): Promise<void> {
    const keep = new Set(ids.map((id) => this.key(id))), prefix = this.key('');
    try {
      const keys = await withStore('readonly', (s) => s.getAllKeys(IDBKeyRange.bound(prefix, `${prefix}\uffff`)));
      for (const key of keys) if (!keep.has(String(key))) await withStore('readwrite', (s) => s.delete(key));
    } catch {
      // Sans stockage, il n'y a rien à ranger.
    }
  }

  /** Fichiers en texte, pour les joindre à une partie exportée. */
  async pack(ids: readonly string[]): Promise<Record<string, string>> {
    const packed: Record<string, string> = {};
    for (const id of ids) {
      const url = await this.url(id);
      if (url) packed[id] = await toDataUrl(await (await fetch(url)).blob());
    }
    return packed;
  }

  async unpack(files: Record<string, string>): Promise<void> {
    for (const [id, text] of Object.entries(files)) {
      const file = fromDataUrl(text);
      if (file) await this.put(id, file);
    }
  }

  private async read(id: string): Promise<Blob | null> {
    try {
      return (await withStore('readonly', (s) => s.get(this.key(id)))) ?? null;
    } catch {
      return null;
    }
  }

  private key(id: string) {
    return `${this.game}/fichier/${id}`;
  }
}

const toDataUrl = (file: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});

/** N'accepte que des images : le fichier importé peut venir de n'importe où. */
export function fromDataUrl(text: unknown): Blob | null {
  const match = typeof text === 'string' && /^data:(image\/(?:webp|png|jpeg));base64,([A-Za-z0-9+/=]+)$/.exec(text);
  if (!match) return null;
  try {
    return new Blob([Uint8Array.from(atob(match[2]), (c) => c.charCodeAt(0))], { type: match[1] });
  } catch {
    return null;
  }
}
