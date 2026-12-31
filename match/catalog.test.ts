import { describe, expect, it } from 'vitest';
import { EMPTY_CATALOG, abilityAsset, agentAsset, assetKey, gearAsset, loadCatalog, weaponAsset } from './catalog';

describe('asset catalog', () => {
  it('builds the same keys as the fetch script', () => {
    expect(assetKey('KAY/O')).toBe('kayo');
    expect(assetKey('Tour de Force')).toBe('tour-de-force');
  });

  it('does not treat object properties as agents', () => {
    expect(agentAsset(EMPTY_CATALOG, 'constructor')).toBeUndefined();
    expect(agentAsset(EMPTY_CATALOG, null)).toBeUndefined();
  });

  it('finds guns, shields and abilities', () => {
    const catalog = {
      ...EMPTY_CATALOG,
      agents: { chamber: { name: 'Chamber', role: 'Sentinel', icon: null, abilities: [{ slot: 'Q', name: 'Headhunter', icon: '/q.png' }] } },
      weapons: { vandal: { name: 'Vandal', icon: '/vandal.png' } },
      gear: { 'heavy-armor': { name: 'Heavy Armor', icon: '/heavy.png' } },
    };
    expect(weaponAsset(catalog, 'Vandal')?.icon).toBe('/vandal.png');
    expect(weaponAsset(catalog, 'Headhunter')?.icon).toBe('/q.png');
    expect(weaponAsset(catalog, 'Tour de Force')).toBeUndefined();
    expect(gearAsset(catalog, 'Heavy Armor')?.icon).toBe('/heavy.png');
    expect(abilityAsset(catalog, 'Chamber', 'Q')?.name).toBe('Headhunter');
    expect(abilityAsset(catalog, 'Chamber', 'X')).toBeUndefined();
  });

  it('falls back to an empty catalog when the assets were not fetched', async () => {
    const missing = async () => new Response('<!doctype html>', { status: 200 });
    expect(await loadCatalog(missing as typeof fetch)).toBe(EMPTY_CATALOG);
    const gone = async () => new Response('', { status: 404 });
    expect(await loadCatalog(gone as typeof fetch)).toBe(EMPTY_CATALOG);
  });
});
