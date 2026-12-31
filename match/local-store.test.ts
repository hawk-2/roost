import { describe, expect, it } from 'vitest';
import type { Match } from './types';
import { isReplayId } from './data';
import { matchLabel } from './site';
import { describeMatch, listLocalMatches, randomId, readLocalFile } from './local-store';

describe('matches on this device', () => {
  it('makes ids that work in a replay link and say nothing about the file', () => {
    const [a, b] = [randomId(), randomId()];
    expect(isReplayId(a)).toBe(true);
    expect(a).not.toBe(b);
  });
  it('lists a match the way published ones are listed', () => {
    const match = {
      source: { sha256: 'f'.repeat(64) }, map: { id: 'x', geometry: null, name: 'Haven' },
      players: [{ player_id: 'p-1', team: 'Red' }, { player_id: 'p-2', team: 'Blue' }],
      rounds: [{ number: 1, winner_team_name: 'Red' }, { number: 2, winner_team_name: 'Red' }],
    } as unknown as Match;
    const entry = describeMatch(match, 'a'.repeat(32), 5);
    expect(entry).toMatchObject({ addedAt: 5, sha256: 'f'.repeat(64) });
    expect(matchLabel(entry)).toBe('Haven: Blue 0, Red 2, 2 rounds');
  });
  it('has nothing where the browser has no storage', async () => {
    expect(await listLocalMatches()).toEqual([]);
    expect(await readLocalFile('a'.repeat(32), 'match.json')).toBeUndefined();
  });
});
