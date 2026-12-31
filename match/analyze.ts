/** From a chosen file to a match that can be opened, whichever build this is. */
import { STATIC_SITE } from './site';
import { parseInWorker, uploadExtract } from './browser-parser';
import { analyzeReplay, explainFailure, type AnalysisStage } from './local-analysis';
import { pollReplay, uploadReplay, validateReplay, type ReplayStatus } from './upload';

export type Stage = AnalysisStage | 'uploading' | 'queued';
export interface AnalyzeOptions { onStage?: (stage: Stage) => void; signal?: AbortSignal }

const SERVER_STAGES: Partial<Record<ReplayStatus, Stage>> = { queued: 'queued', parsing: 'reading', analyzing: 'analyzing' };

/**
 * Analyse a replay and resolve to the id for `?replay=`. It happens on this device. Only a build
 * with a server falls back to uploading. Errors are ready to show.
 */
export async function analyzeFile(file: File, { onStage = () => {}, signal }: AnalyzeOptions = {}): Promise<string> {
  const invalid = validateReplay(file);
  if (invalid) throw new Error(invalid);
  try {
    return await analyzeReplay(file, { onStage, signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    console.warn('Analysing in the browser failed.', error);
    if (STATIC_SITE) throw new Error(explainFailure(error));
  }
  const id = await upload(file, onStage, signal);
  await pollReplay(id, status => { const stage = SERVER_STAGES[status]; if (stage) onStage(stage); }, fetch, signal);
  return id;
}

/** Send the server the parsed data, or the whole replay when this browser can't parse it. */
async function upload(file: File, onStage: (stage: Stage) => void, signal?: AbortSignal): Promise<string> {
  try {
    onStage('reading');
    const extract = await parseInWorker(file, signal);
    onStage('uploading');
    return await uploadExtract(extract, fetch, signal);
  } catch (error) {
    if (signal?.aborted) throw error;
    console.warn('Parsing in the browser failed, so the replay file is uploaded instead.', error);
    onStage('uploading');
    return uploadReplay(file, fetch, signal);
  }
}
