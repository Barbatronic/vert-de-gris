import type { DataConnection, Peer as PeerClass, PeerOptions } from 'peerjs';

/**
 * Relie deux navigateurs. PeerJS prête un standard gratuit, qui sert seulement à se trouver ;
 * ensuite les deux ordinateurs se parlent directement.
 */
const PREFIX = 'vert-de-gris-';
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
const PATIENCE = 20000;

export interface Wire { send(message: unknown): void; close(): void; onMessage: (message: unknown) => void; onClose: () => void }

/** Six lettres ou chiffres : assez court pour se dicter, sans ceux qu'on confond (i, l, o, 0, 1). */
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => LETTERS[n % LETTERS.length]).join('');
export const isCode = (text: string | null): text is string => !!text && text.length === 6 && [...text].every((c) => LETTERS.includes(c));
/** « K7M 2QX » */
export const spell = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`.toUpperCase();
/** Ce que quelqu'un a tapé ou collé, lien entier compris. */
export const readCode = (typed: string) => (/[?&]visite=([^&#\s]*)/.exec(typed)?.[1] ?? typed).toLowerCase().replace(/[^a-z0-9]/g, '');

export const visitUrl = (code: string) => {
  const url = new URL(location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('visite', code);
  return url.href;
};

/** Pendant le développement seulement : un standard sur sa propre machine (`?standard=9000`). */
const options = (): PeerOptions => {
  const port = import.meta.env.DEV ? new URLSearchParams(location.search).get('standard') : null;
  return port ? { host: 'localhost', port: Number(port), path: '/', config: { iceServers: [] } } : {};
};

/** Chargé seulement quand on invite ou qu'on rejoint : le jeu seul ne pèse pas plus lourd. */
const load = async () => (await import('peerjs')).Peer;

function wireOf(connection: DataConnection, peer: PeerClass | null): Wire {
  let over = false;
  const wire: Wire = {
    send: (message) => void (connection.open && connection.send(message)),
    close: () => {
      connection.close();
      peer?.destroy();
    },
    onMessage: () => {},
    onClose: () => {},
  };
  const end = () => {
    if (over) return;
    over = true;
    wire.onClose();
  };
  connection.on('data', (data) => wire.onMessage(data));
  connection.on('close', end);
  connection.on('error', end);
  return wire;
}

export interface Door { close(): void }

/** Ouvre sa porte sous un code. `onGuest` à chaque arrivée. */
export async function openDoor(code: string, onGuest: (wire: Wire) => void): Promise<Door> {
  const Peer = await load(), peer = new Peer(PREFIX + code, options());
  peer.on('connection', (connection) => connection.on('open', () => onGuest(wireOf(connection, null))));
  // Le standard a raccroché : on y retourne, pour que le lien reste bon.
  let tries = 0;
  peer.on('disconnected', () => setTimeout(() => !peer.destroyed && peer.reconnect(), Math.min(30000, 1000 * 2 ** tries++)));
  await new Promise<void>((resolve, reject) => {
    const late = setTimeout(() => reject(new Error('trop long')), PATIENCE);
    peer.on('open', () => {
      tries = 0;
      clearTimeout(late);
      resolve();
    });
    peer.on('error', (error) => {
      clearTimeout(late);
      reject(error);
    });
  }).catch((error) => {
    peer.destroy();
    throw error;
  });
  return { close: () => peer.destroy() };
}

/** Frappe à la porte de quelqu'un. */
export async function knock(code: string): Promise<Wire> {
  const Peer = await load(), peer = new Peer(options());
  return new Promise<Wire>((resolve, reject) => {
    const fail = (error: Error) => {
      clearTimeout(late);
      peer.destroy();
      reject(error);
    };
    const late = setTimeout(() => fail(new Error('trop long')), PATIENCE);
    peer.on('error', fail);
    peer.on('open', () => {
      const connection = peer.connect(PREFIX + code, { reliable: true });
      connection.on('open', () => {
        clearTimeout(late);
        peer.off('error', fail);
        resolve(wireOf(connection, peer));
      });
    });
  });
}
