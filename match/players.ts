import type { Match, Player } from './types';

/** Colours for the two teams. Blue and Red are the replay's own team names; older output used sides. */
export const TEAM_COLORS: Record<string, string> = {
  Blue: '#4aa3f0', Red: '#f0595c',
  'Team 1': '#4aa3f0', 'Team 2': '#f0595c',
  defense: '#4aa3f0', attack: '#f0595c',
};

export function teamColor(team: string | null | undefined): string | null {
  return team ? TEAM_COLORS[team] ?? null : null;
}

/** "Jett" when the agent is known, else the player id. */
export function playerName(players: readonly Player[], playerId: string): string {
  return players.find(p => p.player_id === playerId)?.agent ?? playerId;
}

/** "Jett (Red)", "Jett", "Red" or the id, for lists and labels. */
export function playerLabel(players: readonly Player[], playerId: string): string {
  const p = players.find(q => q.player_id === playerId);
  if (!p) return playerId;
  const team = p.team && p.team !== 'unknown' ? p.team : null;
  if (p.agent && team) return `${p.agent} (${team})`;
  return p.agent ?? team ?? playerId;
}

/** Side a team played in a round, if the analysis knows it. */
export function sideOf(match: Pick<Match, 'rounds'>, round: number | null, team: string | undefined): 'attack' | 'defense' | null {
  if (round === null || !team) return null;
  const side = match.rounds.find(r => r.number === round)?.sides?.[team];
  return side === 'attack' || side === 'defense' ? side : null;
}
