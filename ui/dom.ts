import './ui.css';
import { glyph, type GlyphName } from './glyphs';
import { agentAsset, type Catalog } from '../match/catalog';
import { playerLabel, teamColor } from '../match/players';
import type { Player, Tone } from '../match/types';
import { toneMark } from './tone';

type Child = Node | string | null | undefined | false;
type Attributes = Record<string, string | boolean | ((event: Event) => void) | undefined>;

/** Build an element. Strings become text nodes, so replay data can never turn into HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attributes: Attributes = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === undefined || value === false) continue;
    if (typeof value === 'function') element.addEventListener(name, value);
    else element.setAttribute(name, value === true ? '' : value);
  }
  element.append(...children.filter((child): child is Node | string => !!child || child === ''));
  return element;
}

/** Agent icon ringed in the team color, or the agent's first two letters. */
export function avatar(catalog: Catalog, player: Pick<Player, 'agent' | 'team'> | undefined, size: 'sm' | 'md' | 'lg' = 'sm'): HTMLElement {
  const icon = agentAsset(catalog, player?.agent)?.icon;
  const element = h('span', { class: `avatar avatar-${size}`, 'aria-hidden': 'true' },
    icon ? h('img', { src: icon, alt: '' }) : (player?.agent ?? '?').slice(0, 2));
  element.style.borderColor = teamColor(player?.team) ?? 'var(--faint)';
  return element;
}

export function playerChip(catalog: Catalog, players: readonly Player[], playerId: string): HTMLElement {
  return h('span', { class: 'chip' }, avatar(catalog, players.find(p => p.player_id === playerId)), playerLabel(players, playerId));
}

export function statTile(label: string, value: string, options: { icon?: GlyphName; tip?: string; sub?: string; tone?: Tone } = {}): HTMLElement {
  return h('div', { class: options.tone ? `tile tile-${options.tone}` : 'tile', 'data-tip': options.tip, tabindex: options.tip ? '0' : undefined },
    h('span', { class: 'tile-label' }, options.icon ? glyph(options.icon) : null, label),
    h('span', { class: 'tile-value' }, value, options.tone ? toneMark(options.tone) : null, options.sub ? h('small', {}, options.sub) : null));
}

export function empty(message: string): HTMLParagraphElement {
  return h('p', { class: 'status' }, message);
}

/** A small "i" that holds an explanation, so it isn't a paragraph on the page. */
export function info(text: string): HTMLElement {
  return h('button', { type: 'button', class: 'info', 'aria-label': 'About this', 'data-tip': text }, glyph('info'));
}

export interface PanelOptions { icon?: GlyphName; info?: string; actions?: Child[]; class?: string }

/** A titled box. `info` goes behind an "i", `actions` (filters, links) sit on the right of the title. */
export function panel(title: string, options: PanelOptions, ...children: Child[]): HTMLElement {
  return h('section', { class: options.class ? `panel ${options.class}` : 'panel' },
    h('div', { class: 'panel-head' },
      h('h2', {}, options.icon ? glyph(options.icon) : null, title, options.info ? info(options.info) : null),
      options.actions ? h('div', { class: 'panel-actions' }, ...options.actions) : null),
    ...children);
}

/** A panel that starts closed, for detail most people don't need. `note` sits next to the title. */
export function fold(title: string, options: { icon: GlyphName; class?: string; note?: string; open?: boolean; tip?: string }, ...children: Child[]): HTMLDetailsElement {
  const element = h('details', { class: options.class ? `panel fold ${options.class}` : 'panel fold' },
    h('summary', { 'data-tip': options.tip }, glyph(options.icon), h('h2', {}, title), options.note ? h('span', { class: 'note' }, options.note) : null, glyph('right')),
    ...children);
  element.open = options.open ?? false;
  return element;
}

export interface Option<T extends string> { value: T; label: string; icon?: Node; /** Show only the icon; the label becomes the tooltip. */ iconOnly?: boolean }

/** A row of buttons where one is on. For up to about five choices; use a select for more. */
export function segmented<T extends string>(label: string, options: Option<T>[], value: T, onChange: (value: T) => void): HTMLElement {
  const group = h('div', { class: 'segmented', role: 'group', 'aria-label': label });
  group.append(...options.map(option => h('button', {
    type: 'button',
    'aria-pressed': String(option.value === value),
    'aria-label': option.iconOnly ? option.label : undefined,
    'data-tip': option.iconOnly ? option.label : undefined,
    click: event => {
      for (const button of Array.from(group.children)) button.setAttribute('aria-pressed', String(button === event.currentTarget));
      onChange(option.value);
    },
  }, option.icon ?? null, option.iconOnly ? null : option.label)));
  return group;
}

/** Marks a step button as having nowhere to go. Not `disabled`, which would throw the keyboard focus away. */
export function atEnd(button: HTMLButtonElement, end: boolean): void {
  button.setAttribute('aria-disabled', String(end));
}

/** A labelled select for longer lists, with the label read out but not drawn. */
export function picker(label: string, options: (HTMLOptionElement | HTMLOptGroupElement)[], value: string, onChange: (value: string) => void): HTMLSelectElement {
  const select = h('select', { 'aria-label': label }, ...options);
  select.value = value;
  select.addEventListener('change', () => onChange(select.value));
  return select;
}

/** A thin horizontal bar. `value` and `max` share a unit. */
export function meter(value: number, max: number, color = 'var(--text)'): HTMLElement {
  const fill = h('i', {});
  fill.style.width = `${max > 0 ? Math.max(0, Math.min(100, (100 * value) / max)) : 0}%`;
  fill.style.background = color;
  return h('span', { class: 'meter', 'aria-hidden': 'true' }, fill);
}
