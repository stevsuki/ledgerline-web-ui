import type { CSSProperties } from "react";

import { cx } from "@/lib/tone";

/** The light behind a screen, in that screen's hue. It drifts, and holds still on scroll. */
export function ScreenAura({
  style,
  isPinned = false,
}: {
  readonly style: CSSProperties;
  /** On a ground that centres its content, so the light still starts at the top. */
  readonly isPinned?: boolean;
}) {
  return (
    <div aria-hidden="true" className={cx("screen-aura", isPinned && "screen-aura-pinned")} style={style}>
      <div className="screen-aura-field">
        <span className="aura-light aura-light-main" />
        <span className="aura-light aura-light-side" />
      </div>
    </div>
  );
}
