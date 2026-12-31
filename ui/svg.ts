const SVG = 'http://www.w3.org/2000/svg';

/** Build an SVG element. As with h(), strings become text nodes. */
export function s<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number | undefined> = {}, ...children: (Node | string | null | undefined | false)[]): SVGElementTagNameMap[K] {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) if (value !== undefined) element.setAttribute(name, String(value));
  element.append(...children.filter((child): child is Node | string => !!child));
  return element;
}
