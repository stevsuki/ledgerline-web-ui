"use client";

import { usePathname } from "next/navigation";

import { Icon } from "@/components/ui/icon";
import { pathHue } from "@/lib/hue";
import { useT } from "@/lib/i18n/client";
import { pathTitle } from "@/lib/nav";

/** How many figure cards, and how many rows under them, stand in for a screen. */
const CARDS = ["a", "b", "c", "d"] as const;
const ROWS = ["a", "b", "c", "d", "e"] as const;

/**
 * What a tap answers with while its screen is read from the API: the bar, the
 * name of the screen, and the shapes about to fill in. It is a client component
 * for one reason — it is prefetched, so only the browser knows which screen.
 */
export function ScreenSkeleton() {
  const t = useT();
  const pathname = usePathname();

  return (
    <>
      <header
        className="app-header screen-gutter border-divider bg-bg sticky top-0 z-50 flex-none border-b py-2.5 sm:py-3.5"
        style={pathHue(pathname)}
      >
        <div className="mx-auto flex w-full max-w-[1280px] items-center gap-2 sm:gap-3">
          <span aria-hidden="true" className="btn btn-secondary btn-icon lg:hidden">
            <Icon name="menu" size={17} />
          </span>
          <span aria-hidden="true" className="btn btn-secondary btn-icon hidden lg:inline-flex">
            <Icon name="panel" size={17} />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[17px] leading-tight font-semibold tracking-[-0.025em] sm:text-[21px]">
              {t(pathTitle(pathname))}
            </h1>
            <p aria-hidden="true" className="text-meta mt-0.5 hidden sm:block">&nbsp;</p>
          </div>
          <span aria-hidden="true" className="btn btn-secondary btn-icon">
            <Icon name="bell" size={17} />
          </span>
          <span aria-hidden="true" className="btn btn-primary btn-icon">
            <Icon name="plus" size={15} />
          </span>
          <span aria-hidden="true" className="border-divider bg-panel size-[34px] flex-none rounded-full border" />
        </div>
      </header>

      <main aria-busy="true" className="screen-gutter flex-1 pt-5 pb-16 sm:pt-[30px] sm:pb-20">
        <output className="sr-only">{t("Loading…")}</output>
        <div aria-hidden="true" className="skeleton mx-auto flex w-full max-w-[1280px] flex-col gap-5">
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
            {CARDS.map((card) => (
              <div key={card} className="skeleton-block flex h-[104px] flex-col gap-3.5 p-4">
                <span className="skeleton-line w-1/2" />
                <span className="skeleton-line h-5 w-4/5" />
              </div>
            ))}
          </div>
          <div className="skeleton-block">
            {ROWS.map((row) => (
              <div key={row} className="panel-row flex items-center gap-3 last:border-b-0">
                <span className="skeleton-line size-[34px] flex-none rounded-[var(--radius-tile)]" />
                <span className="flex min-w-0 flex-1 flex-col gap-2">
                  <span className="skeleton-line w-2/5" />
                  <span className="skeleton-line h-2.5 w-3/5" />
                </span>
                <span className="skeleton-line w-20 flex-none" />
              </div>
            ))}
          </div>
        </div>
      </main>
    </>
  );
}
