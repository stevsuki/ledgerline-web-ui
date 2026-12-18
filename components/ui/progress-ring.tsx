import { cx } from "@/lib/tone";

const SIZE = 60;
const CENTER = SIZE / 2;
const RADIUS = 25;
const FULL_PERCENT = 100;

/** How far along one target is, with the share printed in the hole. */
export function ProgressRing({
  percent,
  strokeClass,
}: {
  /** "45%" — already rounded and capped by whoever states it. */
  readonly percent: string;
  readonly strokeClass: string;
}) {
  const filled = Math.min(FULL_PERCENT, Number.parseFloat(percent) || 0);

  return (
    <span className="relative grid size-[60px] flex-none place-items-center">
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="absolute inset-0 -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={CENTER}
          cy={CENTER}
          r={RADIUS}
          fill="none"
          strokeWidth={5}
          className="stroke-text/10"
        />
        {filled > 0 ? (
          <circle
            cx={CENTER}
            cy={CENTER}
            r={RADIUS}
            fill="none"
            strokeWidth={5}
            strokeLinecap="round"
            pathLength={FULL_PERCENT}
            strokeDasharray={`${filled} ${FULL_PERCENT}`}
            className={cx("ring-fill", strokeClass)}
          />
        ) : null}
      </svg>
      <span className="text-[13px] font-semibold tabular-nums">{percent}</span>
    </span>
  );
}
