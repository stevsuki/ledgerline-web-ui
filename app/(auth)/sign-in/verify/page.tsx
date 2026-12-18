import { redirect } from "next/navigation";

import { AuthCard } from "@/components/auth/auth-card";
import { TwoFactorForm } from "@/components/auth/two-factor-form";
import { signInHref } from "@/lib/auth/routes";
import { readChallenge } from "@/lib/auth/session";
import { getT } from "@/lib/i18n/server";
import { titled } from "@/lib/i18n/metadata";

export const generateMetadata = titled("Two-factor authentication");

/** Step two of a sign-in, for accounts with two-factor authentication on. */
export default async function TwoFactorPage() {
  const t = await getT();
  // Without a pending challenge there is nothing to verify: start at the password.
  if (!(await readChallenge())) {
    redirect(signInHref(undefined, "challenge-expired"));
  }

  return (
    <AuthCard
      kicker={t("Two-factor authentication")}
      title={t("Enter your code")}
      intro={t("Open your authenticator app and enter the 6-digit code for Ledgerline.")}
    >
      <TwoFactorForm />
    </AuthCard>
  );
}
