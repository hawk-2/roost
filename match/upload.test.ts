import { afterEach, describe, expect, it, vi } from 'vitest';
import { pollReplay, uploadReplay, validateReplay } from './upload';

const id = 'a'.repeat(32);
const makeFile = (contents: string, name: string): globalThis.File => Object.assign(new Blob([contents]), { name }) as globalThis.File;
const file = () => makeFile('replay', 'test.VRF');
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
afterEach(() => vi.useRealTimers());
describe('replay upload', () => {
  it('validates name and size', () => {
    expect(validateReplay(file())).toBeNull();
    expect(validateReplay(makeFile('x', 'test.txt'))).toMatch(/\.vrf/);
    expect(validateReplay(makeFile('', 'test.vrf'))).toMatch(/empty/);
    expect(validateReplay({ name: 'test.vrf', size: 100 * 1024 * 1024 + 1 } as globalThis.File)).toMatch(/100 MB/);
    // A full 23-round match is 53 MB.
    expect(validateReplay({ name: 'test.vrf', size: 53_429_273 } as globalThis.File)).toBeNull();
  });
  it('uploads exactly one file field and checks the returned id', async () => {
    const fake = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      expect(init?.method).toBe('POST');
      const keys: string[] = [];
      (init?.body as FormData).forEach((_value, key) => keys.push(key));
      expect(keys).toEqual(['file']);
      return response({ id });
    });
    expect(await uploadReplay(file(), fake)).toBe(id);
    await expect(uploadReplay(file(), async () => response({ id: '../bad' }))).rejects.toThrow('invalid replay ID');
  });
  it.each([400, 413, 503])('uses server detail for HTTP %i', async code => {
    await expect(uploadReplay(file(), async () => response({ detail: `problem ${code}` }, code))).rejects.toThrow(`problem ${code}`);
  });
  it('reports network errors', async () => {
    await expect(uploadReplay(file(), async () => { throw new TypeError('offline'); })).rejects.toThrow('Could not reach the server');
  });
});
describe('replay polling', () => {
  it('polls to done', async () => {
    vi.useFakeTimers();
    const statuses: string[] = [];
    const fake = vi.fn().mockResolvedValueOnce(response({ id, status: 'queued' })).mockResolvedValueOnce(response({ id, status: 'done' }));
    const promise = pollReplay(id, status => statuses.push(status), fake);
    await vi.advanceTimersByTimeAsync(2000);
    await promise;
    expect(statuses).toEqual(['queued', 'done']);
    expect(fake).toHaveBeenCalledTimes(2);
  });
  it('reports failure', async () => {
    vi.useFakeTimers();
    const promise = pollReplay(id, () => {}, async () => response({ id, status: 'failed', error: 'Parser failed' }));
    const assertion = expect(promise).rejects.toThrow('Parser failed');
    await vi.advanceTimersByTimeAsync(1000);
    await assertion;
  });
  it('stops after five minutes', async () => {
    vi.useFakeTimers();
    const fake = vi.fn(async () => response({ id, status: 'parsing' }));
    const promise = pollReplay(id, () => {}, fake);
    const assertion = expect(promise).rejects.toThrow('longer than 5 minutes');
    await vi.advanceTimersByTimeAsync(300000);
    await assertion;
    expect(fake).toHaveBeenCalledTimes(299);
  });
});
