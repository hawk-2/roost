import { isReplayId } from './data';

export const MAX_REPLAY_SIZE = 100 * 1024 * 1024;
export const POLL_TIMEOUT_MS = 5 * 60 * 1000;
type Fetch = typeof fetch;
export type ReplayStatus = 'queued' | 'parsing' | 'analyzing' | 'done' | 'failed';
interface StatusResponse { id: string; status: ReplayStatus; error?: string | null }

export function validateReplay(file: File): string | null {
  if (!file.name.toLowerCase().endsWith('.vrf')) return 'Choose a .vrf replay file.';
  if (file.size === 0) return 'The replay file is empty.';
  if (file.size > MAX_REPLAY_SIZE) return 'The replay must be 100 MB or smaller.';
  return null;
}
async function request(fetcher: Fetch, url: string, init?: RequestInit): Promise<Response> {
  try { return await fetcher(url, init); }
  catch (error) {
    if (init?.signal?.aborted) throw error;
    throw new Error('Could not reach the server');
  }
}
async function responseError(response: Response): Promise<Error> {
  let detail: unknown;
  try { detail = (await response.json() as { detail?: unknown }).detail; } catch { /* Use a status-specific fallback. */ }
  if (typeof detail === 'string' && detail) return new Error(detail);
  const fallback: Record<number, string> = { 400: 'The server rejected this replay file.', 413: 'The replay is too large.', 503: 'The server is not configured to process replays.' };
  return new Error(fallback[response.status] ?? `The server returned an error (${response.status}).`);
}
export async function uploadReplay(file: File, fetcher: Fetch = fetch, signal?: AbortSignal): Promise<string> {
  const validation = validateReplay(file);
  if (validation) throw new Error(validation);
  const body = new FormData();
  body.append('file', file);
  const response = await request(fetcher, '/api/replays', { method: 'POST', body, signal });
  if (!response.ok) throw await responseError(response);
  const data = await response.json() as { id?: unknown };
  if (typeof data.id !== 'string' || !isReplayId(data.id)) throw new Error('The server returned an invalid replay ID.');
  return data.id;
}
export async function pollReplay(id: string, onStatus: (status: ReplayStatus) => void, fetcher: Fetch = fetch, signal?: AbortSignal): Promise<void> {
  if (!isReplayId(id)) throw new Error('The server returned an invalid replay ID.');
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort, { once: true });
  let timedOut = false;
  const timeout = setTimeout(() => { timedOut = true; controller.abort(); }, POLL_TIMEOUT_MS);
  try {
    while (true) {
      await new Promise<void>((resolve, reject) => {
        if (controller.signal.aborted) { reject(new DOMException('Aborted', 'AbortError')); return; }
        const timer = setTimeout(() => { controller.signal.removeEventListener('abort', cancel); resolve(); }, 1000);
        const cancel = () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); };
        controller.signal.addEventListener('abort', cancel, { once: true });
      });
      const response = await request(fetcher, `/api/replays/${id}`, { signal: controller.signal });
      if (!response.ok) throw await responseError(response);
      const data = await response.json() as StatusResponse;
      if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      if (!['queued', 'parsing', 'analyzing', 'done', 'failed'].includes(data.status)) throw new Error('The server returned an unknown replay status.');
      onStatus(data.status);
      if (data.status === 'failed') throw new Error(data.error || 'Replay processing failed.');
      if (data.status === 'done') return;
    }
  } catch (error) {
    if (timedOut) throw new Error('Processing took longer than 5 minutes. Please try again.');
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}
