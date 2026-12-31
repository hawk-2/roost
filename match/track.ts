import type { Track, Vec3 } from './types';
/** Standing eye height above a player's position, for clips without `eye_height`. */
const STANDING_EYE = 76;
export interface Sample { position: Vec3; yaw: number; pitch: number; eyeHeight: number }
export function sampleTrack(track: Track, time: number): Sample | null {
  const t = track.t_ms;
  if (!t.length) return null;
  let lo = 0, hi = t.length - 1;
  while (lo + 1 < hi) { const mid = (lo + hi) >>> 1; if (t[mid] <= time) lo = mid; else hi = mid; }
  if (time <= t[0]) hi = lo = 0;
  else if (time >= t[t.length - 1]) lo = hi = t.length - 1;
  const f = lo === hi || t[hi] === t[lo] ? 0 : (time - t[lo]) / (t[hi] - t[lo]);
  const lerp = (a: number[]) => a[lo] + (a[hi] - a[lo]) * f;
  const delta = ((track.yaw[hi] - track.yaw[lo] + 540) % 360) - 180;
  return { position: { x: lerp(track.x), y: lerp(track.y), z: lerp(track.z) }, yaw: (track.yaw[lo] + delta * f + 360) % 360, pitch: lerp(track.pitch), eyeHeight: track.eye_height ? lerp(track.eye_height) : STANDING_EYE };
}
