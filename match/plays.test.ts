import { describe, expect, it } from 'vitest';
import type { PlayPhase, RoundPlay } from './types';
import { atTheHit, attackRoleAt, nextHit, phaseWords, playLine, roleOf } from './plays';

const phase = (extra: Partial<PlayPhase>): PlayPhase => ({
  kind: 'hit', site: 'B', from_ms: 10_000, to_ms: 20_000, entrances: [], util: 0, lost: 0, killed: 0, damage_taken: 0, on_site: 0, outcome: 'fake', certainty: 'clear', reasons: [], ...extra,
});
const play: RoundPlay = {
  title: 'A split', summary: '', attackers: 'Blue', style: 'split', site: 'A',
  phases: [phase({}), phase({ site: 'A', from_ms: 40_000, to_ms: 50_000, outcome: 'planted' })],
  positions: [{ t_ms: 0, label: 'Setup', split: '4-1', attack: [], defense: [] }, { t_ms: 40_000, label: 'At the hit', split: '3-1-1', attack: [], defense: [] }],
  roles: [{ player_id: 'me', role: 'lurk', area: 'B Main', with: [], until_ms: 30_000 }],
  defense: { setup: null, retake: false, rotated: [], roles: [{ player_id: 'foe', role: 'anchor', area: 'A Site' }] },
};

describe('plays', () => {
  it('names a phase and hedges when it is a guess', () => {
    expect(phaseWords(phase({}))).toMatchObject({ name: 'B hit', outcome: 'fake' });
    expect(phaseWords(phase({ certainty: 'likely' })).outcome).toBe('looks like a fake');
    expect(phaseWords(phase({ outcome: 'forced_off', certainty: 'unclear' })).outcome).toBe('left');
    expect(phaseWords(phase({ kind: 'show', outcome: 'pulled_out', certainty: 'likely' }))).toMatchObject({ name: 'Outside B', outcome: 'looks pulled out' });
    expect(phaseWords(phase({ kind: 'default', site: null, outcome: null }))).toEqual({ name: 'Default', outcome: null, icon: null });
    expect(phaseWords(phase({ outcome: 'new one' as never })).outcome).toBeNull();
  });
  it('puts the play in one line, for either side', () => {
    expect(playLine(play, 'me', 'Blue', 20_000)).toBe('Your team: A split, 3-1-1. You: lurk, B Main.');
    expect(playLine(play, 'foe', 'Red', 20_000)).toBe('Enemy team: A split, 3-1-1. You: anchor, A Site.');
    expect(playLine({ ...play, title: 'B fake, then A split' }, 'nobody', 'Blue', 20_000)).toBe('Your team: B fake, then A split (3-1-1).');
  });
  it('leaves out a role that is over', () => {
    expect(playLine(play, 'me', 'Blue', 45_000)).toBe('Your team: A split, 3-1-1.');
  });
  it('knows nothing without a play', () => {
    for (const none of [null, undefined]) {
      expect(playLine(none, 'me', 'Blue', 20_000)).toBeNull();
      expect(roleOf(none, 'me')).toBeNull();
      expect(attackRoleAt(none, 'me', 0)).toBeNull();
      expect(nextHit(none, 0)).toBeNull();
    }
    expect(atTheHit({ ...play, positions: [] })).toBeNull();
  });
  it('ends a role when it is over', () => {
    expect(attackRoleAt(play, 'me', 30_000)).toBe('lurk');
    expect(attackRoleAt(play, 'me', 30_001)).toBeNull();
  });
  it('finds the hit at a moment and the next one', () => {
    expect(nextHit(play, 15_000)?.site).toBe('A');
  });
});
