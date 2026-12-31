import { describe, expect, it } from 'vitest';
import type { Insight, Measure } from './types';
import { MEASURES, describeMeasure, measures, tips } from './measures';

const insight = (kind: string, tone: Insight['tone'], player_id = 'p-1'): Insight =>
  ({ id: `${player_id}:${kind}`, kind, player_id, tone, severity: 1, title: kind, detail: '', value: 1, lobby: null, unit: 'rate', count: null, of: null, refs: [] });
const measure = (over: Partial<Measure> = {}): Measure =>
  ({ player_id: 'p-1', section: 'team', kind: 'far_on_attack', value: 0.553, lobby: 0.32, unit: 'rate', count: 42, of: 76, verdict: 'worse', refs: [], ...over });

describe('coach', () => {
  it('shows at most three fixes, and only this player’s', () => {
    const kinds = ['far_on_attack', 'no_ability', 'leads_lost', 'first_deaths'];
    const found = tips({ insights: [...kinds.map(kind => insight(kind, 'fix')), insight('overshoot', 'fix', 'p-2'), insight('clutch', 'strength')], measures: [measure({ kind: 'sniper_deaths' })] }, 'p-1');
    expect(found.fixes.map(f => f.kind)).toEqual(kinds.slice(0, 3));
    expect(found.strengths.map(s => s.kind)).toEqual(['clutch']);
    expect(tips({ insights: [] }, 'p-1').fixes).toEqual([]);
  });

  it('drops fixes an older result judged unfairly', () => {
    const insights = ['nemesis', 'far_on_attack', 'no_ability'].map(kind => insight(kind, 'fix'));
    expect(tips({ insights, measures: [measure()] }, 'p-1').fixes.map(f => f.kind)).toEqual(['no_ability']);
  });

  it('tells a result from before the measures apart from one with none for this player', () => {
    expect(measures({}, 'p-1')).toBeNull();
    expect(measures({ measures: [measure({ player_id: 'p-2' })] }, 'p-1')).toEqual({ duels: [], team: [], abilities: [] });
  });

  it('sorts measures into sections and leaves out unknown ones', () => {
    const rows = measures({ measures: [measure(), measure({ section: 'duels', kind: 'reaction' }), measure({ kind: 'later' })] }, 'p-1')!;
    expect([rows.duels, rows.team, rows.abilities].map(list => list.map(m => m.kind))).toEqual([['reaction'], ['far_on_attack'], []]);
  });

  it('says a measure in the player’s number, the others’ and the cases', () => {
    expect(describeMeasure(measure())).toEqual({ value: '55%', others: 'lobby 32%', cases: '42 of 76', verdict: 'Worse', tone: 'bad' });
    expect(describeMeasure(measure({ kind: 'leads_lost', verdict: 'even' }))).toMatchObject({ others: 'teammates 32%', tone: null });
    expect(describeMeasure(measure({ section: 'duels', kind: 'reaction', unit: 'ms', value: 312.4, lobby: null, count: null, of: 21, verdict: 'better' })))
      .toEqual({ value: '312 ms', others: null, cases: '21 duels', verdict: 'Better', tone: 'good' });
  });

  it('gives no number for a measure with too few cases', () => {
    expect(describeMeasure(measure({ count: 1, of: 2, verdict: 'thin' }))).toEqual({ value: null, others: null, cases: '1 of 2', verdict: 'Too few to tell', tone: null });
  });

  it('explains every measure', () => {
    for (const { label, tip } of Object.values(MEASURES)) expect(label && tip).toBeTruthy();
  });
});
