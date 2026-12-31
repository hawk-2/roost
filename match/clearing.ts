/** How to walk in and clear each corner. The spots and the order are in analysis/libs/perch/data/clearing.json: see docs/clearing.md. */
import type { Finding, FindingMark, Place } from './types';

export interface ClearingSpot {
  name: string; site: string;
  /** On the floor. The height is null on a map without a mesh. */
  at: [number, number, number | null];
  /** Guides call it common, rather than one to know about. */
  common: boolean;
}
export interface ClearingStep {
  /** Index into the map's spots. */
  spot: number;
  /** Only seen once past the end of the walk. The rest is left out then. */
  inside?: boolean;
  /** Where the walk first sees it, degrees to the right of the way you walk, metres away and degrees up. */
  from?: [number, number]; turn?: number; far_m?: number; up?: number;
}
export interface ClearingWay { site: string; name: string; path: [number, number][]; steps: ClearingStep[] }
export interface ClearingGuide { name: string; spots: ClearingSpot[]; ways: ClearingWay[] }

/** As in clearing.rs: a corner this far off the way you walk has to be peeked. */
export const PEEK_DEG = 45;
/** Closer to level than this needs no word about height. */
const LEVEL_DEG = 8;
/** An enemy this close to a spot, in units, was on this way in. */
const NEAR = 800;

export type How = 'ahead' | 'left' | 'right' | 'inside';

export function how(step: ClearingStep): How {
  if (step.turn === undefined) return 'inside';
  return Math.abs(step.turn) < PEEK_DEG ? 'ahead' : step.turn < 0 ? 'left' : 'right';
}

export const height = (step: ClearingStep): 'up' | 'down' | null =>
  step.up === undefined || Math.abs(step.up) < LEVEL_DEG ? null : step.up > 0 ? 'up' : 'down';

/** A spot's name on a way in, with its site when that's another one. */
export function spotName(spot: ClearingSpot, way: ClearingWay): string {
  // Mid isn't a site: its places have names of their own.
  return spot.site === way.site || spot.site === 'Mid' || spot.name.startsWith(`${spot.site} `) ? spot.name : `${spot.site} ${spot.name}`;
}

export interface WalkIn { finding: Finding; at: Place }

/** Deaths to someone near one of a way's spots, where the player had walked into them. They may have come from elsewhere. */
export function walkIns(guide: ClearingGuide, way: ClearingWay, findings: readonly Finding[], playerId: string | null): WalkIn[] {
  return findings.flatMap(finding => {
    if (finding.kind !== 'clear_order' || (playerId && finding.player_id !== playerId)) return [];
    const aim = finding.marks.find((mark): mark is Extract<FindingMark, { type: 'aim' }> => mark.type === 'aim');
    const near = aim && way.steps.some(({ spot }) => {
      const [x, y] = guide.spots[spot].at;
      return Math.hypot(x - aim.at.x, y - aim.at.y) <= NEAR;
    });
    return near ? [{ finding, at: aim.at }] : [];
  });
}

/** The way in where most of these deaths were, so the page opens on what matters. */
export function worstWay(guide: ClearingGuide, findings: readonly Finding[], playerId: string | null): number {
  const counts = guide.ways.map(way => walkIns(guide, way, findings, playerId).length);
  return Math.max(0, counts.indexOf(Math.max(...counts)));
}
