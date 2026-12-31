/** The play a team ran in a round, in the few words the pages have room for. The report works it out. */
import type { AttackRole, DefenseRole, PhaseOutcome, PlayPhase, PlayPositions, RoundPlay } from './types';

/** The pictures that go with the words: names in ui/glyphs.ts. */
type Picture = 'attack' | 'bomb' | 'check' | 'clock' | 'footprints' | 'ghost' | 'left' | 'players' | 'route' | 'shield' | 'skull' | 'trade' | 'up' | 'volume';

const OUTCOMES: Record<PhaseOutcome, { text: string; guess: string; /** Too close to call. */ unclear?: string; icon: Picture }> = {
  planted: { text: 'planted', guess: 'planted', icon: 'bomb' },
  won: { text: 'won', guess: 'won', icon: 'check' },
  wiped: { text: 'wiped', guess: 'wiped', icon: 'skull' },
  forced_off: { text: 'forced off', guess: 'looks forced off', unclear: 'left', icon: 'shield' },
  fake: { text: 'fake', guess: 'looks like a fake', unclear: 'maybe a fake', icon: 'volume' },
  pulled_out: { text: 'pulled out', guess: 'looks pulled out', unclear: 'left', icon: 'left' },
  time: { text: 'out of time', guess: 'out of time', icon: 'clock' },
};
const ROLES: Record<AttackRole | DefenseRole, { text: string; icon: Picture }> = {
  entry: { text: 'entry', icon: 'attack' }, group: { text: 'with the team', icon: 'players' }, split: { text: 'split', icon: 'route' },
  lurk: { text: 'lurk', icon: 'ghost' }, fake: { text: 'fake', icon: 'volume' }, late: { text: 'late', icon: 'clock' }, out: { text: 'died early', icon: 'skull' },
  anchor: { text: 'anchor', icon: 'shield' }, rotate: { text: 'rotated', icon: 'trade' }, stack: { text: 'stack', icon: 'players' },
  flank: { text: 'flank', icon: 'footprints' }, push: { text: 'push', icon: 'up' },
};

export interface PhaseWords { name: string; outcome: string | null; icon: Picture | null }

/** "B hit" and "forced off". Words this version doesn't know are left out. */
export function phaseWords(phase: PlayPhase): PhaseWords {
  const known = phase.outcome && Object.hasOwn(OUTCOMES, phase.outcome) ? OUTCOMES[phase.outcome] : null;
  return {
    name: phase.kind === 'hit' ? `${phase.site ? `${phase.site} ` : ''}hit` : phase.kind === 'show' ? `Outside ${phase.site ?? 'a site'}` : phase.kind === 'mid' ? 'Mid' : 'Default',
    outcome: known && (phase.certainty === 'clear' ? known.text : phase.certainty === 'likely' ? known.guess : known.unclear ?? known.guess), icon: known?.icon ?? null,
  };
}

export interface RoleWords { role: AttackRole | DefenseRole; text: string; icon: Picture; area: string | null }

/** What a player did in the play, on either side. */
export function roleOf(play: RoundPlay | null | undefined, playerId: string): RoleWords | null {
  const found = play?.roles.find(r => r.player_id === playerId) ?? play?.defense?.roles.find(r => r.player_id === playerId);
  return found && Object.hasOwn(ROLES, found.role) ? { role: found.role, ...ROLES[found.role], area: found.area } : null;
}
/** "lurk, B Main" */
export const roleText = (role: RoleWords) => (role.area ? `${role.text}, ${role.area}` : role.text);

/** What an attacker was doing at a moment. A role ends when the player joins the others. */
export function attackRoleAt(play: RoundPlay | null | undefined, playerId: string, t: number): AttackRole | null {
  const found = play?.roles.find(r => r.player_id === playerId);
  return found && (found.until_ms === null || t <= found.until_ms) ? found.role : null;
}

/** Where everyone was at the last hit, or the last picture there is. */
export function atTheHit(play: RoundPlay): PlayPositions | null {
  return play.positions.filter(p => /hit/i.test(p.label)).at(-1) ?? play.positions.at(-1) ?? null;
}

/** The next hit after a moment. */
export function nextHit(play: RoundPlay | null | undefined, t: number): PlayPhase | null {
  return play?.phases.find(p => p.kind === 'hit' && p.from_ms > t) ?? null;
}

/**
 * The play as context for one moment, such as "Your team: B split, 3-1-1. You: lurk, A Main."
 * A role that was over by then, such as a split after the plant, is left out.
 */
export function playLine(play: RoundPlay | null | undefined, playerId: string, team: string | undefined, t: number): string | null {
  if (!play?.title) return null;
  const spread = atTheHit(play)?.split;
  // One number means they were all together.
  const split = spread?.includes('-') ? spread : null;
  const attacking = team === play.attackers;
  const now = attacking ? attackRoleAt(play, playerId, t) : null;
  const role = attacking && (!now || now === 'out') ? null : roleOf(play, playerId);
  return `${attacking ? 'Your team' : 'Enemy team'}: ${play.title}${!split ? '' : play.title.includes(',') ? ` (${split})` : `, ${split}`}.${role ? ` You: ${roleText(role)}.` : ''}`;
}
