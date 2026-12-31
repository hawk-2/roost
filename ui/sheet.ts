/** A box over the page for a closer look at one thing. Escape, the cross and a click outside close it. */
import './sheet.css';
import { h } from './dom';
import { glyph, type GlyphName } from './glyphs';

export function openSheet(title: string, options: { icon: GlyphName; what?: string }, ...children: (Node | null)[]): void {
  const close = () => dialog.close();
  const dialog = h('dialog', { class: 'sheet', 'aria-label': title },
    h('div', { class: 'sheet-body' },
      h('div', { class: 'sheet-head' }, glyph(options.icon), h('div', {}, h('h2', {}, title), options.what ? h('p', {}, options.what) : null),
        h('button', { type: 'button', class: 'sheet-close', 'aria-label': 'Close', click: close }, glyph('close'))),
      ...children));
  dialog.addEventListener('click', event => {
    const target = event.target as Element;
    // The dialog itself is only hit around its body. A link leads to another screen.
    if (target === dialog || (target.closest('a') && event.defaultPrevented)) close();
  });
  dialog.addEventListener('close', () => { removeEventListener('popstate', close); dialog.remove(); });
  addEventListener('popstate', close);
  document.body.append(dialog);
  dialog.showModal();
}
