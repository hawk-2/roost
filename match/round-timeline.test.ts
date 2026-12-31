import { describe, expect, it } from 'vitest';
import type { Insights, Match, Overview, Report, ReportEvent } from './types';
import { aliveSteps, deadAt, roundClock, roundTimelines, timelineAt, openingTime } from './round-timeline';

const player = (player_id: string, team: string) => ({ player_id, team, agent: null, character_guids: [] });
const round = (number: number, start_ms: number, end_ms: number) => ({ number, start_ms, end_ms, winner_team: 'attack' as const, winner_team_name: 'Red', end_reason: 'elimination' });
const match = { players: [player('a', 'Red'), player('b', 'Red'), player('x', 'Blue'), player('y', 'Blue')], rounds: [round(1, 0, 900), round(2, 1000, 1900)] } satisfies Pick<Match, 'players' | 'rounds'>;
const kill = (t_ms: number, attacker_id: string, victim_id: string) => ({ t_ms, kind: 'kill' as const, attacker_id, victim_id, duel_id: `d${t_ms}`, at: { x: t_ms, y: 1, z: 0 } });
const overview: Overview = {
  schema: 'vra.overview', version: 1, sample_ms: 100, start_ms: 0, end_ms: 2000, bounds: { min_x: 0, max_x: 1, min_y: 0, max_y: 1 },
  players: match.players, tracks: { a: { x: Array(20).fill(7), y: Array(20).fill(8), yaw: Array(20).fill(0) } },
  events: [kill(300, 'a', 'x'), kill(500, 'y', 'y'), kill(1200, 'x', 'a')],
};
const spikes: Insights['spikes'] = [{ round: 1, planted_ms: 400, planter_id: 'b', site: 'A', at: { x: 5, y: 6 }, defused_ms: null, exploded_ms: 700 }];
const insights: Insights = { schema: 'vra.insights', version: 1, kills: [], weapons: [], shots: [], casts: [], economy: [], spikes };
const event = (t_ms: number, over: Partial<ReportEvent>): ReportEvent => ({
  t_ms, clock_ms: null, kind: 'kill', player_id: 'a', victim_id: 'x', assist_ids: [], weapon: 'Vandal', headshot: null, first: false,
  trades_event: null, alive: { Red: 2, Blue: 1 }, duel_id: null, ...over,
});

describe('without a report', () => {
  const [one, two] = roundTimelines(match, overview, insights, null);

  it('orders kills, self-kills and the spike, and counts who is left', () => {
    expect(one.events.map(e => e.kind)).toEqual(['kill', 'plant', 'death', 'explode']);
    expect(one.events.map(e => e.alive)).toEqual([{ Red: 2, Blue: 1 }, { Red: 2, Blue: 1 }, { Red: 2, Blue: 0 }, { Red: 2, Blue: 0 }]);
    expect(one.events.map(e => e.order)).toEqual([1, null, 2, null]);
    expect(one.events[0]).toMatchObject({ first: true, streak: 1, at: { x: 300, y: 1 }, from: { x: 7, y: 8 } });
    expect(one.events[1].at).toEqual({ x: 5, y: 6 });
    expect(one.events[2].player_id).toBeNull();
  });

  it('starts each round with full teams', () => {
    expect(two.events[0].alive).toEqual({ Red: 1, Blue: 2 });
    expect(aliveSteps(two).map(s => s.alive)).toEqual([{ Red: 2, Blue: 2 }, { Red: 1, Blue: 2 }]);
  });

  it('still lists the rounds when there is no overview', () => {
    expect(roundTimelines(match, null, null, null).map(r => r.events)).toEqual([[], []]);
  });
});

describe('with a report', () => {
  const report = { players: [], rounds: [{ round: 1, live_ms: 200, end_ms: 900, winner: 'Red', end_reason: 'elimination', buys: [], clutches: [], multikills: [], highlights: ['ace'], events: [
    event(300, { first: true }), event(400, { kind: 'revive', player_id: 'y', victim_id: 'x', alive: { Red: 2, Blue: 2 } }), event(500, { headshot: true }),
  ] }] } as unknown as Report;
  const [one, two] = roundTimelines(match, overview, null, report);

  it('uses its events and highlights', () => {
    expect(one.highlights).toEqual(['ace']);
    expect(one.events.map(e => e.streak)).toEqual([1, 0, 2]);
    expect(one.events.map(e => e.headshot)).toEqual([false, false, true]);
    expect(aliveSteps(one).map(s => s.alive.Blue)).toEqual([2, 1, 2, 1]);
  });

  it('falls back to the overview for a round the report leaves out', () => {
    expect(two.events).toHaveLength(1);
  });

  it('brings revived players back', () => {
    expect([...deadAt(one, 299).keys()]).toEqual([]);
    expect([...deadAt(one, 300).keys()]).toEqual(['x']);
    expect([...deadAt(one, 450).keys()]).toEqual([]);
    expect(deadAt(one, 900).get('x')?.t_ms).toBe(500);
  });
});

it('leaves out a player who had left the match', () => {
  const rows = (...rounds: number[]) => rounds.map(n => ({ round: n }));
  const report = { rounds: [], players: [{ player_id: 'x', by_round: rows(1, 2) }, { player_id: 'y', by_round: rows(1) }] } as unknown as Report;
  const [one, two] = roundTimelines(match, overview, null, report);
  expect(one.squad).toEqual({ Red: 2, Blue: 2 });
  expect(two.squad).toEqual({ Red: 2, Blue: 1 });
  expect([...two.absent]).toEqual(['y']);
  expect(two.events[0].alive).toEqual({ Red: 1, Blue: 1 });
});

it('opens a round before the barriers drop, but never in the round before', () => {
  expect(openingTime({ start_ms: 1000, live_ms: 9000 }, 3000)).toBe(6000);
  expect(openingTime({ start_ms: 1000, live_ms: 1000 }, 3000)).toBe(1000);
  expect(openingTime({ start_ms: 1000, live_ms: null }, 3000)).toBe(1000);
});

it('finds the round at a time and its clock', () => {
  const lines = roundTimelines(match, overview, null, null);
  expect(timelineAt(lines, 950)?.round).toBe(1);
  expect(timelineAt(lines, 1000)?.round).toBe(2);
  expect(roundClock({ start_ms: 0, live_ms: 200 }, 900)).toBe(700);
  expect(roundClock({ start_ms: 100, live_ms: null }, 900)).toBe(800);
  expect(roundClock({ start_ms: 0, live_ms: 200 }, 100)).toBe(0);
});
