import type { Vec3 } from './types';

// Unreal is left-handed with Z up: X forward, Y right. Three.js is right-handed with Y up.
// Swapping Y and Z converts between them without mirroring: Unreal +Y (the player's right
// at yaw 0) becomes Three +Z, which is the camera's right when it looks down +X.
export function toThree(v: Vec3): Vec3 { return { x: v.x, y: v.z, z: v.y }; }
export function viewDirection(yaw: number, pitch: number): Vec3 {
  const y = yaw * Math.PI / 180, p = pitch * Math.PI / 180;
  return toThree({ x: Math.cos(p) * Math.cos(y), y: Math.cos(p) * Math.sin(y), z: Math.sin(p) });
}
