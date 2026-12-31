import { expect, it } from 'vitest';
import { count, median, percent, ratio } from './format';

it('formats counts, rates and medians', () => {
  expect(count(1248.7)).toBe('1,249');
  expect(percent(267, 1249)).toBe('21%');
  expect(ratio(267, 1249)).toBe('21% (267 of 1,249)');
  expect(ratio(0, 0)).toBe('-');
  expect(median([])).toBeNull();
  expect(median([9, 1, 5])).toBe(5);
  expect(median([9, 1])).toBe(5);
});
