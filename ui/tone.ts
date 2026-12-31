import type { Tone } from '../match/types';
import { h } from './dom';

const LABEL: Record<Tone, string> = { good: 'Strong', bad: 'Weak' };

/** An arrow up or down in the good or bad colour. The shape carries it for anyone who can't tell the colours apart. */
export function toneMark(tone: Tone, label = LABEL[tone]): HTMLElement {
  return h('span', { class: `tone tone-${tone}`, role: 'img', 'aria-label': label }, tone === 'good' ? '▲' : '▼');
}

/** "3rd". */
export function ordinal(rank: number): string {
  const suffix = Math.floor((rank % 100) / 10) === 1 ? 'th' : ['th', 'st', 'nd', 'rd'][rank % 10] ?? 'th';
  return `${rank}${suffix}`;
}
