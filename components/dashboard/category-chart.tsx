"use client";

import Link from "next/link";
import { useId, useState } from "react";

import {
  ChartKindSwitch,
  useChartKind,
} from "@/components/dashboard/chart-kind-switch";
import type { DonutData, DonutSegment } from "@/lib/data/analytics";
import { CATEGORY_CHARTS, type CategoryChartKind } from "@/lib/dashboard-layout";
import { cx, paintClass, paintStyle, sliceClass, sliceStyle } from "@/lib/tone";
import type { Translate } from "@/lib/i18n/translate";
import { useT } from "@/lib/i18n/client";

/** A tile narrower or shorter than this cannot hold its own name. */
const LABEL_MIN_WIDTH = 18;
const LABEL_MIN_HEIGHT = 26;

/**
 * The hole holds about 118px of text. A rupiah total grows a digit group at a
 * time, so the figure steps down a size as it lengthens rather than ending in
 * an ellipsis — a total cut to "Rp3.205.0…" is no total at all.
 */
const READOUT_SIZE_BY_LENGTH: readonly (readonly [number, string])[] = [
  [9, "text-xl"],
  [11, "text-[17px]"],
  [13, "text-[15px]"],
];
const READOUT_SIZE_SMALLEST = "text-[13px]";

function readoutSize(value: string): string {
  const step = READOUT_SIZE_BY_LENGTH.find(([max]) => value.length <= max);
  return step ? step[1] : READOUT_SIZE_SMALLEST;
}

type Hover = {
  readonly hovered: string | null;
  readonly onHover: (id: string | null) => void;
};

type FormProps = {
  readonly segments: readonly DonutSegment[];
  readonly hover: Hover;
};

type Readout = {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly note: string;
};

/** The total, until a category is pointed at — then that category instead. */
function readoutOf(t: Translate, data: DonutData, active: DonutSegment | undefined): Readout {
  return active
    ? {
        id: active.id,
        label: active.label,
        value: active.value,
        note: t("{percent} of spend", { percent: active.percent }),
      }
    : {
        id: "total",
        label: data.totalLabel,
        value: data.totalValue,
        note: data.totalNote,
      };
}

function dimmedUnless(id: string, hovered: string | null): string | false {
  return hovered !== null && hovered !== id && "mark-dimmed";
}

/** A named link to a category's entries holds it up for pointer and keyboard. */
function holdProps(id: string, hover: Hover) {
  return {
    onPointerEnter: () => hover.onHover(id),
    onFocus: () => hover.onHover(id),
    onBlur: () => hover.onHover(null),
  };
}

/**
 * Spending by category, in the form its reader chose. The geometry of every
 * form — arcs, widths, tiles — is computed on the server. Each category is a
 * link to the entries it was summed from, because "why is that so big?" is the
 * question a chart like this is for.
 */
export function CategoryChart({
  data,
  kind: saved,
}: {
  readonly data: DonutData;
  readonly kind: CategoryChartKind;
}) {
  const t = useT();
  const [kind, chooseKind] = useChartKind("categories", saved);
  const [hovered, setHovered] = useState<string | null>(null);

  const hover: Hover = { hovered, onHover: setHovered };
  const readout = readoutOf(t, 
    data,
    data.segments.find((segment) => segment.id === hovered),
  );

  return (
    <>
      <div className="mt-3.5 flex min-h-[30px] flex-wrap items-center justify-between gap-x-3 gap-y-2">
        {kind === "donut" ? (
          <span className="text-meta text-muted">{t("Pick one to see its entries")}</span>
        ) : (
          <p
            key={readout.id}
            className="animate-rise flex flex-wrap items-baseline gap-x-2"
          >
            <span className="text-base font-semibold tracking-[-0.02em] tabular-nums">
              {readout.value}
            </span>
            <span className="text-meta text-muted">
              {readout.label} · {readout.note}
            </span>
          </p>
        )}
        <ChartKindSwitch
          kinds={CATEGORY_CHARTS}
          kind={kind}
          onChoose={chooseKind}
          label={t("Spending by category chart")}
        />
      </div>

      <div key={kind} onPointerLeave={() => setHovered(null)}>
        <CategoryForm
          kind={kind}
          segments={data.segments}
          hover={hover}
          readout={readout}
        />
      </div>
    </>
  );
}

