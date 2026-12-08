'use client';

import { useRef, type ReactNode } from 'react';

/**
 * Wraps the screenshot picker. Choosing a page brings the window into view when it sits low on
 * the screen or above it, so a tap on a pill on a phone shows the picture and not an empty
 * stage. When the window is already well in view, the page stays still.
 */
export function DeckScroll({
  className,
  children,
}: {
  className?: string | undefined;
  children: ReactNode;
}) {
  const root = useRef<HTMLFieldSetElement>(null);

  function onChange() {
    const stage = root.current?.querySelector<HTMLElement>('[data-stage]');
    if (!stage) return;
    const top = stage.getBoundingClientRect().top;
    const headerOffset = Number.parseFloat(
      getComputedStyle(document.documentElement).scrollPaddingTop,
    );
    if (top > window.innerHeight * 0.5 || top < (Number.isNaN(headerOffset) ? 0 : headerOffset)) {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      stage.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    }
  }

  return (
    <fieldset ref={root} className={className} onChange={onChange}>
      {children}
    </fieldset>
  );
}
