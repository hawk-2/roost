import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { toThree } from './coords';
import { geometryUrl, loadGeometry } from './geometry';

/** A binary glTF holding one triangle, with its corners given in metres. */
function triangle(corners: number[]): ArrayBuffer {
  const data = new Float32Array(corners);
  const json = {
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 3, 2] }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: data.byteLength }],
    buffers: [{ byteLength: data.byteLength }],
  };
  const text = new TextEncoder().encode(JSON.stringify(json));
  const padded = Math.ceil(text.length / 4) * 4;
  const out = new ArrayBuffer(12 + 8 + padded + 8 + data.byteLength);
  const view = new DataView(out);
  [0x46546c67, 2, out.byteLength, padded, 0x4e4f534a].forEach((word, i) => view.setUint32(i * 4, word, true));
  new Uint8Array(out, 20, padded).fill(32).set(text);
  view.setUint32(20 + padded, data.byteLength, true);
  view.setUint32(24 + padded, 0x004e4942, true);
  new Uint8Array(out, 28 + padded).set(new Uint8Array(data.buffer));
  return out;
}

describe('map geometry', () => {
  it('uses the clip path, else the map name', () => {
    expect(geometryUrl({ id: '/Game/Maps/Triad/Triad', geometry: null, name: 'Haven' })).toBe('/api/geometry/haven.glb');
    expect(geometryUrl({ id: '/Game/Maps/Triad/Triad', geometry: null, name: 'Haven' }, true)).toBe('/geometry/haven.glb');
    expect(geometryUrl({ id: '/Game/Maps/Triad/Triad', geometry: '/x/haven.glb', name: 'Haven' }, true)).toBe('/geometry/haven.glb');
    expect(geometryUrl({ id: 'x', geometry: '/elsewhere.glb', name: 'Haven' })).toBe('/elsewhere.glb');
    expect(geometryUrl({ id: 'unknown', geometry: null })).toBeNull();
  });

  it('puts the mesh in the same coordinates as player positions', async () => {
    // Game (100, 200, 300) cm is glTF (1, 3, 2) m.
    const body = triangle([0, 0, 0, 1, 3, 2, 1, 0, 0]);
    const map = await loadGeometry('/one.glb', async () => new Response(body));
    const box = new THREE.Box3().setFromObject(map!);
    const expected = toThree({ x: 100, y: 200, z: 300 });
    expect(box.max.x).toBeCloseTo(expected.x);
    expect(box.max.y).toBeCloseTo(expected.y);
    expect(box.max.z).toBeCloseTo(expected.z);
  });

  it('is null when there is no file', async () => {
    expect(await loadGeometry('/none.glb', async () => new Response('', { status: 404 }))).toBeNull();
  });
});