function CategoryForm({
  kind,
  readout,
  ...form
}: FormProps & {
  readonly kind: CategoryChartKind;
  readonly readout: Readout;
}) {
  if (kind === "donut") {
    return (
      // Wraps rather than shrinking the dial.
      <div className="mt-4 flex flex-wrap items-center gap-x-7 gap-y-5">
        <Dial {...form} readout={readout} />
        <Key {...form} className="min-w-[190px] flex-1" />
      </div>
    );
  }
  if (kind === "ranked") {
    return <RankedBars {...form} />;
  }
  return (
    <div className="mt-4 flex flex-col gap-4">
      {kind === "strip" ? <Strip {...form} /> : <Treemap {...form} />}
      <Key
        {...form}
        className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,190px),1fr))] gap-x-5"
      />
    </div>
  );
}

/* ── donut ─────────────────────────────────────────────────────────────── */

const DIAL_CENTER = 90;
const DIAL_RADIUS = 76;

function Dial({
  segments,
  hover,
  readout,
}: FormProps & { readonly readout: Readout }) {
  const sweepId = useId();

  return (
    <div className="relative mx-auto flex-none">
      {/* The key beside it is the same links with names on, so this half is the pointer's. */}
      <svg
        viewBox="0 0 180 180"
        className="size-[196px] overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <mask
            id={sweepId}
            maskUnits="userSpaceOnUse"
            x={-10}
            y={-10}
            width={200}
            height={200}
          >
            <circle
              cx={DIAL_CENTER}
              cy={DIAL_CENTER}
              r={DIAL_RADIUS}
              pathLength={1}
              className="dial-sweep"
            />
          </mask>
        </defs>
        <g mask={`url(#${sweepId})`}>
          {segments.map((segment) => (
            <Link
              key={segment.id}
              href={segment.href}
              tabIndex={-1}
              prefetch={false}
              onPointerEnter={() => hover.onHover(segment.id)}
            >
              <path
                d={segment.path}
                className={cx(
                  sliceClass(segment.step),
                  "dial-slice glass-slice",
                  hover.hovered === segment.id && "dial-slice-on",
                  dimmedUnless(segment.id, hover.hovered),
                )}
                style={sliceStyle(segment.step)}
              />
            </Link>
          ))}
        </g>
      </svg>

      {/* Narrower than the hole, so a long name ends in an ellipsis inside the ring rather than under it. */}
      <div
        key={readout.id}
        className="animate-rise pointer-events-none absolute inset-0 mx-auto flex w-[118px] flex-col items-center justify-center text-center"
      >
        <span className="text-muted max-w-full truncate text-[11px]">
          {readout.label}
        </span>
        <span
          className={cx(
            "mt-0.5 max-w-full truncate font-semibold tracking-[-0.02em] tabular-nums",
            readoutSize(readout.value),
          )}
        >
          {readout.value}
        </span>
        <span className="text-muted mt-0.5 max-w-full truncate text-[11px]">
          {readout.note}
        </span>
      </div>
    </div>
  );
}

/* ── one strip ─────────────────────────────────────────────────────────── */

function Strip({ segments, hover }: FormProps) {
  return (
    <div className="share-strip share-strip-tall" aria-hidden="true">
      {segments.map((segment) => (
        <Link
          key={segment.id}
          href={segment.href}
          tabIndex={-1}
          prefetch={false}
          onPointerEnter={() => hover.onHover(segment.id)}
          className={cx(
            "share-part glass-fill",
            paintClass(segment.step),
            dimmedUnless(segment.id, hover.hovered),
          )}
          style={{ ...paintStyle(segment.step), width: segment.width }}
        />
      ))}
    </div>
  );
}

