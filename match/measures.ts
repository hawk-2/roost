/** What the match report says about one player: what to fix first, and how they did at each thing measured. */
import type { Insight, InsightUnit, Measure, MeasureSection, Report } from './types';

/** More than this is a list to read, not something to work on. */
const MOST_FIXES = 3;

/**
 * Fixes a match saved before `sniper_deaths` was measured can still hold. Back then an opponent counted as
 * something to fix, and so did being away from the team, lurk or not.
 */
const OUTDATED = new Set(['nemesis', 'far_on_attack']);

export function tips(report: Pick<Report, 'insights' | 'measures'>, playerId: string): { fixes: Insight[]; strengths: Insight[] } {
  const old = !report.measures?.some(m => m.kind === 'sniper_deaths');
  const mine = report.insights.filter(insight => insight.player_id === playerId && !(old && OUTDATED.has(insight.kind)));
  return { fixes: mine.filter(i => i.tone === 'fix').slice(0, MOST_FIXES), strengths: mine.filter(i => i.tone === 'strength') };
}

/** The player's rows of each section, or null for a result made before these were measured. */
export function measures(report: Pick<Report, 'measures'>, playerId: string): Record<MeasureSection, Measure[]> | null {
  if (!report.measures) return null;
  const rows = report.measures.filter(m => m.player_id === playerId && Object.hasOwn(MEASURES, m.kind));
  const of = (section: MeasureSection) => rows.filter(m => m.section === section);
  return { duels: of('duels'), team: of('team'), abilities: of('abilities') };
}

/** What each measure is called, what it counts, and what `lobby` holds when it isn't the lobby. */
export const MEASURES: Record<string, { label: string; tip: string; others?: string }> = {
  moving_shots: { label: 'Movement inaccuracy', tip: 'First bullets of a burst fired while you were still moving. Lower is better.' },
  placement: { label: 'Crosshair placement', tip: 'How far your crosshair was from their head when they came into view. Lower is better.' },
  reaction: { label: 'Reaction', tip: 'From seeing them to your first shot. Lower is better.' },
  overshoot: { label: 'Overflicking', tip: 'How far your flicks went past the head. Lower is better.' },
  headshots: { label: 'Headshots', tip: 'Share of your hits that were headshots, without the Operator and shotguns. Higher is better.' },
  shot_second: { label: 'Shot second', tip: 'Duels where you both fired and they shot first. Lower is better.' },
  long_range_deaths: { label: 'Died at long range', tip: 'Deaths to a gun from 25 m or more. Lower is better.' },
  sniper_deaths: { label: 'Died to snipers', tip: 'Deaths to an Operator, Outlaw, Marshal or Tour de Force from 15 m or more. Lower is better.', others: 'teammates' },
  far_on_attack: { label: 'Late to the fight', tip: 'Attacking, alone and over 30 m away as a teammate died in a team fight. Lurks don’t count. Lower is better.' },
  lurk_impact: { label: 'Lurks with impact', tip: 'Lurks that got a kill, 50 damage or pulled an enemy away from your team. Higher is better.' },
  isolated_deaths: { label: 'Died with nobody near', tip: 'Deaths over 15 m from every teammate, too far for a quick trade. Lower is better.' },
  untraded_deaths: { label: 'Died untraded', tip: 'Deaths no teammate traded within 5 s. Lower is better.' },
  missed_trades: { label: 'Missed trades', tip: 'Teammates who died near you without you going for the trade. Lower is better.' },
  leads_lost: { label: 'Died with the man advantage', tip: 'Deaths while your team had more players alive. Lower is better.', others: 'teammates' },
  first_deaths: { label: 'Died first', tip: 'Rounds where you were the first to die. Lower is better.' },
  no_ability: { label: 'Dry fights', tip: 'Kills and deaths with none of your util used in the 6 s before. Lower is better.' },
};

const percent = (value: number) => `${Math.round(value * 100)}%`;
const FORMAT: Partial<Record<InsightUnit, (value: number) => string>> = {
  rate: percent, ms: value => `${Math.round(value)} ms`, heads: value => `${value.toFixed(1)} heads`,
};

export interface MeasureWords { value: string | null; others: string | null; cases: string; verdict: string; tone: 'good' | 'bad' | null }

const VERDICTS: Record<Measure['verdict'], Pick<MeasureWords, 'verdict' | 'tone'>> = {
  worse: { verdict: 'Worse', tone: 'bad' },
  better: { verdict: 'Better', tone: 'good' },
  even: { verdict: 'About the same', tone: null },
  thin: { verdict: 'Too few to tell', tone: null },
};

/** A measure as words. With too few cases there's only the count: a percentage would look like a finding. */
export function describeMeasure(measure: Measure): MeasureWords {
  const { value, lobby, unit, count, of } = measure;
  const thin = measure.verdict === 'thin';
  const format = FORMAT[unit] ?? String;
  return {
    value: thin ? null : format(value),
    others: thin || lobby === null ? null : `${MEASURES[measure.kind]?.others ?? 'lobby'} ${format(lobby)}`,
    cases: count === null ? `${of} ${of === 1 ? 'duel' : 'duels'}` : `${count} of ${of}`,
    ...VERDICTS[measure.verdict],
  };
}
