"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { Calendar } from "@/components/ui/calendar";
import { Field } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { formatShortDate, todayInJakarta, type DateRange } from "@/lib/dates";
import { cx } from "@/lib/tone";
import { useT } from "@/lib/i18n/client";

/**
 * A form's one-day field: the same `.input` box as every other control, which
 * opens the app's own calendar instead of the browser's. The value still posts
 * as `YYYY-MM-DD` through a hidden input of the field's name, so the server
 * actions read it exactly as they read the native input it replaces.
 */

/** Room the popover needs below its trigger before it opens upward instead. */
const POPOVER_HEIGHT = 360;

/** The earliest and latest days a field offers when it states no bound. */
const OPEN_MIN = "1900-01-01";
const OPEN_MAX = "2999-12-31";

/** Whether the grid may take over from the native input. */
const NEVER_CHANGES = () => () => {};
const ON_CLIENT = () => true;
const ON_SERVER = () => false;

/**
 * Upward only when there is no room below and there is room above. The box
 * measured against is the scrolling body of a sheet when the field sits in
 * one: that body clips what rises past its top, while what falls past its
 * bottom only lengthens the scroll.
 */
function shouldOpenUp(trigger: HTMLElement | null): boolean {
  if (!trigger) {
    return false;
  }
  const rect = trigger.getBoundingClientRect();
  const scroller = trigger.closest(".overflow-y-auto");
  const bounds = scroller
    ? scroller.getBoundingClientRect()
    : { top: 0, bottom: window.innerHeight };

  const roomBelow = bounds.bottom - rect.bottom;
  const roomAbove = rect.top - bounds.top;
  return roomBelow < POPOVER_HEIGHT && roomAbove >= POPOVER_HEIGHT;
}

type DateFieldProps = {
  readonly id: string;
  readonly name: string;
  readonly label: string;
  /** `YYYY-MM-DD`, or "" for none. */
  readonly value: string;
  readonly onChange: (next: string) => void;
  readonly min?: string;
  readonly max?: string;
  /** An optional date can be cleared; a required one cannot. */
  readonly required?: boolean;
  readonly placeholder?: string;
  readonly error?: string;
  readonly className?: string;
};

export function DateField({
  id,
  name,
  label,
  value,
  onChange,
  min,
  max,
  required = false,
  placeholder,
  error,
  className,
}: DateFieldProps) {
  const t = useT();
  const prompt = placeholder ?? t("Pick a date");
  const isEnhanced = useSyncExternalStore(NEVER_CHANGES, ON_CLIENT, ON_SERVER);
  const [isOpen, setOpen] = useState(false);
  const [opensUp, setOpensUp] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const headingId = useId();

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    function handlePointerDown(event: MouseEvent) {
      if (
        event.target instanceof Node &&
        !containerRef.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    }

    // A sheet closes on Escape too; this one is nearer, so it goes first.
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown, true);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [isOpen]);

  const errorId = `${id}-error`;

  if (!isEnhanced) {
    return (
      <Field id={id} label={label} error={error} className={className}>
        <input
          className={cx("input", error && "input-invalid")}
          id={id}
          name={name}
          type="date"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          min={min}
          max={max}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
        />
      </Field>
    );
  }

  function toggle() {
    if (!isOpen) {
      setOpensUp(shouldOpenUp(triggerRef.current));
    }
    setOpen((previous) => !previous);
  }

  function pick(next: string) {
    onChange(next);
    setOpen(false);
    triggerRef.current?.focus();
  }

  const todayIso = todayInJakarta();
  const lower = min ?? OPEN_MIN;
  const upper = max ?? OPEN_MAX;
  const todayAllowed = todayIso >= lower && todayIso <= upper;
  const range: DateRange = { from: value, to: value };

  return (
    <Field id={id} label={label} error={error} className={className}>
      <div ref={containerRef} className="relative">
        <input type="hidden" name={name} value={value} />

        <button
          ref={triggerRef}
          id={id}
          type="button"
          className={cx(
            "input flex items-center gap-[9px] text-left",
            error && "input-invalid",
          )}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          aria-controls={panelId}
          aria-describedby={error ? errorId : undefined}
          onClick={toggle}
        >
          <Icon name="calendar" size={15} className="text-muted flex-none" />
          <span
            className={cx(
              "min-w-0 flex-1 truncate tabular-nums",
              value ? "text-text" : "text-muted",
            )}
          >
            {value ? formatShortDate(t, value) : prompt}
          </span>
          <Icon
            name="right"
            size={13}
            className={cx(
              "text-muted flex-none transition-transform duration-200",
              isOpen ? "-rotate-90" : "rotate-90",
            )}
          />
        </button>

        {isOpen ? (
          <div
            id={panelId}
            role="dialog"
            aria-labelledby={headingId}
            className={cx(
              "overlay-surface animate-rise absolute left-0 z-60 w-[min(300px,calc(100vw-2rem))] p-4",
              opensUp ? "bottom-full mb-1.5" : "top-full mt-1.5",
            )}
          >
            <p id={headingId} className="sr-only">
              {label}
            </p>

            <Calendar
              single
              value={range}
              onChange={(next) => pick(next.from)}
              todayIso={todayIso}
              min={lower}
              max={upper}
              labelledBy={headingId}
            />

            <div className="border-divider mt-3.5 flex items-center justify-between border-t pt-3.5">
              <button
                type="button"
                className="btn btn-ghost text-note"
                disabled={!todayAllowed}
                onClick={() => pick(todayIso)}
              >{t("Today")}</button>
              {required ? null : (
                <button
                  type="button"
                  className="btn btn-ghost text-note text-muted"
                  disabled={!value}
                  onClick={() => pick("")}
                >{t("Clear")}</button>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </Field>
  );
}
