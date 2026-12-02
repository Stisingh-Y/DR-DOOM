import { useLayoutEffect } from 'react';

interface ScrollAnimationsProps {
  routeKey: string;
}

const REVEAL_SELECTOR = [
  'main h1',
  'main h2',
  'main h3',
  'main h4',
  'main p',
  'main img',
  'main button',
  'main a',
  'main article',
  'main [data-hover-lift]',
].join(',');

const STAGGER_MS = 120;
const MAX_STAGGER_STEPS = 5;

function shouldReveal(el: HTMLElement): boolean {
  if (el.hasAttribute('data-reveal') || el.hasAttribute('data-float')) return false;
  if (el.closest('[data-no-reveal]') || el.closest('[data-float]')) return false;

  const article = el.closest('article');
  if (article && article !== el) return false;

  const hoverCard = el.closest('[data-hover-lift]');
  if (hoverCard && hoverCard !== el) return false;

  const paragraph = el.closest('p');
  if (el.tagName === 'A' && paragraph) return false;

  return true;
}

function setupScrollAnimations(): () => void {
  if (typeof window === 'undefined') return () => {};
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const connection = (
    navigator as Navigator & { connection?: { saveData?: boolean } }
  ).connection;
  if (connection?.saveData) return () => {};
  if (!('IntersectionObserver' in window)) return () => {};

  const root = document.documentElement;
  const mainEl = document.querySelector<HTMLElement>('main');
  if (!mainEl) return () => {};

  const revealElements = new Set<HTMLElement>();
  const revealListeners = new Map<HTMLElement, (event: Event) => void>();

  let observer: IntersectionObserver | null = null;
  let mutationObserver: MutationObserver | null = null;
  let fallbackTimer: number | null = null;
  let pageFadeTimer: number | null = null;
  let pageFadeHandler: ((event: Event) => void) | null = null;
  let refreshFrame: number | null = null;

  const cleanup = () => {
    mutationObserver?.disconnect();
    observer?.disconnect();

    if (refreshFrame !== null) window.cancelAnimationFrame(refreshFrame);
    if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
    if (pageFadeTimer !== null) window.clearTimeout(pageFadeTimer);

    revealListeners.forEach((handler, el) => {
      el.removeEventListener('animationend', handler);
    });
    revealListeners.clear();

    if (pageFadeHandler) {
      mainEl.removeEventListener('animationend', pageFadeHandler);
      pageFadeHandler = null;
    }

    revealElements.forEach((el) => {
      el.removeAttribute('data-revealed');
      el.removeAttribute('data-reveal');
      el.style.removeProperty('--reveal-delay');
    });
    revealElements.clear();

    mainEl.classList.remove('page-enter');
    root.classList.remove('js-anim');
  };

  const refresh = () => {
    if (!observer) return;
    const activeObserver = observer;

    revealElements.forEach((el) => {
      if (el.isConnected) return;
      const handler = revealListeners.get(el);
      if (handler) el.removeEventListener('animationend', handler);
      revealListeners.delete(el);
      revealElements.delete(el);
    });

    const candidates = Array.from(
      mainEl.querySelectorAll<HTMLElement>(REVEAL_SELECTOR)
    ).filter(shouldReveal);

    candidates.forEach((el) => {
      if (revealElements.has(el)) return;

      const parent = el.parentElement;
      const index = parent
        ? Array.from(parent.children).filter(
            (child) => child !== el && revealElements.has(child as HTMLElement)
          ).length
        : 0;

      revealElements.add(el);
      el.setAttribute('data-reveal', '');
      el.style.setProperty(
        '--reveal-delay',
        `${Math.min(index, MAX_STAGGER_STEPS) * STAGGER_MS}ms`
      );

      const handler = (event: Event) => {
        if (event.target !== el) return;
        el.removeEventListener('animationend', handler);
        el.removeAttribute('data-revealed');
        el.removeAttribute('data-reveal');
        el.style.removeProperty('--reveal-delay');
        revealListeners.delete(el);
      };

      revealListeners.set(el, handler);
      el.addEventListener('animationend', handler);
      activeObserver.observe(el);
    });
  };

  const scheduleRefresh = () => {
    if (refreshFrame !== null) return;
    refreshFrame = window.requestAnimationFrame(() => {
      refreshFrame = null;
      try {
        refresh();
      } catch {
        cleanup();
      }
    });
  };

  try {
    mainEl.classList.remove('page-enter');
    void mainEl.offsetWidth;
    mainEl.classList.add('page-enter');

    const handler = (event: Event) => {
      if (event.target !== mainEl) return;
      mainEl.removeEventListener('animationend', handler);
      mainEl.classList.remove('page-enter');
      if (pageFadeHandler === handler) pageFadeHandler = null;
    };

    pageFadeHandler = handler;
    mainEl.addEventListener('animationend', handler);
    pageFadeTimer = window.setTimeout(() => {
      mainEl.removeEventListener('animationend', handler);
      mainEl.classList.remove('page-enter');
      if (pageFadeHandler === handler) pageFadeHandler = null;
    }, 800);

    const activeObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const el = entry.target as HTMLElement;
          el.setAttribute('data-revealed', '');
          activeObserver.unobserve(el);
        });
      },
      { root: null, rootMargin: '0px 0px -8% 0px', threshold: 0 }
    );
    observer = activeObserver;

    root.classList.add('js-anim');
    refresh();

    mutationObserver = new MutationObserver(scheduleRefresh);
    mutationObserver.observe(mainEl, { childList: true, subtree: true });

    fallbackTimer = window.setTimeout(() => {
      const inView = Array.from(revealElements).filter((el) => {
        const rect = el.getBoundingClientRect();
        return rect.top < window.innerHeight && rect.bottom > 0;
      });

      const hasRevealed = inView.some(
        (el) => !el.hasAttribute('data-reveal') || el.hasAttribute('data-revealed')
      );

      if (inView.length > 0 && !hasRevealed) cleanup();
    }, 4000);
  } catch {
    cleanup();
  }

  return cleanup;
}

export function ScrollAnimations({ routeKey }: ScrollAnimationsProps) {
  useLayoutEffect(() => setupScrollAnimations(), [routeKey]);
  return null;
}
