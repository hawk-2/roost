/**
 * Game art (icons and minimaps) fetched by scripts/fetch-assets.py into public/assets.
 * Everything here is optional: without the files the viewer shows names and a plain grid.
 */
export interface AbilityAsset { slot: string; name: string; icon: string | null }
export interface AgentAsset { name: string; role: string | null; icon: string | null; abilities: AbilityAsset[] }
export interface ItemAsset { name: string; icon: string }
export interface MapAsset { name: string; minimap: string; xMultiplier: number; yMultiplier: number; xScalarToAdd: number; yScalarToAdd: number }
export interface Catalog {
  agents: Record<string, AgentAsset>;
  weapons: Record<string, ItemAsset>;
  gear: Record<string, ItemAsset>;
  /** Keyed by the in-game map path, which is match.map.id. */
  maps: Record<string, MapAsset>;
}

export const EMPTY_CATALOG: Catalog = { agents: {}, weapons: {}, gear: {}, maps: {} };
export const CATALOG_URL = '/assets/valorant-api/catalog.json';

/** The same key the fetch script uses: "KAY/O" -> "kayo", "Tour de Force" -> "tour-de-force". */
export function assetKey(name: string): string {
  return name.toLowerCase().replaceAll('/', '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/** Names come from replay data, so only own properties count: "constructor" is not an agent. */
function own<T>(table: Record<string, T>, key: string | null | undefined): T | undefined {
  return key && Object.hasOwn(table, key) ? table[key] : undefined;
}

export function agentAsset(catalog: Catalog, agent: string | null | undefined): AgentAsset | undefined {
  return own(catalog.agents, agent ? assetKey(agent) : null);
}

/** Guns that are abilities have no weapon art, so they borrow the ability's icon. */
const ABILITY_GUNS: Record<string, [agent: string, slot: string]> = { headhunter: ['chamber', 'Q'], 'tour-de-force': ['chamber', 'X'] };

export function weaponAsset(catalog: Catalog, weapon: string | null | undefined): ItemAsset | undefined {
  const key = weapon ? assetKey(weapon) : null;
  const found = own(catalog.weapons, key);
  if (found) return found;
  const ability = own(ABILITY_GUNS, key);
  const asset = ability && abilityAsset(catalog, ...ability);
  return asset?.icon ? { name: weapon!, icon: asset.icon } : undefined;
}

export function gearAsset(catalog: Catalog, gear: string | null | undefined): ItemAsset | undefined {
  return own(catalog.gear, gear ? assetKey(gear) : null);
}

/** The ability an agent has in a slot: C, Q, E or X. */
export function abilityAsset(catalog: Catalog, agent: string | null | undefined, slot: string): AbilityAsset | undefined {
  return agentAsset(catalog, agent)?.abilities.find(ability => ability.slot === slot);
}

export function mapAsset(catalog: Catalog, mapId: string): MapAsset | undefined {
  return own(catalog.maps, mapId);
}

/** The catalog, or an empty one when the assets haven't been fetched. */
export async function loadCatalog(fetcher: typeof fetch = fetch): Promise<Catalog> {
  try {
    const response = await fetcher(CATALOG_URL);
    if (!response.ok) return EMPTY_CATALOG;
    const data = (await response.json()) as Partial<Catalog>;
    return data.agents && data.maps ? { ...EMPTY_CATALOG, ...data } : EMPTY_CATALOG;
  } catch {
    return EMPTY_CATALOG;
  }
}

const images = new Map<string, Promise<HTMLImageElement | null>>();

/** One shared load per file. Resolves to null if the image is missing. */
export function loadImage(src: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  let pending = images.get(src);
  if (!pending) {
    pending = new Promise(resolve => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = src;
    });
    images.set(src, pending);
  }
  return pending;
}

/** Agent icons for drawing on a canvas, keyed by player id. */
export async function loadPlayerIcons(catalog: Catalog, players: readonly { player_id: string; agent: string | null }[]): Promise<Map<string, HTMLImageElement>> {
  const icons = new Map<string, HTMLImageElement>();
  await Promise.all(players.map(async player => {
    const image = await loadImage(agentAsset(catalog, player.agent)?.icon);
    if (image) icons.set(player.player_id, image);
  }));
  return icons;
}
