import { expect, it, vi } from 'vitest';
import { onRestore } from './restore';

it('runs only when the browser restores the page', () => {
  const target = new EventTarget();
  const run = vi.fn();
  onRestore(run, target);
  target.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: false }));
  expect(run).not.toHaveBeenCalled();
  target.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
  expect(run).toHaveBeenCalledOnce();
});
