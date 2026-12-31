import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { assetKey } from './catalog';
import { STATIC_SITE } from './site';
import type { MapInfo } from './types';

/** glTF is in metres; the scene is in game centimetres. */
const CM_PER_METRE = 100;

/**
 * Where a map's gray boxes are: what the clip names, else the server's copy by map name. On the
 * static site they're always the ones scripts/build_site.py published.
 */
export function geometryUrl(map: MapInfo, staticSite = STATIC_SITE): string | null {
  if (map.geometry && !staticSite) return map.geometry;
  const name = map.name ? assetKey(map.name) : '';
  return name ? `${staticSite ? '' : '/api'}/geometry/${name}.glb` : null;
}

/** The game's own look for a map, with textures, when someone has put it next to the gray boxes. */
export function detailUrl(map: MapInfo, staticSite = STATIC_SITE): string {
  return `${staticSite ? '' : '/api'}/geometry/${map.name ? assetKey(map.name) : 'unknown'}-detail.glb`;
}

const loaded = new Map<string, Promise<THREE.Object3D | null>>();

async function load(url: string, fetcher: typeof fetch): Promise<THREE.Object3D | null> {
  const response = await fetcher(url);
  if (!response.ok) return null;
  const { scene } = await new GLTFLoader().parseAsync(await response.arrayBuffer(), '');
  scene.scale.setScalar(CM_PER_METRE);
  return scene;
}

/**
 * A map's mesh in scene coordinates, or null when there is none. Loaded once and shared: add a
 * clone to a scene, not the object itself.
 */
export function loadGeometry(url: string, fetcher: typeof fetch = fetch): Promise<THREE.Object3D | null> {
  let pending = loaded.get(url);
  if (!pending) {
    pending = load(url, fetcher).catch(() => {
      loaded.delete(url); // try again next time
      return null;
    });
    loaded.set(url, pending);
  }
  return pending;
}
