/** Everything that happened in a round, in order. Built from the report, or from the overview's kills when there is none. */
import type { InsightKill, Insights, Match, Overview, OverviewEvent, Place, Player, Report, ReportEvent, ReportRound, Side } from './types';
import { eventPosition, samplePlayer } from './tracks';
import { killDetail, roundKills, teams } from './match-facts';

export interface TimelineEvent {
  t_ms: number;
  kind: ReportEvent['kind'];
  /** The killer, planter or defuser. */
  player_id: string | null;
  victim_id: string | null;
  assist_ids: string[];
  weapon: string | null;
  headshot: boolean;
  first: boolean;
  /** Index of the kill this one avenged. */
  trades: number | null;
  /** This player's kills so far this round, this one included. 0 for anything but a kill. */
  streak: number;
  alive: Record<string, number>;
  duel_id: string | null;
  /** Where the victim fell, or where the spike went down. */
  at: Place | null;
  /** Where the killer stood. */
  from: Place | null;
  /** Where the spike went down. Only on a plant. */
  site: string | null;
  /** 1 for the round's first death, and so on. Null when nobody died. */
  order: number | null;
}

export interface RoundTimeline {
  round: number;
  start_ms: number;
  /** When the barriers dropped, if known. */
  live_ms: number | null;
  end_ms: number;
  /** When the next round starts. */
  until_ms: number;
  winner: string | null;
  end_reason: string | null;
  sides: Record<string, Side>;
  /** Players each team started the round with. */
  squad: Record<string, number>;
  /** Players who had left the match, or not joined yet. */
  absent: ReadonlySet<string>;
  buys: ReportRound['buys'];
  highlights: string[];
  clutches: ReportRound['clutches'];
  events: TimelineEvent[];
}

type Source = Pick<Match, 'rounds' | 'players'>;

/** The same kill is a few ms apart in the report and the overview. */
const MATCH_MS = 1000;

const isDeath = (kind: TimelineEvent['kind']) => kind === 'kill' || kind === 'death';

export function roundTimelines(match: Source, overview: Overview | null, insights: Insights | null, report: Report | null): RoundTimeline[] {
  return match.rounds.map((round, index) => {
    const detail = report?.rounds.find(r => r.round === round.number) ?? null;
    const until = match.rounds[index + 1]?.start_ms ?? Math.max(round.end_ms, overview?.end_ms ?? 0);
    const absent = absentPlayers(match.players, round.number, report);
    const squad = squadSizes(match.players.filter(p => !absent.has(p.player_id)), teams(match.players));
    const base = detail ? detail.events.map(fromReport) : fromOverview(match, round.number, overview, insights, until, squad);
    return {
      round: round.number,
      start_ms: round.start_ms,
      live_ms: detail?.live_ms ?? null,
      end_ms: round.end_ms,
      until_ms: until,
      winner: round.winner_team_name ?? detail?.winner ?? null,
      end_reason: round.end_reason ?? detail?.end_reason ?? null,
      sides: round.sides ?? {},
      squad,
      absent,
      buys: detail?.buys ?? [],
      highlights: detail?.highlights ?? [],
      clutches: detail?.clutches ?? [],
      events: place(base, round.number, overview, insights),
    };
  });
}

type Unplaced = Omit<TimelineEvent, 'at' | 'from' | 'order' | 'streak' | 'site'>;

function fromReport(event: ReportEvent): Unplaced {
  const { clock_ms: _clock, trades_event, headshot, ...rest } = event;
  return { ...rest, headshot: headshot === true, trades: trades_event };
}

function fromOverview(match: Source, round: number, overview: Overview | null, insights: Insights | null, until: number, squad: Record<string, number>): Unplaced[] {
  const blank = { victim_id: null, assist_ids: [], weapon: null, headshot: false, first: false, trades: null, alive: {}, duel_id: null };
  const events: Unplaced[] = roundKills(match.rounds, round, overview?.events ?? []).map(kill => {
    const own = kill.attacker_id === kill.victim_id;
    const detail = killDetail(insights?.kills ?? [], kill);
    return {
      ...blank, t_ms: kill.t_ms, kind: own ? 'death' : 'kill', player_id: own ? null : kill.attacker_id, victim_id: kill.victim_id,
      weapon: detail?.weapon ?? null, headshot: detail?.headshot === true, duel_id: kill.duel_id,
    };
  });
  for (const spike of insights?.spikes ?? []) {
    if (spike.round !== round || spike.planted_ms > until) continue;
    events.push({ ...blank, t_ms: spike.planted_ms, kind: 'plant', player_id: spike.planter_id });
    if (spike.defused_ms !== null) events.push({ ...blank, t_ms: spike.defused_ms, kind: 'defuse', player_id: null });
    if (spike.exploded_ms !== null) events.push({ ...blank, t_ms: spike.exploded_ms, kind: 'explode', player_id: null });
  }
  events.sort((a, b) => a.t_ms - b.t_ms);

  const teamOf = new Map(match.players.map(p => [p.player_id, p.team]));
  const alive = { ...squad };
  let killed = false;
  return events.map(event => {
    const team = event.victim_id ? teamOf.get(event.victim_id) : undefined;
    if (team !== undefined && alive[team]) alive[team]--;
    const first = event.kind === 'kill' && !killed;
    killed ||= event.kind === 'kill';
    return { ...event, first, alive: { ...alive } };
  });
}

