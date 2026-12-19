import Link from "next/link";

import { AppScreen } from "@/components/shell/app-screen";
import { ImportWizard } from "@/components/transactions/import-wizard";
import { ScreenStack } from "@/components/ui/layout";
import { Panel, PanelNotice } from "@/components/ui/panel";
import { getTransactionComposer } from "@/lib/data/transactions";
import { PAGE_META } from "@/lib/nav";
import { titled } from "@/lib/i18n/metadata";
import { getT } from "@/lib/i18n/server";

export const generateMetadata = titled("Import a statement");

export default async function ImportPage() {
  const t = await getT();
  const { wallets, categories } = await getTransactionComposer();

  return (
    <AppScreen
      page="transactionsImport"
      title={t(PAGE_META.transactionsImport.title)}
      subtitle={t(PAGE_META.transactionsImport.subtitle)}
    >
      <ScreenStack>
        {wallets.length === 0 ? (
          <Panel>
            <PanelNotice
              action={
                <Link href="/wallets" className="btn btn-primary">{t("Create a wallet")}</Link>
              }
            >{t("A statement belongs to a wallet, and there is none yet.")}</PanelNotice>
          </Panel>
        ) : (
          <ImportWizard wallets={wallets} categories={categories} />
        )}
      </ScreenStack>
    </AppScreen>
  );
}
