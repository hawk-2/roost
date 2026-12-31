/** Run when the back or forward button brings a page back as it was left, rather than loading it again. */
export function onRestore(run: () => void, target: EventTarget = window): void {
  target.addEventListener('pageshow', event => { if ((event as PageTransitionEvent).persisted) run(); });
}
