/** Small pictures of guns, shields and abilities. Each one falls back to its name when the art is missing. */
import { abilityAsset, gearAsset, weaponAsset, type Catalog } from '../match/catalog';
import { h } from './dom';
import { glyph } from './glyphs';

/** The gun's picture and its name. */
export function weaponTag(catalog: Catalog, weapon: string | null): HTMLElement {
  return h('span', { class: 'weapon-tag' }, icon(weaponAsset(catalog, weapon)?.icon, 'weapon-icon'), weapon ?? 'Unknown');
}

/** The gun's picture alone, with its name as the label. */
export function weaponIcon(catalog: Catalog, weapon: string): HTMLElement {
  return labelled(weaponAsset(catalog, weapon)?.icon, 'weapon-icon', weapon);
}

/** The gun of a kill, pointing at the side the victim is on. An arrow when there was no gun. */
export function gunToward(catalog: Catalog, weapon: string | null, side: 'left' | 'right'): Element {
  const turned = (element: Element, facing: 'left' | 'right') => {
    if (facing !== side) element.classList.add('mirrored');
    return element;
  };
  if (!weapon) return turned(glyph('arrow', 'Killed'), 'right');
  const gun = weaponIcon(catalog, weapon);
  // The art faces left. Without it there's only the name, which can't point.
  return gun instanceof HTMLImageElement ? turned(gun, 'left') : h('span', { class: 'gun-toward' }, gun, turned(glyph('arrow'), 'right'));
}

export function shieldIcon(catalog: Catalog, shield: string): HTMLElement {
  return labelled(gearAsset(catalog, shield)?.icon, 'ability-icon', shield);
}

/** The ability's picture alone, labelled with its name, or its slot letter when the catalog doesn't know it. */
export function abilityIcon(catalog: Catalog, agent: string | null | undefined, slot: string): HTMLElement {
  const asset = abilityAsset(catalog, agent, slot);
  return labelled(asset?.icon, 'ability-icon', asset?.name ?? slot);
}

function icon(src: string | null | undefined, className: string): HTMLElement | null {
  return src ? h('img', { src, alt: '', class: className, loading: 'lazy' }) : null;
}

function labelled(src: string | null | undefined, className: string, label: string): HTMLElement {
  return src ? h('img', { src, alt: label, title: label, class: className, loading: 'lazy' }) : h('span', {}, label);
}
