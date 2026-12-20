import { cookies } from "next/headers";
import type { ReactNode } from "react";

import { AppChromeProvider } from "@/components/shell/app-chrome";
import { NavRail } from "@/components/shell/nav-rail";
import { PointerGlow } from "@/components/shell/pointer-glow";
import { TransactionSlideOver } from "@/components/shell/transaction-slide-over";
import { getBudgets } from "@/lib/data/budgets";
import { getTransactionComposer } from "@/lib/data/transactions";
import { SHELL_ID } from "@/lib/nav";
import { hasGroqKey } from "@/lib/receipts/groq";
import { requireProfile } from "@/lib/auth/session";
import { RAIL_COOKIE, parseRailOpen } from "@/lib/preferences";

export default async function AppLayout({
  children,
}: {
  readonly children: ReactNode;
}) {
  // The gate for the whole group.
  const { menus } = await requireProfile();

  const store = await cookies();
  const isRailOpen = parseRailOpen(store.get(RAIL_COOKIE)?.value);

  // The categories and wallets the add-transaction sheet offers, read live so
  // one added elsewhere is selectable on the very next transaction.
  // The slide-over's impact line needs to know how full each budget is.
  const [composer, budgets] = await Promise.all([
    getTransactionComposer(),
    getBudgets(),
  ]);
  const budgetWidths = Object.fromEntries(
    budgets.map((budget) => [budget.label, budget.width]),
  );

  return (
    <AppChromeProvider>
      <PointerGlow />
      <div
        id={SHELL_ID}
        data-rail={isRailOpen ? "open" : "closed"}
        // The drawer always starts shut, so the server and the first client render agree.
        data-nav="closed"
        // Below `lg` the document itself scrolls, so a phone can fold its address bar away.
        className="flex min-h-dvh lg:h-dvh lg:overflow-hidden"
      >
        <NavRail menus={menus} />
        {/* From `lg` this column scrolls. The gutter is reserved, so content growing past the fold cannot shift the page sideways. */}
        <div className="app-ground flex min-w-0 flex-1 flex-col lg:overflow-y-auto lg:[scrollbar-gutter:stable]">
          {children}
        </div>
      </div>

      <TransactionSlideOver
        categories={composer.categories}
        wallets={composer.wallets}
        frequent={composer.frequent}
        budgetWidths={budgetWidths}
        canAskAi={hasGroqKey()}
      />
    </AppChromeProvider>
  );
}
