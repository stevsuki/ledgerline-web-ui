import { Fragment, type CSSProperties } from "react";

import { cx } from "@/lib/tone";

/**
 * A figure whose digits roll into place, and roll again when it changes.
 *
 * Each digit is a window onto a reel of ten, moved by CSS alone, so the figure
 * ships no JavaScript and a saved transaction turns the total over rather than
 * swapping it. The reel is generated content: the text in the document is the
 * figure once, which is what a screen reader says and what a search finds.
 */

/** Captures the digit, so a split keeps it beside the marks around it. */
const EACH_DIGIT = /(\d)/;
const IS_DIGIT = /^\d$/;

type ReelStyle = CSSProperties & {
  readonly "--digit": string;
  readonly "--reel": number;
};

export function RollingFigure({
  value,
  className,
}: {
  readonly value: string;
  readonly className?: string;
}) {
  const words = value.split(" ");

  return (
    <span className={cx("rolling", className)}>
      <span className="sr-only">{value}</span>
      <span aria-hidden="true">
        {words.map((word, index) => {
          // Counted from the right, so the units stay the units when the
          // figure gains a digit.
          const place = words.length - index;
          return (
            <Fragment key={place}>
              {index > 0 ? " " : null}
              <RollingWord word={word} />
            </Fragment>
          );
        })}
      </span>
    </span>
  );
}

/** One unbroken run, so a figure may wrap between words and never inside one. */
function RollingWord({ word }: { readonly word: string }) {
  const runs = word.split(EACH_DIGIT).filter((run) => run !== "");

  return (
    <span className="rolling-word">
      {runs.map((run, index) => {
        const place = runs.length - index;
        if (!IS_DIGIT.test(run)) {
          return (
            <span key={`mark-${place}`} data-mark={run} className="rolling-mark" />
          );
        }
        const style: ReelStyle = { "--digit": run, "--reel": index };
        return (
          <span key={`digit-${place}`} className="rolling-digit">
            <span className="rolling-reel" style={style} />
          </span>
        );
      })}
    </span>
  );
}
