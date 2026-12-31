// Analyse a replay without a server: the parser module reads it, the analysis module works out
// the result, and local-store.ts keeps it on this device.
import { geometryUrl } from './geometry';
import { parseInWorker, type Extract } from './browser-parser';
import { keepLocalMatches } from './local-store';
import { validateReplay } from './upload';

export type AnalysisStage = 'reading' | 'analyzing' | 'saving';

export const ANALYSIS_URL = `${import.meta.env.BASE_URL}vra_analysis.wasm`;

/** What the analysis worker is sent, and what it answers. */
export interface AnalysisRequest { extract: Extract; url: string; meshUrl: string | null }
export type AnalysisReply = { stage: AnalysisStage } | { id: string } | { error: string };

/** Where the mesh of the replay's map would be, by the name in the parser's manifest. */
export function meshUrl(manifest: Uint8Array): string | null {
  const name: unknown = (JSON.parse(new TextDecoder().decode(manifest)) as { map_display_name?: unknown }).map_display_name;
  return typeof name === 'string' ? geometryUrl({ id: '', geometry: null, name }) : null;
}

function analyzeInWorker(extract: Extract, onStage: (stage: AnalysisStage) => void, signal?: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(new DOMException('Aborted', 'AbortError')); return; }
    const worker = new Worker(new URL('./analysis-worker.ts', import.meta.url), { type: 'module' });
    const stop = () => { worker.terminate(); signal?.removeEventListener('abort', abort); };
    const abort = () => { stop(); reject(new DOMException('Aborted', 'AbortError')); };
    signal?.addEventListener('abort', abort, { once: true });
    worker.onmessage = (event: MessageEvent<AnalysisReply>) => {
      const reply = event.data;
      if ('stage' in reply) { onStage(reply.stage); return; }
      stop();
      if ('id' in reply) resolve(reply.id);
      else reject(new Error(reply.error));
    };
    worker.onerror = event => { stop(); reject(new Error(event.message || 'The browser analysis stopped.')); };
    const absolute = (url: string) => new URL(url, location.href).href;
    const mesh = meshUrl(extract.manifest);
    const message: AnalysisRequest = { extract, url: absolute(ANALYSIS_URL), meshUrl: mesh && absolute(mesh) };
    // Handed over, not copied: movement alone is a few hundred megabytes for a full match.
    worker.postMessage(message, [extract.manifest.buffer, extract.movement.buffer, extract.events.buffer]);
  });
}

/** Analyse a replay on this device and save it here. Resolves to the id for `?replay=`. */
export async function analyzeReplay(file: File, options: { onStage?: (stage: AnalysisStage) => void; signal?: AbortSignal } = {}): Promise<string> {
  const { onStage = () => {}, signal } = options;
  const invalid = validateReplay(file);
  if (invalid) throw new Error(invalid);
  onStage('reading');
  // The parser's worker has ended, and its memory is free, before the analysis starts.
  const extract = await parseInWorker(file, signal);
  onStage('analyzing');
  const id = await analyzeInWorker(extract, onStage, signal);
  await keepLocalMatches();
  return id;
}

/** Say what went wrong in the visitor's terms. The original goes to the console. */
export function explainFailure(error: unknown): string {
  const reason = error instanceof Error ? error.message : String(error);
  if (/no payload transform/.test(reason)) return "This replay is from a game patch eVal can't read yet.";
  if (/not available|Failed to fetch|NetworkError|Load failed/.test(reason)) return "eVal's replay reader didn't load. Check your connection and try again.";
  if (/quota/i.test(reason) || (error instanceof DOMException && error.name === 'QuotaExceededError')) return 'This device is out of space. Remove a saved match and try again.';
  if (/memory|unreachable|allocation/i.test(reason)) return 'Your browser ran out of memory. Close other tabs or try a computer.';
  return "This replay couldn't be read. It may be damaged or incomplete.";
}
