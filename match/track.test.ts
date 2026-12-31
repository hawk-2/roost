import { describe, expect, it } from 'vitest';
import { sampleTrack } from './track';
import type { Track } from './types';
const track: Track = { t_ms: [100, 200], x: [0, 10], y: [2, 4], z: [10, 20], yaw: [350, 10], pitch: [-10, 10] };
describe('track sampling', () => {
  it('interpolates position and pitch, wrapping yaw by the shortest arc', () => expect(sampleTrack(track, 150)).toEqual({ position: { x: 5, y: 3, z: 15 }, yaw: 0, pitch: 0, eyeHeight: 76 }));
  it('follows the eye as the player crouches', () => expect(sampleTrack({ ...track, eye_height: [76, 58] }, 150)?.eyeHeight).toBe(67));
  it('clamps outside the track', () => { expect(sampleTrack(track, 0)?.yaw).toBe(350); expect(sampleTrack(track, 300)?.position.x).toBe(10); });
  it('handles empty and single-sample tracks', () => { expect(sampleTrack({ ...track, t_ms: [] }, 0)).toBeNull(); expect(sampleTrack({ ...track, t_ms: [100] }, 500)?.yaw).toBe(350); });
});
