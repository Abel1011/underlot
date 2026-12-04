import { h } from '../dom';

/** Full-screen evidence crop. A tap closes it and focus returns to the trigger. */
export function openLightbox(src: string, alt: string, trigger: HTMLElement) {
  const close = () => {
    box.remove();
    document.removeEventListener('keydown', onKey);
    trigger.focus();
  };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
  const box = h('div.lightbox', { role: 'dialog', 'aria-modal': 'true', 'aria-label': alt, onclick: close },
    h('img', { src, alt }),
    h('button.btn.lightbox-close', { type: 'button', 'aria-label': 'Close image', onclick: close }, '×'),
  );
  document.body.appendChild(box);
  document.addEventListener('keydown', onKey);
  (box.querySelector('button') as HTMLElement).focus();
}
