import { describe, expect, it } from 'vitest';
import { matchLabel, publishedMatches } from './site';

const id = (c: string) => c.repeat(32);

describe('published match list', () => {
  it('keeps well-formed entries in order and drops the rest', () => {
    const list = publishedMatches({
      matches: [
        { id: id('a'), map: 'Haven', rounds: 23, teams: [{ team: 'Red', wins: 13 }, { team: 'Blue', wins: 10 }] },
        { id: '../etc', map: 'Bind', rounds: 1, teams: [] },
        { id: id('b'), map: null, rounds: 0, teams: [] },
        'junk',
      ],
    });
    expect(list.map(m => m.id)).toEqual([id('a'), id('b')]);
  });
  it('treats a missing or broken index as empty', () => {
    expect(publishedMatches(null)).toEqual([]);
    expect(publishedMatches({ matches: 'x' })).toEqual([]);
  });
  it('labels a match by map, score and rounds', () => {
    const [haven, unknown] = publishedMatches({
      matches: [
        { id: id('a'), map: 'Haven', rounds: 23, teams: [{ team: 'Red', wins: 13 }, { team: 'Blue', wins: 10 }] },
        { id: id('b'), map: null, rounds: 1, teams: [] },
      ],
    });
    expect(matchLabel(haven)).toBe('Haven: Red 13, Blue 10, 23 rounds');
    expect(matchLabel(unknown)).toBe('Unknown map: 1 round');
  });
});
