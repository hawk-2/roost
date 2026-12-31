import { teamColor } from './players';
import type { Overview, OverviewEvent, OverviewTrack, Player } from './types';

/**
 * Pure helpers for the match overview: coordinates, sampling, event windows, hit-testing, formatting.
 * No DOM in here, so vitest can run it in plain node.
 *
 * Screen convention: screen x = world X, screen y = world Y (canvas y grows downward).
 * Unreal is left-handed. Looking down from +Z, +Y is to the right of +X, so with +X pointing
 * screen-right, +Y points screen-down. This is not mirrored relative to the first-person view,
 * and yaw (0 = +X, 90 = +Y) turns clockwise on screen.
 */

export interface Bounds { min_x: number; max_x: number; min_y: number; max_y: number }
export interface View { scale: number; offsetX: number; offsetY: number; minX: number; minY: number }
export interface Point { x: number; y: number }
export interface PlayerSample { x: number; y: number; yaw: number | null }

/** Smallest world extent we fit to, so a single stationary player doesn't blow the scale up. 1000 units = 10 m. */
export const MIN_EXTENT = 1000;
export const EVENT_WINDOW_MS = 1500;
export const TRAIL_WINDOW_MS = 2000;
export const HIT_RADIUS_PX = 10;

// ---------- formatting ----------

