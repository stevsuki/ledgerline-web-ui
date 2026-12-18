"use client";

import { useState } from "react";

import { cx, paintClass, paintStyle } from "@/lib/tone";
import type { ShareItem } from "@/types/ledger";

/**
 * One whole divided into its parts, with a key that says which is which.
 * Pointing at a part, or at its name, holds it up and lets the rest step back.
 */
export function ShareStrip({
  items,
  className,
  showKey = true,
}: {
  readonly items: readonly ShareItem[];
  readonly className?: string;
  /** Off where the strip is a caption and the parts are named elsewhere. */
  readonly showKey?: boolean;
}) {
  const [held, setHeld] = useState<string | null>(null);
  const isDimmed = (id: string) => held !== null && held !== id;

  return (
    <div className={className} onPointerLeave={() => setHeld(null)}>
      <div className="share-strip" aria-hidden={showKey}>
        {items.map((item) => (
          <span
            key={item.id}
            title={`${item.label} · ${item.percent}`}
            onPointerEnter={() => setHeld(item.id)}
            className={cx(
              "share-part glass-fill",
              paintClass(item.color),
              isDimmed(item.id) && "mark-dimmed",
            )}
            style={{ ...paintStyle(item.color), width: item.width }}
          />
        ))}
      </div>

      {showKey ? (
        <ul className="text-meta mt-3 grid grid-cols-[repeat(auto-fill,minmax(min(100%,150px),1fr))] gap-x-5 gap-y-2">
          {items.map((item) => (
            <li
              key={item.id}
              onPointerEnter={() => setHeld(item.id)}
              className={cx(
                "share-key flex min-w-0 items-center gap-2",
                isDimmed(item.id) && "mark-dimmed",
              )}
            >
              <span
                aria-hidden="true"
                className={cx(
                  "glass-fill size-2.5 flex-none rounded-[3px]",
                  paintClass(item.color),
                )}
                style={paintStyle(item.color)}
              />
              <span className="min-w-0 flex-1 truncate" title={item.value}>
                {item.label}
              </span>
              <span className="text-muted tabular-nums">{item.percent}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