/** Adds what neither source lists per event: positions, the order of deaths and each killer's running count. */
function place(events: Unplaced[], round: number, overview: Overview | null, insights: Insights | null): TimelineEvent[] {
  const streaks = new Map<string, number>();
  const spike = insights?.spikes.find(s => s.round === round) ?? null;
  let deaths = 0;
  return events.map(event => {
    let streak = 0;
    if (event.kind === 'kill' && event.player_id) {
      streak = (streaks.get(event.player_id) ?? 0) + 1;
      streaks.set(event.player_id, streak);
    }
    const fell = isDeath(event.kind);
    const spot = fell ? fightSpot(event, overview, insights?.kills ?? []) : { at: spike?.at ?? null, from: null };
    return { ...event, ...spot, streak, site: event.kind === 'plant' ? spike?.site ?? null : null, order: fell ? ++deaths : null };
  });
}

function fightSpot(event: Unplaced, overview: Overview | null, kills: readonly InsightKill[]): { at: Place | null; from: Place | null } {
  if (!event.victim_id) return { at: null, from: null };
  const attackerId = event.player_id ?? event.victim_id;
  const near = (kill: OverviewEvent) => kill.kind === 'kill' && kill.attacker_id === attackerId && kill.victim_id === event.victim_id && Math.abs(kill.t_ms - event.t_ms) <= MATCH_MS;
  const kill: OverviewEvent = overview?.events.find(near)
    ?? { t_ms: event.t_ms, kind: 'kill', attacker_id: attackerId, victim_id: event.victim_id, duel_id: event.duel_id };
  const detail = killDetail(kills, kill);
  const attacker = event.player_id && overview ? samplePlayer(overview.tracks[event.player_id], overview, event.t_ms) : null;
  return {
    at: detail?.victim_at ?? (overview ? eventPosition(kill, overview) : null),
    from: event.kind === 'kill' ? detail?.attacker_at ?? (attacker && { x: attacker.x, y: attacker.y }) : null,
  };
}

/** The report has a row for every round a player took part in. Without a report everyone counts as there. */
function absentPlayers(players: readonly Player[], round: number, report: Report | null): Set<string> {
  const rows = new Map((report?.players ?? []).map(p => [p.player_id, p.by_round]));
  return new Set(players.map(p => p.player_id).filter(id => {
    const played = rows.get(id);
    return played?.length && !played.some(row => row.round === round);
  }));
}

function squadSizes(players: readonly Player[], names: readonly string[]): Record<string, number> {
  return Object.fromEntries(names.map(team => [team, players.filter(p => p.team === team).length]));
}

export interface AliveStep { t_ms: number; alive: Record<string, number> }

/** The alive count each time it changes, starting from everyone who began the round. */
export function aliveSteps(timeline: RoundTimeline): AliveStep[] {
  const steps: AliveStep[] = [{ t_ms: timeline.live_ms ?? timeline.start_ms, alive: timeline.squad }];
  for (const event of timeline.events) {
    const last = steps[steps.length - 1].alive;
    if (Object.keys(event.alive).some(team => event.alive[team] !== last[team])) steps.push({ t_ms: event.t_ms, alive: event.alive });
  }
  return steps;
}

/** Who is down at a moment of the round, with the event that killed them. */
export function deadAt(timeline: RoundTimeline, t: number): Map<string, TimelineEvent> {
  const dead = new Map<string, TimelineEvent>();
  for (const event of timeline.events) {
    if (event.t_ms > t) break;
    if (isDeath(event.kind) && event.victim_id) dead.set(event.victim_id, event);
    else if (event.kind === 'revive') dead.delete(event.victim_id ?? event.player_id ?? '');
  }
  return dead;
}

export function timelineAt(timelines: readonly RoundTimeline[], t: number): RoundTimeline | null {
  return timelines.filter(line => line.start_ms <= t).at(-1) ?? timelines[0] ?? null;
}

/** Where to open a round: shortly before the barriers drop, but never in the round before. */
export function openingTime(timeline: Pick<RoundTimeline, 'live_ms' | 'start_ms'>, lead_ms: number): number {
  return timeline.live_ms === null ? timeline.start_ms : Math.max(timeline.start_ms, timeline.live_ms - lead_ms);
}

/** Time in the round, from the barriers dropping when that is known. */
export function roundClock(timeline: Pick<RoundTimeline, 'live_ms' | 'start_ms'>, t: number): number {
  return Math.max(0, t - (timeline.live_ms ?? timeline.start_ms));
}
