"use client";

import Link from "next/link";

import { usePopover } from "@/components/shell/use-popover";
import { Icon } from "@/components/ui/icon";
import { TEXT_TONE, cx } from "@/lib/tone";
import type { Reminder } from "@/types/ledger";
import { useT } from "@/lib/i18n/client";

/** The header's reminder popover; the list itself is server data, passed in. */
export function NotificationBell({
  reminders,
}: {
  readonly reminders: readonly Reminder[];
}) {
  const t = useT();
  const { isOpen, toggle, close, containerRef, panelId } = usePopover();

  return (
    <div ref={containerRef} className="flex-none sm:relative">
      <button
        type="button"
        className="btn btn-secondary btn-icon relative"
        aria-label={t("Reminders, {count} to look at", { count: reminders.length })}
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={toggle}
      >
        <Icon name="bell" size={17} />
        {reminders.length > 0 ? (
          <span
            aria-hidden="true"
            className="bg-accent absolute top-[5px] right-1.5 size-[7px] rounded-full"
          />
        ) : null}
      </button>

      {isOpen ? (
        <div
          id={panelId}
          className="overlay-surface animate-rise absolute inset-x-4 top-full z-60 mt-1 sm:inset-x-auto sm:top-11 sm:right-0 sm:mt-0 sm:w-[330px]"
        >
          <div className="border-divider flex items-center justify-between border-b px-3.5 py-3">
            <span className="font-[family-name:var(--font-heading)] text-[11px] font-semibold tracking-[0.1em] uppercase">{t("Reminders")}</span>
            <span className="tag tag-accent">{reminders.length}</span>
          </div>

          {reminders.length === 0 ? (
            <p className="text-meta text-muted px-3.5 py-4">{t("Nothing needs you right now.")}</p>
          ) : null}

          <ul>
            {reminders.map((reminder) => (
              <li
                key={reminder.id}
                className="border-divider flex gap-2.5 border-b px-3.5 py-[11px]"
              >
                <Icon
                  name={reminder.icon}
                  className={cx("mt-0.5", TEXT_TONE[reminder.tone])}
                />
                <div className="min-w-0">
                  <p className="text-[13px] leading-snug">{reminder.title}</p>
                  <p className="text-meta text-muted mt-0.5">{reminder.meta}</p>
                </div>
              </li>
            ))}
          </ul>

          <Link
            href="/reminders"
            className="btn btn-ghost btn-block px-3.5 py-[11px]"
            onClick={close}
          >{t("View all reminders")}</Link>
        </div>
      ) : null}
    </div>
  );
}
