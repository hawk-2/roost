import { describe, expect, it } from 'vitest';
import { loadMesh, runAnalysis, type AnalysisExports } from './analysis-module';
import { analyzeReplay, explainFailure, meshUrl } from './local-analysis';

const encode = (text: string) => new TextEncoder().encode(text);
const decode = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

// A stand-in for analysis/src/browser.rs: writes the movement back as match.json, or fails.
function fakeAnalysis(fail = false) {
  const memory = new WebAssembly.Memory({ initial: 1 });
  let next = 8;
  let files: [name: [number, number], bytes: [number, number]][] = [];
  const write = (bytes: Uint8Array): [number, number] => {
    const pointer = next;
    new Uint8Array(memory.buffer, pointer, bytes.length).set(bytes);
    next += bytes.length + 8;
    return [pointer, bytes.length];
  };
  const analysis: AnalysisExports = {
    memory,
    vra_alloc: length => { const pointer = next; next += length + 8; return pointer; },
    vra_analyze: (_manifest, _manifestLen, movement, movementLen) => {
      memory.grow(1); // detaches every view taken so far
      const echoed = new Uint8Array(memory.buffer, movement, movementLen).slice();
      files = fail
        ? [[write(encode('error')), write(encode('more than 32 players'))]]
        : [[write(encode('duels/d001.json')), write(encode('{}'))], [write(encode('match.json')), write(echoed)]];
      return fail ? 1 : 0;
    },
    vra_file_count: () => files.length,
    vra_name_ptr: i => files[i][0][0],
    vra_name_len: i => files[i][0][1],
    vra_file_ptr: i => files[i][1][0],
    vra_file_len: i => files[i][1][1],
    vra_clear: () => { files = []; },
  };
  return analysis;
}
const extract = () => ({ manifest: encode('{}'), movement: encode('moves'), events: encode('') });

describe('browser analysis', () => {
  it('copies the parser files in and every result file out, then frees them', () => {
    const analysis = fakeAnalysis();
    const files = runAnalysis(analysis, extract());
    expect(files.map(([name, bytes]) => [name, decode(bytes)])).toEqual([['duels/d001.json', '{}'], ['match.json', 'moves']]);
    expect(analysis.vra_file_count()).toBe(0);
  });
  it('reports the analysis error', () => {
    const analysis = fakeAnalysis(true);
    expect(() => runAnalysis(analysis, extract())).toThrow('more than 32 players');
    expect(analysis.vra_file_count()).toBe(0);
  });
  it("finds the mesh by the map's name, and does without one", async () => {
    expect(meshUrl(encode('{"map_display_name":"Haven"}'))).toBe('/api/geometry/haven.glb');
    expect(meshUrl(encode('{}'))).toBeNull();
    expect(await loadMesh('/x.glb', async () => new Response('mesh'))).toHaveLength(4);
    expect(await loadMesh('/x.glb', async () => new Response('page', { status: 404 }))).toHaveLength(0);
    expect(await loadMesh('/x.glb', async () => { throw new TypeError('offline'); })).toHaveLength(0);
    expect(await loadMesh(null)).toHaveLength(0);
  });
  it('refuses a file that is not a replay before doing any work', async () => {
    const file = Object.assign(new Blob(['x']), { name: 'clip.mp4' }) as globalThis.File;
    await expect(analyzeReplay(file)).rejects.toThrow('.vrf');
  });
  it.each([
    ["no payload transform is registered for replay branch 'x'", 'patch'],
    ['The browser analysis is not available (404).', "didn't load"],
    ['QuotaExceededError: full', 'out of space'],
    ['RuntimeError: unreachable', 'out of memory'],
    ['bad chunk', "couldn't be read"],
  ])('explains "%s"', (reason, expected) => {
    expect(explainFailure(new Error(reason))).toContain(expected);
  });
});
