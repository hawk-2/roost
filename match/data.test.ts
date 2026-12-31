import { describe, expect, it } from 'vitest';
import { isDuelId, isReplayId, pickDuel, replayBase } from './data';
import type { Match } from './types';

const duel = (duel_id: string, importance: number, start_ms: number) => ({
  duel_id, importance, start_ms, end_ms: start_ms + 1, key_ms: start_ms, round: null,
  subject_id: 'p-1', opponent_id: 'p-2', winner_id: null, clip: `duels/${duel_id}.json`,
});
const match = { duels: [duel('d001', 0.4, 10), duel('d002', 0.9, 20), duel('d003', 0.9, 5)] } as unknown as Match;

describe('data', () => {
  it('validates ids', () => {
    expect(isReplayId('a'.repeat(32))).toBe(true);
    expect(isReplayId('../x')).toBe(false);
    expect(isDuelId('d001')).toBe(true);
    expect(isDuelId('../d001')).toBe(false);
  });
  it('picks the requested duel, else the most important (earliest on ties)', () => {
    expect(pickDuel(match, 'd001')?.duel_id).toBe('d001');
    expect(pickDuel(match, 'nope')?.duel_id).toBe('d003');
    expect(pickDuel(match, null)?.duel_id).toBe('d003');
  });
  it('opens a linked duel even when the chosen player is not in it', () => {
    const others = { ...duel('d004', 1, 30), subject_id: 'p-3', opponent_id: 'p-4' };
    const both = { duels: [...match.duels, others] };
    expect(pickDuel(both, 'd004', 'p-1')?.duel_id).toBe('d004');
    expect(pickDuel(both, null, 'p-1')?.duel_id).toBe('d003');
    expect(pickDuel(both, null, 'p-9')).toBeUndefined();
  });
  it('reads results from the server, or from published files on the static site', () => {
    const id = 'a'.repeat(32);
    expect(replayBase(id, false)).toBe(`/api/replays/${id}/`);
    expect(replayBase(id, true)).toBe(`/replays/${id}/`);
  });
});
