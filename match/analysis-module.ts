// The analysis compiled to WebAssembly: analysis/src built by scripts/build-analysis-wasm.sh into
// public/vra_analysis.wasm. The worker runs this, so nothing here may need the page.
import type { Extract } from './browser-parser';
import type { ResultFile } from './local-store';

/** The functions analysis/src/browser.rs exports. */
export interface AnalysisExports {
  memory: WebAssembly.Memory;
  vra_alloc(len: number): number;
  /** Takes over the four buffers and frees them. The mesh is empty when there is none. */
  vra_analyze(
    manifest: number, manifestLen: number, movement: number, movementLen: number,
    events: number, eventsLen: number, mesh: number, meshLen: number,
  ): number;
  vra_file_count(): number;
  vra_name_ptr(index: number): number;
  vra_name_len(index: number): number;
  vra_file_ptr(index: number): number;
  vra_file_len(index: number): number;
  vra_clear(): void;
}

export async function loadAnalysis(url: string, fetcher: typeof fetch = fetch): Promise<AnalysisExports> {
  const response = await fetcher(url);
  if (!response.ok) throw new Error(`The browser analysis is not available (${response.status}).`);
  const { instance } = await WebAssembly.instantiate(await response.arrayBuffer(), {});
  return instance.exports as unknown as AnalysisExports;
}

/** The map's walls, which first sight and reaction time need. Empty when there is no mesh for it. */
export async function loadMesh(url: string | null, fetcher: typeof fetch = fetch): Promise<Uint8Array> {
  const response = url ? await fetcher(url).catch(() => null) : null;
  return response?.ok ? new Uint8Array(await response.arrayBuffer()) : new Uint8Array();
}

/** Copy the parser's files in, analyse them, and copy the result files out. */
export function runAnalysis(analysis: AnalysisExports, extract: Extract, mesh: Uint8Array = new Uint8Array()): ResultFile[] {
  const copyIn = (bytes: Uint8Array): [number, number] => {
    const pointer = analysis.vra_alloc(bytes.length);
    // The memory buffer is replaced when it grows, so views are taken after each call.
    new Uint8Array(analysis.memory.buffer, pointer, bytes.length).set(bytes);
    return [pointer, bytes.length];
  };
  const copyOut = (pointer: number, length: number) => new Uint8Array(analysis.memory.buffer, pointer, length).slice();
  const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
  try {
    const failed = analysis.vra_analyze(
      ...copyIn(extract.manifest), ...copyIn(extract.movement), ...copyIn(extract.events), ...copyIn(mesh),
    ) !== 0;
    const files = Array.from({ length: analysis.vra_file_count() }, (_, i): ResultFile => [
      text(copyOut(analysis.vra_name_ptr(i), analysis.vra_name_len(i))),
      copyOut(analysis.vra_file_ptr(i), analysis.vra_file_len(i)),
    ]);
    if (failed) throw new Error(files[0] ? text(files[0][1]) : 'The replay could not be analysed.');
    return files;
  } finally {
    analysis.vra_clear();
  }
}
