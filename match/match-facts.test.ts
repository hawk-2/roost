import { describe, expect, it } from 'vitest';
import type { InsightKill, OverviewEvent } from './types';
import { duelRecord, killDetail, matchups, roundAt, roundKills, score, type Duel, type Round } from './match-facts';

const round = (number: number, start_ms: number, winner: string): Round =>
  ({ number, start_ms, end_ms: start_ms + 500, winner_team: 'attack', winner_team_name: winner });
const rounds = [round(1, 0, 'Red'), round(2, 1000, 'Blue'), round(3, 2000, 'Red')];
const kill = (t_ms: number, attacker_id: string, victim_id: string): OverviewEvent =>
  ({ t_ms, kind: 'kill', attacker_id, victim_id, duel_id: null });
const duel = (subject_id: string, opponent_id: string, winner_id: string | null) =>
  ({ subject_id, opponent_id, winner_id }) as Duel;

describe('match facts', () => {
  it('counts rounds won per team', () => {
    const players = [{ player_id: 'a', character_guids: [], team: 'Blue', agent: null }, { player_id: 'b', character_guids: [], team: 'Red', agent: null }];
    expect(score({ rounds, players })).toEqual([{ team: 'Blue', wins: 1 }, { team: 'Red', wins: 2 }]);
  });

  it('puts a kill after the round ended into that round', () => {
    const events = [kill(900, 'a', 'b'), kill(1100, 'b', 'a'), kill(2100, 'a', 'b')];
    expect(roundKills(rounds, 1, events).map(e => e.t_ms)).toEqual([900]);
    expect(roundKills(rounds, 3, events).map(e => e.t_ms)).toEqual([2100]);
    expect(roundKills(rounds, 9, events)).toEqual([]);
  });

  it('finds the round a moment belongs to', () => {
    expect(roundAt(rounds, 1999)?.number).toBe(2);
    expect(roundAt(rounds, -1)).toBeNull();
  });

  it('records duels from one player', () => {
    const duels = [duel('a', 'b', 'a'), duel('b', 'a', 'b'), duel('a', 'c', null), duel('b', 'c', 'b')];
    expect(duelRecord(duels, 'a')).toEqual({ won: 1, lost: 1, noKill: 1 });
  });

  it('counts kills and deaths against each opponent', () => {
    expect(matchups([kill(1, 'a', 'b'), kill(2, 'a', 'b'), kill(3, 'c', 'a')], 'a'))
      .toEqual([{ opponentId: 'b', kills: 2, deaths: 0 }, { opponentId: 'c', kills: 0, deaths: 1 }]);
  });

  it('finds the gun behind a kill by players and nearest time', () => {
    const detail = (t_ms: number, weapon: string) => ({ t_ms, attacker_id: 'a', victim_id: 'b', weapon }) as InsightKill;
    const kills = [detail(992, 'Vandal'), detail(1500, 'Ghost')];
    expect(killDetail(kills, kill(1000, 'a', 'b'))?.weapon).toBe('Vandal');
    expect(killDetail(kills, kill(1000, 'b', 'a'))).toBeUndefined();
    expect(killDetail(kills, kill(9000, 'a', 'b'))).toBeUndefined();
  });
});
