// Runs parser/wasm off the main thread. See browser-parser.ts.
import { loadParser, runParser } from './browser-parser';

interface WorkerScope {
  onmessage: ((event: MessageEvent<{ file: File; url: string }>) => void) | null;
  postMessage(message: unknown, transfer?: Transferable[]): void;
}
const scope = self as unknown as WorkerScope;

scope.onmessage = async event => {
  try {
    const { file, url } = event.data;
    const parser = await loadParser(url);
    // The server saves .vrf uploads as replay.vrf, so the result names it the same either way.
    const extract = runParser(parser, new Uint8Array(await file.arrayBuffer()), 'replay.vrf');
    scope.postMessage({ extract }, [extract.manifest.buffer, extract.movement.buffer, extract.events.buffer]);
  } catch (error) {
    scope.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};
