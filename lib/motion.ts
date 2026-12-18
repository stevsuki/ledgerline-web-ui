/** The three movements CSS cannot start on its own. Browser only. */

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

export function prefersStillness(): boolean {
  return window.matchMedia(REDUCED_MOTION).matches;
}

const LEAVING_CLASS = "sheet-leaving";
/** Past the animation's own 200ms, in case its end is never reported. */
const LEAVE_LIMIT_MS = 400;

type Typed = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

function typedFields(root: HTMLElement): readonly Typed[] {
  return [...root.querySelectorAll<Typed>("input, textarea, select")];
}

/**
 * Plays an overlay out after React has already taken it away.
 *
 * A sheet closes from a dozen places — the scrim, Escape, a Cancel button, a
 * save that went through — and some of them unmount it outright, so there is no
 * one moment at which to delay the removal. A copy is animated instead: inert,
 * hidden from assistive technology, and gone in a fifth of a second.
 */
export function playLeave(overlay: HTMLElement): void {
  if (prefersStillness()) {
    return;
  }
  const copy = overlay.cloneNode(true);
  if (!(copy instanceof HTMLElement)) {
    return;
  }

  // A clone carries the markup, not what was typed over it.
  const typed = typedFields(overlay);
  typedFields(copy).forEach((field, index) => {
    field.value = typed[index]?.value ?? "";
    field.removeAttribute("name");
  });

  copy.inert = true;
  copy.setAttribute("aria-hidden", "true");
  copy.classList.add(LEAVING_CLASS);
  document.body.append(copy);

  const remove = () => copy.remove();
  copy.addEventListener("animationend", (event) => {
    if (event.target === copy) {
      remove();
    }
  });
  setTimeout(remove, LEAVE_LIMIT_MS);
}

const REVEAL_MS = 480;
const REVEAL_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";

/**
 * Changes the theme under a circle that opens from whatever was pressed. A
 * browser without view transitions, or a reader who asked for stillness, gets
 * the change on its own.
 */
export function revealTheme(from: Element, apply: () => void): void {
  if (!("startViewTransition" in document) || prefersStillness()) {
    apply();
    return;
  }

  const box = from.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const reach = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );

  const root = document.documentElement;
  root.dataset.revealing = "";
  const transition = document.startViewTransition(apply);

  transition.ready
    .then(() => {
      root.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${reach}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: REVEAL_MS,
          easing: REVEAL_EASING,
          pseudoElement: "::view-transition-new(root)",
        },
      );
    })
    // Skipped — the tab was hidden, or another one started. The theme is on.
    .catch(() => undefined);
  transition.finished.finally(() => {
    delete root.dataset.revealing;
  });
}
