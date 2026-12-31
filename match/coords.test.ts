import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { toThree, viewDirection } from './coords';

describe('coordinates', () => {
  it('maps Unreal axes to Three axes', () => expect(toThree({ x: 1, y: 2, z: 3 })).toEqual({ x: 1, y: 3, z: 2 }));
  it('maps yaw and pitch to the view direction', () => {
    const x = viewDirection(0, 0), y = viewDirection(90, 0), up = viewDirection(0, 90);
    expect(x.x).toBeCloseTo(1); expect(y.z).toBeCloseTo(1); expect(up.y).toBeCloseTo(1);
  });
  it('does not mirror: yaw +90 (a right turn in Valorant) is on the camera\'s right', () => {
    const camera = new THREE.PerspectiveCamera();
    const f = viewDirection(0, 0), r = viewDirection(90, 0);
    camera.lookAt(new THREE.Vector3(f.x, f.y, f.z));
    camera.updateMatrixWorld();
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    expect(right.dot(new THREE.Vector3(r.x, r.y, r.z))).toBeCloseTo(1);
  });
});