/* ── treemap ───────────────────────────────────────────────────────────── */

/**
 * One tile per category, its area the category's share. The 1px each tile is
 * inset by is the gap between two of them, so the ground shows through rather
 * than a line being drawn.
 */
function Treemap({ segments, hover }: FormProps) {
  return (
    <div className="stagger relative h-[220px]" aria-hidden="true">
      {segments.map((segment) => (
        <Link
          key={segment.id}
          href={segment.href}
          tabIndex={-1}
          prefetch={false}
          onPointerEnter={() => hover.onHover(segment.id)}
          className={cx(
            "chart-mark animate-pop absolute p-px",
            dimmedUnless(segment.id, hover.hovered),
          )}
          style={{
            left: `${segment.tile.left}%`,
            top: `${segment.tile.top}%`,
            width: `${segment.tile.width}%`,
            height: `${segment.tile.height}%`,
          }}
        >
          <span
            className={cx(
              "glass-fill flex size-full flex-col justify-end overflow-hidden rounded-[8px] px-2.5 py-2",
              paintClass(segment.step),
            )}
            style={paintStyle(segment.step)}
          >
            {segment.tile.width >= LABEL_MIN_WIDTH &&
            segment.tile.height >= LABEL_MIN_HEIGHT ? (
              <>
                <span className="truncate text-[12px] font-semibold">
                  {segment.label}
                </span>
                <span className="truncate text-[11px] tabular-nums">
                  {segment.percent}
                </span>
              </>
            ) : null}
          </span>
        </Link>
      ))}
    </div>
  );
}

/* ── ranked bars ───────────────────────────────────────────────────────── */

/** Largest first, each bar measured against the largest rather than the total. */
function RankedBars({ segments, hover }: FormProps) {
  const ranked = [...segments].sort((a, b) => b.share - a.share);

  return (
    <ul className="stagger -mx-2 mt-3 flex flex-col">
      {ranked.map((segment) => (
        <li key={segment.id}>
          <Link
            href={segment.href}
            prefetch={false}
            {...holdProps(segment.id, hover)}
            className="key-row block px-2 py-2"
          >
            <span className="text-note flex items-baseline gap-2">
              <span className="min-w-0 flex-1 truncate">{segment.label}</span>
              <span className="flex-none font-semibold tabular-nums">
                {segment.value}
              </span>
              <span className="text-muted w-9 flex-none text-right tabular-nums">
                {segment.percent}
              </span>
            </span>
            <span className="track track-sm mt-1.5 block">
              <span
                className={cx(
                  "track-fill glass-fill animate-grow-x block",
                  paintClass(segment.step),
                )}
                style={{ ...paintStyle(segment.step), width: segment.barWidth }}
              />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/* ── the key ───────────────────────────────────────────────────────────── */

/** Swatch · name · share, over a hairline of that share. Each opens its entries. */
function Key({
  segments,
  hover,
  className,
}: FormProps & { readonly className: string }) {
  return (
    <ul className={cx("stagger", className)}>
      {segments.map((segment) => (
        <li key={segment.id}>
          <Link
            href={segment.href}
            prefetch={false}
            {...holdProps(segment.id, hover)}
            className={cx(
              "key-row text-note relative flex items-center gap-2.5 px-2 py-2",
              hover.hovered === segment.id && "key-row-on",
            )}
          >
            <span
              aria-hidden="true"
              className={cx(
                "glass-fill size-2.5 flex-none rounded-[3px]",
                paintClass(segment.step),
              )}
              style={paintStyle(segment.step)}
            />
            <span className="min-w-0 flex-1 truncate">{segment.label}</span>
            <span className="text-muted tabular-nums">{segment.percent}</span>
            <span aria-hidden="true" className="key-rule">
              <span
                className={cx(
                  "key-rule-fill animate-grow-x",
                  paintClass(segment.step),
                )}
                style={{ ...paintStyle(segment.step), width: segment.barWidth }}
              />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
