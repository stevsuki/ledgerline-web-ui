"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { ViewTransition } from "react";

import { Icon } from "@/components/ui/icon";
import { pathHue } from "@/lib/hue";
import type { IconKey } from "@/lib/icon-choice";
import { cx } from "@/lib/tone";
import { useT } from "@/lib/i18n/client";

/** A screen is read from the API before it shows; until then, the link says so. */
function PendingDot() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden="true"
      className={cx("rail-label rail-pending", pending && "rail-pending-on")}
    />
  );
}

/** The one part of the rail that has to know where the browser is. */
export function NavLink({
  href,
  label,
  icon,
  isPreview = false,
}: {
  readonly href: string;
  readonly label: string;
  readonly icon: IconKey;
  /** Marks a screen still served from the design fixture. */
  readonly isPreview?: boolean;
}) {
  const t = useT();
  const pathname = usePathname();
  const isCurrent = pathname === href || pathname.startsWith(`${href}/`);

  return (
    <Link
      href={href}
      title={label}
      aria-current={isCurrent ? "page" : undefined}
      className="rail-item"
      style={pathHue(href)}
    >
      {/* One highlight for the whole rail: it travels to whichever link is current. */}
      {isCurrent ? (
        <ViewTransition name="rail-active" share="rail-slide" default="none">
          <span aria-hidden="true" className="rail-active" />
        </ViewTransition>
      ) : null}
      <span className="rail-icon">
        <Icon name={icon} size={17} />
      </span>
      <span className="rail-label overflow-hidden whitespace-nowrap">
        {label}
      </span>
      {isPreview ? (
        <span className="rail-label tag tag-neutral ml-auto flex-none px-2 py-0.5 text-[9.5px] tracking-[0.08em] uppercase">{t("Preview")}</span>
      ) : null}
      <PendingDot />
    </Link>
  );
}
