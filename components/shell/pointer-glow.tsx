"use client";

import { useEffect } from "react";

const LIVE_CARD = ".panel-live";
const HOVERS = "(hover: hover)";

/**
 * Tells the card under the pointer where the pointer is, so its glow can pool
 * there. One listener for the whole app, writing two custom properties: no
 * card becomes a client component for it, and nothing re-renders.
 */
export function PointerGlow() {
  useEffect(() => {
    if (!window.matchMedia(HOVERS).matches) {
      return;
    }

    let frame = 0;
    function follow(event: PointerEvent) {
      const { target, clientX, clientY } = event;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const card =
          target instanceof Element
            ? target.closest<HTMLElement>(LIVE_CARD)
            : null;
        if (!card) {
          return;
        }
        const box = card.getBoundingClientRect();
        card.style.setProperty("--glow-x", `${clientX - box.left}px`);
        card.style.setProperty("--glow-y", `${clientY - box.top}px`);
      });
    }

    document.addEventListener("pointermove", follow, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointermove", follow);
    };
  }, []);

  return null;
}
