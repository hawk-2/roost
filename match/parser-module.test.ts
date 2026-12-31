// Runs the real browser modules on the public harbor sample. Bazel builds them, runs the native
// parser and analysis to compare with, and gives the paths. Plain `pnpm test` skips this.
// @ts-expect-error The viewer has no Node types, and only this test needs Node.
import { readFile } from 'node:fs/promises';
// @ts-expect-error As above.
import { env } from 'node:process';
import { describe, expect, it } from 'vitest';
import { loadAnalysis, runAnalysis } from './analysis-module';
import { loadParser, runParser } from './browser-parser';

const lines = (bytes: Uint8Array) => new TextDecoder().decode(bytes).trim().split('\n').map(line => JSON.parse(line));

describe.skipIf(!env.VRA_PARSER_WASM || !env.VRA_HARBOR_REPLAY)('the built parser module', () => {
  it('parses a replay into the three upload files', async () => {
    const module = await readFile(env.VRA_PARSER_WASM);
    const parser = await loadParser('vra_parser.wasm', async () => new Response(module));
    const extract = runParser(parser, await readFile(env.VRA_HARBOR_REPLAY), 'replay.vrf');
    expect(lines(extract.manifest)).toHaveLength(1);
    expect(new Set(lines(extract.events).map(event => event.type))).toContain('valorant_round_started');
    expect(lines(extract.movement).every(row => Number.isInteger(row.time_ms) && row.position)).toBe(true);
  });
});

describe.skipIf(!env.VRA_ANALYSIS_WASM || !env.VRA_HARBOR_RESULTS)('the built analysis module', () => {
  it('writes the same bytes as the native analysis', async () => {
    const module = async (path: string) => new Response(await readFile(path));
    const parser = await loadParser('', () => module(env.VRA_PARSER_WASM));
    const analysis = await loadAnalysis('', () => module(env.VRA_ANALYSIS_WASM));
    const files = runAnalysis(analysis, runParser(parser, await readFile(env.VRA_HARBOR_REPLAY), 'harbor.vrf'));
    expect(files.length).toBeGreaterThan(4);
    for (const [name, bytes] of files) {
      const native = new TextDecoder().decode(await readFile(`${env.VRA_HARBOR_RESULTS}/${name}`));
      expect(new TextDecoder().decode(bytes) === native, name).toBe(true);
    }
  });
});
