import type { CSSProperties, ReactNode } from "react";

import { cx } from "@/lib/tone";

type PanelProps = {
  readonly children: ReactNode;
  readonly className?: string;
  readonly style?: CSSProperties;
  /** Panels rise on mount; turn it off for a panel inside another animation. */
  readonly animate?: boolean;
};

/** Shape contract: 1px divider · radius 16 · shadow-md · surface. */
export function Panel({ children, className, style, animate = true }: PanelProps) {
  return (
    <div className={cx("panel", animate && "animate-pop", className)} style={style}>
      {children}
    </div>
  );
}

/**
 * A lone title sits on the action's centre line, or a ghost link (no box of
 * its own, 9px of padding) reads lower than the title beside it. Under a
 * title and a meta line the action stays at the top, with the title.
 */
function headAlign(meta: string | undefined): string {
  return meta ? "items-start" : "items-center";
}

/** The width a title keeps: an action that would squeeze it further drops under it. */
const HEAD_TEXT = "min-w-0 flex-[1_1_9.5rem]";

type PanelHeaderProps = {
  readonly title: string;
  readonly subtitle?: string;
  readonly action?: ReactNode;
  /** A header with no bottom rule, used where the body draws its own. */
  readonly plain?: boolean;
};

export function PanelHeader({
  title,
  subtitle,
  action,
  plain = false,
}: PanelHeaderProps) {
  return (
    <div
      className={cx(
        "flex flex-wrap justify-between gap-3",
        headAlign(subtitle),
        plain ? "panel-pad-x pt-6" : "panel-head",
      )}
    >
      <div className={HEAD_TEXT}>
        <h2 className="panel-title">{title}</h2>
        {subtitle ? (
          <p className="text-meta text-muted mt-0.5">{subtitle}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}

/** A panel whose whole body is padded — the editor and summary cards. */
export function SectionPanel({
  title,
  description,
  action,
  children,
  className,
  bodyClassName,
  titleId,
}: {
  readonly title: string;
  readonly description?: string;
  readonly action?: ReactNode;
  readonly children: ReactNode;
  readonly className?: string;
  /** Overrides the default `mt-4 flex flex-col gap-3` body. */
  readonly bodyClassName?: string;
  /** Set when something on the page links to this panel's heading. */
  readonly titleId?: string;
}) {
  return (
    <Panel className={cx("panel-pad", className)}>
      <div className={cx("flex flex-wrap justify-between gap-3", headAlign(description))}>
        <div className={HEAD_TEXT}>
          <h2 id={titleId} className="panel-title">
            {title}
          </h2>
          {description ? (
            <p className="text-meta text-muted mt-0.5">{description}</p>
          ) : null}
        </div>
        {action}
      </div>
      <div className={bodyClassName ?? "mt-4 flex flex-col gap-3"}>
        {children}
      </div>
    </Panel>
  );
}

/** A blank ledger page, waiting. Only drawn where there is something to do about it. */
function EmptyMark() {
  return (
    <span aria-hidden="true" className="empty-mark">
      <span />
      <span />
      <span />
    </span>
  );
}

/**
 * The line a table shows instead of rows: an empty result, or the reason the
 * request failed.
 *
 * An empty result is also a place the account can be stuck, so it takes an
 * optional way out. The action sits under the line rather than inside it: the
 * line is a paragraph, and a button is not something a paragraph may hold.
 */
export function PanelNotice({
  children,
  tone = "muted",
  action,
}: {
  readonly children: ReactNode;
  readonly tone?: "muted" | "expense";
  readonly action?: ReactNode;
}) {
  const line = cx(
    "text-[13px]",
    tone === "expense" ? "text-expense" : "text-muted",
  );

  if (!action) {
    return <p className={cx("panel-pad-x py-12", line)}>{children}</p>;
  }

  return (
    <div className="panel-pad-x flex flex-col items-center gap-3.5 py-12 text-center">
      <EmptyMark />
      <p className={line}>{children}</p>
      {action}
    </div>
  );
}

/** Shape contract: 1px divider · radius 12 · panel fill, inside a Panel. */
export function InsetBlock({
  children,
  className,
}: {
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return <div className={cx("inset", className)}>{children}</div>;
}
