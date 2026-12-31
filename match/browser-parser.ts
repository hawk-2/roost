// Parse a replay in the browser and upload only what the analysis needs
// (docs/design.md, "Parsing in the browser"). The parser is parser/wasm, built into
// public/vra_parser.wasm by Bazel or by scripts/build-parser-wasm.sh. When that file is missing or
// parsing fails, the caller falls back to uploading the .vrf.
import { isReplayId } from './data';

type Fetch = typeof fetch;

/** The three parser output files, as the server's /api/extracts takes them. */
export interface Extract { manifest: Uint8Array; movement: Uint8Array; events: Uint8Array }

/** The functions parser/wasm/src/lib.rs exports. */
export interface ParserExports {
  memory: WebAssembly.Memory;
  vra_alloc(len: number): number;
  vra_free(ptr: number, len: number): void;
  vra_parse(replay: number, replayLen: number, name: number, nameLen: number): number;
  vra_part_ptr(index: number): number;
  vra_part_len(index: number): number;
  vra_clear(): void;
}

export const PARSER_URL = `${import.meta.env.BASE_URL}vra_parser.wasm`;

export async function loadParser(url: string, fetcher: Fetch = fetch): Promise<ParserExports> {
  const response = await fetcher(url);
  if (!response.ok) throw new Error(`The browser parser is not available (${response.status}).`);
  const { instance } = await WebAssembly.instantiate(await response.arrayBuffer(), {});
  return instance.exports as unknown as ParserExports;
}

/** Copy the replay into the module, parse it, and copy the three files back out. */
export function runParser(parser: ParserExports, replay: Uint8Array, name: string): Extract {
  const nameBytes = new TextEncoder().encode(name);
  const replayPtr = parser.vra_alloc(replay.length);
  const namePtr = parser.vra_alloc(nameBytes.length);
  try {
    // Views are taken after each call: the memory buffer is replaced when it grows.
    new Uint8Array(parser.memory.buffer, replayPtr, replay.length).set(replay);
    new Uint8Array(parser.memory.buffer, namePtr, nameBytes.length).set(nameBytes);
    const failed = parser.vra_parse(replayPtr, replay.length, namePtr, nameBytes.length) !== 0;
    const part = (index: number) => new Uint8Array(parser.memory.buffer, parser.vra_part_ptr(index), parser.vra_part_len(index)).slice();
    if (failed) throw new Error(new TextDecoder().decode(part(3)) || 'The replay could not be parsed.');
    return { manifest: part(0), movement: part(1), events: part(2) };
  } finally {
    parser.vra_free(replayPtr, replay.length);
    parser.vra_free(namePtr, nameBytes.length);
    parser.vra_clear();
  }
}

/** Run the parser in a Web Worker, so the page stays responsive while it works. */
export function parseInWorker(file: File, signal?: AbortSignal): Promise<Extract> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(new DOMException('Aborted', 'AbortError')); return; }
    const worker = new Worker(new URL('./parser-worker.ts', import.meta.url), { type: 'module' });
    const stop = () => { worker.terminate(); signal?.removeEventListener('abort', abort); };
    const abort = () => { stop(); reject(new DOMException('Aborted', 'AbortError')); };
    signal?.addEventListener('abort', abort, { once: true });
    worker.onmessage = (event: MessageEvent<{ extract?: Extract; error?: string }>) => {
      stop();
      if (event.data.extract) resolve(event.data.extract);
      else reject(new Error(event.data.error ?? 'The replay could not be parsed.'));
    };
    // A trap, such as running out of memory, arrives here.
    worker.onerror = event => { stop(); reject(new Error(event.message || 'The browser parser stopped.')); };
    worker.postMessage({ file, url: new URL(PARSER_URL, location.href).href });
  });
}

async function gzip(bytes: Uint8Array): Promise<Blob> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Response(stream).blob();
}

export async function uploadExtract(extract: Extract, fetcher: Fetch = fetch, signal?: AbortSignal): Promise<string> {
  const body = new FormData();
  for (const key of ['manifest', 'movement', 'events'] as const) {
    body.append(key, await gzip(extract[key]), `${key}.gz`);
  }
  const response = await fetcher('/api/extracts', { method: 'POST', body, signal });
  if (!response.ok) {
    let detail: unknown;
    try { detail = (await response.json() as { detail?: unknown }).detail; } catch { /* Use the fallback. */ }
    throw new Error(typeof detail === 'string' && detail ? detail : `The server returned an error (${response.status}).`);
  }
  const data = await response.json() as { id?: unknown };
  if (typeof data.id !== 'string' || !isReplayId(data.id)) throw new Error('The server returned an invalid replay ID.');
  return data.id;
}