/** 84278 -> "1:24". Negative and non-finite values show as 0:00. */
export function formatClock(ms: number): string {
  const total = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Text alternative for the canvas, e.g. "Top-down match overview: 1 player, 0 kills, 2 duels". */
export function summaryLabel(players: number, kills: number, duels: number): string {
  return `Top-down match overview: ${plural(players, 'player')}, ${plural(kills, 'kill')}, ${plural(duels, 'duel')}`;
}

// ---------- coordinates ----------

/** The world box to fit: overview.bounds, grown to include event positions and to at least MIN_EXTENT each way. */
export function worldBounds(overview: Pick<Overview, 'bounds' | 'events'>): Bounds {
  let { min_x, max_x, min_y, max_y } = overview.bounds;
  if (![min_x, max_x, min_y, max_y].every(Number.isFinite)) {
    min_x = max_x = min_y = max_y = 0;
  }
  for (const e of overview.events) {
    const at = e.at;
    if (!at || !Number.isFinite(at.x) || !Number.isFinite(at.y)) continue;
    min_x = Math.min(min_x, at.x); max_x = Math.max(max_x, at.x);
    min_y = Math.min(min_y, at.y); max_y = Math.max(max_y, at.y);
  }
  const grow = (lo: number, hi: number): [number, number] => {
    if (hi - lo >= MIN_EXTENT) return [lo, hi];
    const mid = (lo + hi) / 2;
    return [mid - MIN_EXTENT / 2, mid + MIN_EXTENT / 2];
  };
  [min_x, max_x] = grow(min_x, max_x);
  [min_y, max_y] = grow(min_y, max_y);
  return { min_x, max_x, min_y, max_y };
}

/** Fit `bounds` into a width x height canvas with `padding` px on every side, keeping aspect ratio, centered. */
export function fitView(bounds: Bounds, width: number, height: number, padding = 32): View {
  const w = Math.max(bounds.max_x - bounds.min_x, 1e-6);
  const h = Math.max(bounds.max_y - bounds.min_y, 1e-6);
  const availW = Math.max(width - 2 * padding, 1);
  const availH = Math.max(height - 2 * padding, 1);
  const scale = Math.min(availW / w, availH / h);
  return {
    scale,
    offsetX: (width - w * scale) / 2,
    offsetY: (height - h * scale) / 2,
    minX: bounds.min_x,
    minY: bounds.min_y,
  };
}

export function worldToScreen(view: View, x: number, y: number): Point {
  return { x: view.offsetX + (x - view.minX) * view.scale, y: view.offsetY + (y - view.minY) * view.scale };
}

export function screenToWorld(view: View, sx: number, sy: number): Point {
  return { x: (sx - view.offsetX) / view.scale + view.minX, y: (sy - view.offsetY) / view.scale + view.minY };
}

/** Unit screen vector for a yaw in degrees: 0 = +X (screen right), 90 = +Y (screen down). */
export function yawToScreenDir(yawDeg: number): Point {
  const r = (yawDeg * Math.PI) / 180;
  return { x: Math.cos(r), y: Math.sin(r) };
}

/** A round grid step in world units so lines sit roughly `targetPx` apart on screen (1, 2 or 5 times a power of ten). */
export function gridStep(scale: number, targetPx = 80): number {
  if (!(scale > 0) || !Number.isFinite(scale)) return 1000;
  const raw = targetPx / scale;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / pow;
  return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * pow;
}

// ---------- sampling ----------

export function normalizeYaw(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/** Interpolate between two yaws along the shorter arc. Result in [0, 360). */
export function lerpYaw(a: number, b: number, f: number): number {
  const delta = ((b - a + 540) % 360 + 360) % 360 - 180;
  return normalizeYaw(a + delta * f);
}

type Timing = Pick<Overview, 'start_ms' | 'sample_ms'>;

function valueAt(arr: (number | null)[] | undefined, i: number): number | null {
  const v = arr?.[i];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function pointAt(track: OverviewTrack, i: number): { x: number; y: number; yaw: number | null } | null {
  const x = valueAt(track.x, i);
  const y = valueAt(track.y, i);
  if (x === null || y === null) return null;
  return { x, y, yaw: valueAt(track.yaw, i) };
}

/**
 * Position and facing of one player at time `t` (ms).
 * Linear in x/y, shortest arc in yaw. Never interpolates across a missing sample:
 * a sample holds until the next grid time, and if that next sample is missing the player stays at the
 * earlier position instead of sliding into it. Where the sample at or before `t` is missing, returns null.
 */
export function samplePlayer(track: OverviewTrack | undefined, timing: Timing, t: number): PlayerSample | null {
  if (!track) return null;
  const step = timing.sample_ms > 0 ? timing.sample_ms : 1;
  const len = Math.max(track.x.length, track.y.length);
  const f = (t - timing.start_ms) / step;
  if (!(f >= 0)) return null;
  const i0 = Math.floor(f);
  if (i0 >= len) return null;
  const a = pointAt(track, i0);
  if (!a) return null;
  const frac = f - i0;
  const b = frac > 0 && i0 + 1 < len ? pointAt(track, i0 + 1) : null;
  if (!b) return a;
  let yaw: number | null;
  if (a.yaw !== null && b.yaw !== null) yaw = lerpYaw(a.yaw, b.yaw, frac);
  else yaw = a.yaw ?? b.yaw;
  return { x: a.x + (b.x - a.x) * frac, y: a.y + (b.y - a.y) * frac, yaw };
}

export interface TrailPoint extends Point { /** 0 = now, 1 = oldest */ age: number }

/**
 * Where the player has been over the last `windowMs`, oldest first, ending at `t`.
 * Walks back on the sample grid and stops at the first gap, so a trail never jumps across a null.
 */
export function sampleTrail(track: OverviewTrack | undefined, timing: Timing, t: number, windowMs = TRAIL_WINDOW_MS): TrailPoint[] {
  const now = samplePlayer(track, timing, t);
  if (!now) return [];
  const step = timing.sample_ms > 0 ? timing.sample_ms : 1;
  const points: TrailPoint[] = [{ x: now.x, y: now.y, age: 0 }];
  // Grid times at or before t, newest first.
  let k = Math.floor((t - timing.start_ms) / step);
  if (timing.start_ms + k * step === t) k -= 1;
  for (; k >= 0; k--) {
    const tk = timing.start_ms + k * step;
    const age = (t - tk) / windowMs;
    if (age > 1) break;
    const p = samplePlayer(track, timing, tk);
    if (!p) break;
    points.push({ x: p.x, y: p.y, age });
  }
  return points.reverse();
}

// ---------- events ----------

/** Position of an event on the map: its `at`, else the victim's track at (or just before) the event time. */
export function eventPosition(event: OverviewEvent, overview: Pick<Overview, 'tracks' | 'start_ms' | 'sample_ms'>): Point | null {
  const at = event.at;
  if (at && Number.isFinite(at.x) && Number.isFinite(at.y)) return { x: at.x, y: at.y };
  const track = overview.tracks[event.victim_id];
  const p = samplePlayer(track, overview, event.t_ms) ?? samplePlayer(track, overview, event.t_ms - overview.sample_ms);
  return p ? { x: p.x, y: p.y } : null;
}

/** How far through its visible window an event is at `now`: 0 at the event time, 1 at the end. null when not visible. */
export function eventAge(tMs: number, now: number, windowMs = EVENT_WINDOW_MS): number | null {
  const dt = now - tMs;
  if (dt < 0 || dt > windowMs) return null;
  return dt / windowMs;
}

export interface Marker {
  kind: 'hit' | 'kill';
  duelId: string | null;
  victimId: string;
  /** World position. */
  x: number;
  y: number;
  age: number;
}

/**
 * Markers for events visible at `now`. Identical events (a shotgun blast logs one hit per pellet at the same
 * moment and spot) collapse into one marker, keeping the newest.
 */
export function visibleMarkers(
  overview: Pick<Overview, 'events' | 'tracks' | 'start_ms' | 'sample_ms'>,
  now: number,
  windowMs = EVENT_WINDOW_MS,
): Marker[] {
  const byKey = new Map<string, Marker>();
  for (const e of overview.events) {
    const age = eventAge(e.t_ms, now, windowMs);
    if (age === null) continue;
    const pos = eventPosition(e, overview);
    if (!pos) continue;
    const key = `${e.kind}|${e.victim_id}|${e.duel_id ?? ''}|${pos.x.toFixed(1)}|${pos.y.toFixed(1)}`;
    const prev = byKey.get(key);
    if (!prev || age < prev.age) byKey.set(key, { kind: e.kind, duelId: e.duel_id, victimId: e.victim_id, x: pos.x, y: pos.y, age });
  }
  // Kills last so they draw on top of hits.
  return [...byKey.values()].sort((a, b) => Number(a.kind === 'kill') - Number(b.kind === 'kill'));
}

export interface ScreenMarker { x: number; y: number; duelId: string | null; kind: 'hit' | 'kill' }

/** The clickable marker (one with a duel_id) nearest the pointer, within `radius` px. Kills win ties. */
export function hitTest(markers: readonly ScreenMarker[], px: number, py: number, radius = HIT_RADIUS_PX): ScreenMarker | null {
  let best: ScreenMarker | null = null;
  let bestD = Infinity;
  for (const m of markers) {
    if (!m.duelId) continue;
    const d = Math.hypot(m.x - px, m.y - py);
    if (d > radius) continue;
    if (d < bestD || (d === bestD && best && m.kind === 'kill' && best.kind !== 'kill')) {
      best = m;
      bestD = d;
    }
  }
  return best;
}

// ---------- players ----------

export { TEAM_COLORS } from './players';
/** For players without a known team. None of these is close to the team colors. */
export const PALETTE = ['#ffd070', '#7ee2a8', '#c79bff', '#ff9ad5', '#5fe0e0', '#c8d36b', '#f0a45d', '#b4b9ff'] as const;

/** Stable index from the id text alone, so a player keeps their color whatever order the list comes in. */
export function paletteIndex(playerId: string): number {
  let h = 2166136261;
  for (let i = 0; i < playerId.length; i++) {
    h ^= playerId.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % PALETTE.length;
}

export function playerColor(player: Pick<Player, 'player_id' | 'team'>): string {
  return teamColor(player.team) ?? PALETTE[paletteIndex(player.player_id)];
}

export interface RenderPlayer { player_id: string; team: Player['team']; agent: string | null; color: string; label: string }

/** Every player named in `players` or `tracks`, with a color and a legend label. */
export function resolvePlayers(overview: Pick<Overview, 'players' | 'tracks'>): RenderPlayer[] {
  const list: Pick<Player, 'player_id' | 'team' | 'agent'>[] = [...overview.players];
  const known = new Set(list.map(p => p.player_id));
  for (const id of Object.keys(overview.tracks)) {
    if (!known.has(id)) list.push({ player_id: id, team: 'unknown', agent: null });
  }
  return list.map(p => {
    const parts = [p.player_id];
    if (p.agent) parts.push(p.agent);
    if (p.team === 'attack' || p.team === 'defense') parts.push(p.team === 'attack' ? 'attackers' : 'defenders');
    else if (p.team && p.team !== 'unknown') parts.push(p.team);
    return { ...p, color: playerColor(p), label: parts.join(' · ') };
  });
}
