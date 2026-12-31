/** Pure questions about an analysed match. New statistics go here (or next to it), with tests. */
import type { InsightKill, Match, Overview, OverviewEvent, Player } from './types';

export type Round = Match['rounds'][number];
export type Duel = Match['duels'][number];

export interface TeamScore { team: string; wins: number }

/** Rounds won by each team, in team-name order. */
export function score(match: Pick<Match, 'rounds' | 'players'>): TeamScore[] {
  return teams(match.players).map(team => ({ team, wins: match.rounds.filter(r => r.winner_team_name === team).length }));
}

export function teams(players: readonly Player[]): string[] {
  return [...new Set(players.map(p => p.team).filter(team => team && team !== 'unknown'))].sort();
}

/** The teams, then "Unknown" when some players have no known team, so nobody is left out. */
export function squads(players: readonly Player[]): { name: string; players: Player[] }[] {
  const known = teams(players);
  const rest = players.filter(p => !known.includes(p.team));
  return [...known.map(name => ({ name, players: players.filter(p => p.team === name) })), ...(rest.length ? [{ name: 'Unknown', players: rest }] : [])];
}

/** Kills in one round. A round lasts until the next one starts, so late kills still count for it. */
export function roundKills(rounds: readonly Round[], number: number, events: readonly OverviewEvent[]): OverviewEvent[] {
  const index = rounds.findIndex(r => r.number === number);
  if (index < 0) return [];
  const from = rounds[index].start_ms;
  const until = rounds[index + 1]?.start_ms ?? Number.POSITIVE_INFINITY;
  return events.filter(e => e.kind === 'kill' && e.t_ms >= from && e.t_ms < until).sort((a, b) => a.t_ms - b.t_ms);
}

/** The round a moment belongs to, or null before the first one. */
export function roundAt(rounds: readonly Round[], t_ms: number): Round | null {
  let found: Round | null = null;
  for (const r of rounds) if (r.start_ms <= t_ms) found = r;
  return found;
}

export function duelsInvolving(duels: readonly Duel[], playerId: string): Duel[] {
  return duels.filter(d => d.subject_id === playerId || d.opponent_id === playerId);
}

export interface DuelRecord { won: number; lost: number; noKill: number }

export function duelRecord(duels: readonly Duel[], playerId: string): DuelRecord {
  const mine = duelsInvolving(duels, playerId);
  return {
    won: mine.filter(d => d.winner_id === playerId).length,
    lost: mine.filter(d => d.winner_id !== null && d.winner_id !== playerId).length,
    noKill: mine.filter(d => d.winner_id === null).length,
  };
}

export interface Matchup { opponentId: string; kills: number; deaths: number }

/** Who this player killed and who killed them, most involved first. */
export function matchups(events: Overview['events'], playerId: string): Matchup[] {
  const rows = new Map<string, Matchup>();
  const row = (opponentId: string) => {
    let found = rows.get(opponentId);
    if (!found) rows.set(opponentId, (found = { opponentId, kills: 0, deaths: 0 }));
    return found;
  };
  for (const e of events) {
    if (e.kind !== 'kill' || e.attacker_id === e.victim_id) continue;
    if (e.attacker_id === playerId) row(e.victim_id).kills++;
    else if (e.victim_id === playerId) row(e.attacker_id).deaths++;
  }
  return [...rows.values()].sort((a, b) => b.kills + b.deaths - (a.kills + a.deaths) || a.opponentId.localeCompare(b.opponentId));
}

/** The server sends the kill message a few ms before the hit the overview uses, so the times never match exactly. */
const KILL_MATCH_MS = 1000;

/** The gun and headshot behind a kill in the overview, if the analysis has them. */
export function killDetail(kills: readonly InsightKill[], event: OverviewEvent): InsightKill | undefined {
  let best: InsightKill | undefined;
  for (const kill of kills) {
    if (kill.attacker_id !== event.attacker_id || kill.victim_id !== event.victim_id) continue;
    const gap = Math.abs(kill.t_ms - event.t_ms);
    if (gap <= KILL_MATCH_MS && (!best || gap < Math.abs(best.t_ms - event.t_ms))) best = kill;
  }
  return best;
}
