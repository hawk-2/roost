/** One duel, from either player's side. */
import { sampleTrack } from './track';
import type { DuelClip } from './types';

/** The analysis puts the centre of the head this far above the eyes, in cm (docs/aim-data.md). */
export const HEAD_ABOVE_EYE = 5;

export function otherPlayer(clip: Pick<DuelClip, 'subject_id' | 'opponent_id'>, playerId: string): string {
  return playerId === clip.subject_id ? clip.opponent_id : clip.subject_id;
}

/** The same duel seen by `playerId`. */
export function seenBy(clip: DuelClip, playerId: string): DuelClip {
  if (playerId !== clip.opponent_id) return clip;
  return { ...clip, subject_id: clip.opponent_id, opponent_id: clip.subject_id };
}

/** Metres between the two players at a moment. */
export function distanceAt(clip: DuelClip, time: number): number | null {
  const [a, b] = [clip.subject_id, clip.opponent_id].map(id => clip.tracks[id] && sampleTrack(clip.tracks[id], time));
  if (!a || !b) return null;
  return Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y, a.position.z - b.position.z) / 100;
}

export function killTime(clip: Pick<DuelClip, 'hits'>): number | null {
  return clip.hits.find(hit => hit.killed)?.t_ms ?? null;
}

/**
 * When to open a duel for one player: as their way into it starts. Matches analyzed before that was
 * worked out open as the opponent comes into view, else a second before the first hit.
 */
export function openingTime(duel: Pick<DuelClip, 'start_ms' | 'key_ms' | 'first_sight_ms' | 'approach_ms'>, playerId: string): number {
  return Math.max(duel.start_ms, duel.approach_ms?.[playerId] ?? duel.first_sight_ms ?? duel.key_ms - 1000);
}

/** The head's radius, in metres, as the measure defines it. */
export const HEAD_RADIUS_M = 0.10;

/** The angle the head's radius covers at this distance, in degrees. Null when there's no distance. */
export function headRadiusAngleDeg(distanceM: number): number | null {
  if (!Number.isFinite(distanceM) || distanceM <= 0) return null;
  return (Math.atan(HEAD_RADIUS_M / distanceM) * 180) / Math.PI;
}
