"use client";

import { useEffect, useReducer } from "react";

/**
 * Re-render a `position: fixed` surface when the page scrolls or the window resizes: one signal for the
 * selection toolbar, the image panel and the drag's drop line, one render per frame.
 *
 * It listens on the document with capture and on `resize`, never on `window`'s `scroll`, because
 * `apps/web/docs/design/motion.md` forbids that spelling; the caller keeps its own placement arithmetic.
 */
export function useViewportReposition(enabled: boolean): void {
  const [, redraw] = useReducer((count: number) => count + 1, 0);

  useEffect(() => {
    if (!enabled) return undefined;

    let frame = 0;
    const schedule = () => {
      if (frame !== 0) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        redraw();
      });
    };

    document.addEventListener("scroll", schedule, { capture: true, passive: true });
    window.addEventListener("resize", schedule, { passive: true });

    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("scroll", schedule, { capture: true });
      window.removeEventListener("resize", schedule);
    };
  }, [enabled]);
}
