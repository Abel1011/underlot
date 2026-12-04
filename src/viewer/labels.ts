// Risk label declutter (BRIEF.md 8.3): every 160 ms the visible labels are sorted by the bottom edge of their screen
// rectangle (closest to the camera first) and any label that overlaps one already placed is hidden.
export const DECLUTTER_MS = 160;

export function declutter(els: HTMLElement[]) {
  const shown: { el: HTMLElement; r: DOMRect }[] = [];
  for (const el of els) {
    el.classList.remove('v-hidden');
    if (el.style.display === 'none') continue;
    shown.push({ el, r: el.getBoundingClientRect() });
  }
  shown.sort((a, b) => b.r.bottom - a.r.bottom);
  const placed: DOMRect[] = [];
  for (const { el, r } of shown) {
    const hit = placed.some((p) => r.left < p.right && r.right > p.left && r.top < p.bottom && r.bottom > p.top);
    if (hit) el.classList.add('v-hidden');
    else placed.push(r);
  }
}

export function startDecluttering(getEls: () => HTMLElement[]): { stop(): void; start(): void } {
  let timer = 0;
  const start = () => {
    if (!timer) timer = window.setInterval(() => { if (!document.hidden) declutter(getEls()); }, DECLUTTER_MS);
  };
  const stop = () => { if (timer) { clearInterval(timer); timer = 0; } };
  start();
  return { start, stop };
}
