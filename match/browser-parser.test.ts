import { describe, expect, it, vi } from 'vitest';
import { runParser, uploadExtract, type ParserExports } from './browser-parser';

const id = 'b'.repeat(32);
const encode = (text: string) => new TextEncoder().encode(text);
const decode = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

// A stand-in for parser/wasm: echoes the name as the manifest, or fails.
function fakeParser(fail = false) {
  const memory = new WebAssembly.Memory({ initial: 1 });
  let next = 8;
  const parts: [number, number][] = [];
  const freed: number[] = [];
  const write = (bytes: Uint8Array) => {
    const ptr = next;
    new Uint8Array(memory.buffer, ptr, bytes.length).set(bytes);
    next += bytes.length + 8;
    return [ptr, bytes.length] as [number, number];
  };
  const parser: ParserExports = {
    memory,
    vra_alloc: len => { const ptr = next; next += len + 8; return ptr; },
    vra_free: ptr => { freed.push(ptr); },
    vra_parse: (replay, replayLen, name, nameLen) => {
      const view = (ptr: number, len: number) => new Uint8Array(memory.buffer, ptr, len);
      if (fail) { parts[3] = write(encode('no payload transform is registered')); return 1; }
      parts[0] = write(view(name, nameLen).slice());
      parts[1] = write(view(replay, replayLen).slice());
      parts[2] = write(encode('events'));
      return 0;
    },
    vra_part_ptr: index => parts[index]?.[0] ?? 0,
    vra_part_len: index => parts[index]?.[1] ?? 0,
    vra_clear: () => { parts.length = 0; },
  };
  return { parser, freed };
}

describe('browser parser', () => {
  it('copies the replay in and the three files out, then frees everything', () => {
    const { parser, freed } = fakeParser();
    const extract = runParser(parser, encode('replay bytes'), 'match.vrf');
    expect(decode(extract.manifest)).toBe('match.vrf');
    expect(decode(extract.movement)).toBe('replay bytes');
    expect(decode(extract.events)).toBe('events');
    expect(freed).toHaveLength(2);
    expect(parser.vra_part_len(0)).toBe(0);
  });
  it('reports the parser error', () => {
    const { parser, freed } = fakeParser(true);
    expect(() => runParser(parser, encode('x'), 'match.vrf')).toThrow('no payload transform');
    expect(freed).toHaveLength(2);
  });
  it('uploads the three files gzip-compressed', async () => {
    const fields: Record<string, string> = {};
    const fake = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      expect(url).toBe('/api/extracts');
      const pending: Promise<void>[] = [];
      (init?.body as FormData).forEach((value, key) => {
        const stream = (value as Blob).stream().pipeThrough(new DecompressionStream('gzip'));
        pending.push(new Response(stream).text().then(text => { fields[key] = text; }));
      });
      await Promise.all(pending);
      return new Response(JSON.stringify({ id }), { status: 202 });
    });
    const extract = { manifest: encode('{}'), movement: encode('m'), events: encode('e') };
    expect(await uploadExtract(extract, fake)).toBe(id);
    expect(fields).toEqual({ manifest: '{}', movement: 'm', events: 'e' });
  });
  it('uses the server detail on errors', async () => {
    const fake = async () => new Response(JSON.stringify({ detail: 'too large' }), { status: 413 });
    const extract = { manifest: encode(''), movement: encode(''), events: encode('') };
    await expect(uploadExtract(extract, fake)).rejects.toThrow('too large');
  });
});
