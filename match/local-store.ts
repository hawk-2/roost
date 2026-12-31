// Matches this visitor analysed in the browser. They live in IndexedDB on this device and are
// never sent anywhere. data.ts looks here before it fetches anything.
import { score } from './match-facts';
import type { PublishedMatch } from './site';
import type { Match } from './types';

/** A match on this device. `sha256` is the replay file's, so the same file isn't kept twice. */
export interface LocalMatch extends PublishedMatch { sha256: string; addedAt: number }

/** One result file, as the analysis names it (`match.json`, `duels/d001.json`), and its bytes. */
export type ResultFile = [name: string, bytes: Uint8Array];

const MATCHES = 'matches';
const FILES = 'files';

/** Two keys that hold every file of one match between them. */
const fileKey = (id: string, name: string) => `${id}/${name}`;
const allFiles = (id: string) => IDBKeyRange.bound(`${id}/`, `${id}0`, false, true); // '0' follows '/'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('eval-local', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(MATCHES, { keyPath: 'id' });
      request.result.createObjectStore(FILES);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Run one transaction. It commits as a whole or not at all, so a match is never half saved. */
async function transact<T>(mode: IDBTransactionMode, work: (matches: IDBObjectStore, files: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const database = await open();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const transaction = database.transaction([MATCHES, FILES], mode);
      const request = work(transaction.objectStore(MATCHES), transaction.objectStore(FILES));
      transaction.oncomplete = () => resolve(request?.result);
      transaction.onabort = transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

async function through(bytes: BlobPart, stream: CompressionStream | DecompressionStream): Promise<ArrayBuffer> {
  return new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer();
}

/** An id in the shape of a server's. It is random, so the address bar says nothing about the file. */
export function randomId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
}

/** What the match list shows, taken from match.json. */
export function describeMatch(match: Match, id: string, addedAt: number): LocalMatch {
  return { id, sha256: match.source.sha256, addedAt, map: match.map.name ?? null, rounds: match.rounds.length, teams: score(match) };
}

/** Save one analysed match, replacing an earlier result for the same replay file. Returns its id. */
export async function saveLocalMatch(results: readonly ResultFile[]): Promise<string> {
  const matchFile = results.find(([name]) => name === 'match.json');
  if (!matchFile) throw new Error('The analysis finished without producing a result.');
  const match = JSON.parse(new TextDecoder().decode(matchFile[1])) as Match;
  const earlier = match.source.sha256 ? (await listLocalMatches()).find(m => m.sha256 === match.source.sha256) : undefined;
  const id = earlier?.id ?? randomId();
  // Compressed one at a time and before the transaction, which would close while waiting.
  const packed: [string, ArrayBuffer][] = [];
  for (const [name, bytes] of results) packed.push([fileKey(id, name), await through(bytes as BlobPart, new CompressionStream('gzip'))]);
  await transact('readwrite', (matches, files) => {
    files.delete(allFiles(id));
    for (const [key, bytes] of packed) files.put(bytes, key);
    matches.put(describeMatch(match, id, Date.now()));
  });
  return id;
}

/** This device's matches, newest first. Empty when the browser blocks storage. */
export async function listLocalMatches(): Promise<LocalMatch[]> {
  if (typeof indexedDB === 'undefined') return [];
  const found = await transact<LocalMatch[]>('readonly', matches => matches.getAll()).catch(() => undefined);
  return (found ?? []).sort((a, b) => b.addedAt - a.addedAt);
}

export async function removeLocalMatch(id: string): Promise<void> {
  await transact('readwrite', (matches, files) => {
    matches.delete(id);
    files.delete(allFiles(id));
  });
  // The player last picked in this match (app/shell.ts).
  try { localStorage.removeItem(`player:${id}`); } catch { /* Storage may be unavailable. */ }
}

/**
 * Ask the browser not to clear saved matches by itself: Safari does after 7 days without a visit.
 * Firefox never does that and would interrupt with a question, so it isn't asked. Only pages can
 * ask, not workers.
 */
export async function keepLocalMatches(): Promise<void> {
  if (navigator.userAgent.includes('Firefox')) return;
  // The page is about to open the match, so don't wait long for an answer.
  await Promise.race([navigator.storage?.persist?.().catch(() => false), new Promise(resolve => setTimeout(resolve, 500))]);
}

/** One result file of a match on this device, or undefined when it isn't here. */
export async function readLocalFile<T>(id: string, name: string): Promise<T | undefined> {
  if (typeof indexedDB === 'undefined') return undefined;
  const bytes = await transact<ArrayBuffer | undefined>('readonly', (_matches, files) => files.get(fileKey(id, name))).catch(() => undefined);
  if (!bytes) return undefined;
  return JSON.parse(new TextDecoder().decode(await through(bytes, new DecompressionStream('gzip')))) as T;
}
