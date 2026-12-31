// Runs the analysis off the main thread and saves the result. See local-analysis.ts.
import { loadAnalysis, loadMesh, runAnalysis } from './analysis-module';
import type { AnalysisReply, AnalysisRequest } from './local-analysis';
import { saveLocalMatch } from './local-store';

interface WorkerScope {
  onmessage: ((event: MessageEvent<AnalysisRequest>) => void) | null;
  postMessage(message: AnalysisReply): void;
}
const scope = self as unknown as WorkerScope;

scope.onmessage = async event => {
  try {
    const { extract, url, meshUrl } = event.data;
    const [analysis, mesh] = await Promise.all([loadAnalysis(url), loadMesh(meshUrl)]);
    const files = runAnalysis(analysis, extract, mesh);
    scope.postMessage({ stage: 'saving' });
    scope.postMessage({ id: await saveLocalMatch(files) });
  } catch (error) {
    // DOMException messages vary by browser, so the name goes along: explainFailure looks for it.
    scope.postMessage({ error: error instanceof Error ? `${error.name}: ${error.message}` : String(error) });
  }
};
