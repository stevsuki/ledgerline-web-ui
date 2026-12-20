import {
  EditTransactionButton,
  LogAgainButton,
} from "@/components/ui/action-button";
import { Icon } from "@/components/ui/icon";
import { IconTile, Tag } from "@/components/ui/primitives";
import { formatSignedMoney } from "@/lib/format";
import { TEXT_TONE, cx } from "@/lib/tone";
import type { LedgerItem, RecentEntry } from "@/types/ledger";

/** A ledger row in its two shapes. */

const AMOUNT_CLASS =
  "font-[family-name:var(--font-heading)] text-row font-semibold tabular-nums";

function toneFor(amount: number) {
  return {
    amount: amount > 0 ? TEXT_TONE.income : TEXT_TONE.text,
    icon: amount > 0 ? ("income" as const) : ("muted" as const),
  };
}

export function RecentTransactionRow({
  entry,
}: {
  readonly entry: RecentEntry;
}) {
  const tone = toneFor(entry.amount);

  return (
    <li className="panel-row flex items-center gap-3">
      <IconTile name={entry.categoryIcon} tone={tone.icon} />
      <div className="min-w-0 flex-1">
        <p className="text-row truncate">{entry.name}</p>
        <p className="text-meta text-muted mt-px sm:truncate">
          {entry.categoryName} · {entry.walletName}
        </p>
      </div>
      <div className="text-right">
        <p className={cx(AMOUNT_CLASS, tone.amount)}>
          {formatSignedMoney(entry.amount, entry.currency)}
        </p>
        <p className="text-muted mt-px text-[11px]">{entry.dayLabel}</p>
      </div>
    </li>
  );
}

/**
 * The ledger row, from the same live read as the one above.
 *
 * The pencil is part of the row rather than a screen of its own: an entry is
 * noticed as wrong while it is being read, and every figure in the app is
 * summed out of these, so a typo here is a typo everywhere until it is fixed.
 *
 * Below `md` the text block dissolves into the row's own grid: the name shares
 * its line with the amount, and the lines under it run on beneath the amount as
 * far as the pencil, rather than all three being cut to what the amount leaves.
 */
export function LedgerRow({ item }: { readonly item: LedgerItem }) {
  const tone = toneFor(item.amount);

  return (
    <li className="panel-row grid grid-cols-[34px_minmax(0,1fr)_auto_auto] items-center gap-x-3 md:grid-cols-[34px_1fr_140px_132px_110px_auto] md:gap-3.5">
      <span className="max-md:row-span-3">
        <IconTile name={item.categoryIcon} tone={tone.icon} />
      </span>
      <div className="max-md:contents md:min-w-0">
        <p className="text-row truncate">{item.name}</p>
        <p className="text-meta text-muted mt-px truncate max-md:col-span-2 max-md:col-start-2 max-md:row-start-2">{item.note}</p>
        <p className="text-meta text-muted mt-px truncate max-md:col-span-2 max-md:col-start-2 max-md:row-start-3 md:hidden">
          {item.categoryName} · {item.walletName}
        </p>
      </div>
      <Tag className="hidden justify-self-start md:inline-flex">
        {item.categoryName}
      </Tag>
      <span className="text-muted hidden items-center gap-[7px] text-note md:flex">
        <Icon name={item.walletIcon} size={14} />
        {item.walletName}
      </span>
      <span className={cx(AMOUNT_CLASS, tone.amount, "text-right max-md:col-span-2 max-md:col-start-3 max-md:row-start-1")}>
        {formatSignedMoney(item.amount, item.currency)}
      </span>
      <span className="flex gap-1.5 max-md:col-start-4 max-md:row-span-2 max-md:row-start-2 max-md:mt-1.5">
        {/* A phone has no room for both; the sheet's own shortcuts stand in. */}
        <span className="hidden sm:inline-flex">
          <LogAgainButton draft={item.again} name={item.name} />
        </span>
        <EditTransactionButton draft={item.draft} name={item.name} />
      </span>
    </li>
  );
}
