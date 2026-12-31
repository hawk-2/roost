/**
 * One shared tooltip. Anything with a data-tip attribute gets it on hover, keyboard focus or tap, so
 * explanations stay off the page until someone wants them. Text only, so replay data can't become HTML.
 */
const GAP = 8;
const EDGE = 8;

export function mountTips(root: Document = document): void {
  const box = root.createElement('div');
  box.className = 'tip';
  box.id = 'tip';
  box.setAttribute('role', 'tooltip');
  box.hidden = true;
  root.body.append(box);
  let owner: Element | null = null;

  const show = (target: Element) => {
    const text = target.getAttribute('data-tip');
    if (!text) return;
    owner = target;
    // An open dialog is drawn above everything outside it.
    (target.closest('dialog') ?? root.body).append(box);
    target.setAttribute('aria-describedby', 'tip');
    box.textContent = text;
    box.hidden = false;
    const at = target.getBoundingClientRect();
    const size = box.getBoundingClientRect();
    const left = Math.max(EDGE, Math.min(at.left + at.width / 2 - size.width / 2, innerWidth - size.width - EDGE));
    const above = at.top - size.height - GAP;
    box.style.left = `${left}px`;
    box.style.top = `${above >= EDGE ? above : Math.min(at.bottom + GAP, innerHeight - size.height - EDGE)}px`;
  };
  const hide = () => {
    if (!box.isConnected) root.body.append(box); // it went with a closed dialog
    owner?.removeAttribute('aria-describedby');
    owner = null;
    box.hidden = true;
  };
  const find = (event: Event) => (event.target instanceof Element ? event.target.closest('[data-tip]') : null);

  root.addEventListener('pointerover', event => {
    const target = find(event);
    if (target === owner) return;
    hide();
    if (target) show(target);
  });
  root.addEventListener('focusin', event => {
    const target = find(event);
    if (target && target.matches(':focus-visible')) show(target);
  });
  root.addEventListener('focusout', hide);
  root.addEventListener('keydown', event => { if (event.key === 'Escape') hide(); });
  // Pages are rebuilt on navigation, which can remove the element the tooltip belongs to.
  root.addEventListener('click', event => {
    const target = find(event);
    requestAnimationFrame(() => {
      const dialog = root.querySelector('dialog[open]');
      // Gone, hidden, or now behind a dialog the click opened.
      if (!target?.getClientRects().length || (dialog && !dialog.contains(target))) hide();
      else if (target !== owner) show(target);
    });
  });
  addEventListener('scroll', hide, { passive: true, capture: true });
}
