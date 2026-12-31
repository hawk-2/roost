import { s } from './svg';

/** A standing figure, each part as bright as its share of the hits. */
export function bodyFigure(hits: { head: number; body: number; leg: number }): SVGSVGElement {
  const strongest = Math.max(1, hits.head, hits.body, hits.leg);
  const shade = (value: number) => ({ fill: 'var(--text)', 'fill-opacity': (value ? 0.25 + (0.75 * value) / strongest : 0.08).toFixed(2) });
  return s('svg', { viewBox: '0 0 90 210', 'aria-hidden': 'true' },
    s('ellipse', { cx: 45, cy: 20, rx: 12, ry: 15, ...shade(hits.head) }),
    s('path', { d: 'M39 38h12l3 4 14 4q6 2 7 9l5 47q0 5-4 5t-5-4l-8-36-2 41H29l-2-41-8 36q-1 4-5 4t-4-5l5-47q1-7 7-9l14-4z', ...shade(hits.body) }),
    s('path', { d: 'M29 111h32l3 42-3 47q0 4-6 4t-6-4l-3-60h-2l-3 60q0 4-6 4t-6-4l-3-47z', ...shade(hits.leg) }));
}
