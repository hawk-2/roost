import { describe, expect, it } from 'vitest';
import { playerLabel, playerName, sideOf, teamColor } from './players';
import type { Player } from './types';

const players: Player[] = [
  { player_id: 'p-1', character_guids: [1], team: 'Blue', agent: 'Jett' },
  { player_id: 'p-2', character_guids: [2], team: 'unknown', agent: null },
  { player_id: 'p-3', character_guids: [3], team: 'Red', agent: null },
];

describe('players', () => {
  it('labels with agent and team when known', () => {
    expect(playerLabel(players, 'p-1')).toBe('Jett (Blue)');
    expect(playerLabel(players, 'p-2')).toBe('p-2');
    expect(playerLabel(players, 'p-3')).toBe('Red');
    expect(playerLabel(players, 'p-9')).toBe('p-9');
    expect(playerName(players, 'p-1')).toBe('Jett');
  });
  it('colours teams by name and by old side values', () => {
    expect(teamColor('Blue')).toBe(teamColor('defense'));
    expect(teamColor('Red')).toBe(teamColor('attack'));
    expect(teamColor('unknown')).toBeNull();
  });
  it('finds the side a team played in a round', () => {
    const match = { rounds: [{ number: 1, start_ms: 0, end_ms: 1, winner_team: 'attack' as const, sides: { Blue: 'defense' as const, Red: 'attack' as const } }] };
    expect(sideOf(match, 1, 'Blue')).toBe('defense');
    expect(sideOf(match, 2, 'Blue')).toBeNull();
    expect(sideOf(match, null, 'Blue')).toBeNull();
  });
});
