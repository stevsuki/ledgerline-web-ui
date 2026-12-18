import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { AuthCard } from "@/components/auth/auth-card";
import { NewPasswordForm } from "@/components/auth/new-password-form";
import { ResetRequestForm } from "@/components/auth/reset-request-form";
import { OTP_VALIDITY_LABEL } from "@/lib/auth/fields";
import {
  RESET_STEPS,
  RESET_STEP_PARAM,
  SIGN_IN_PATH,
  resetStepHref,
} from "@/lib/auth/routes";
import { readResetGrant } from "@/lib/auth/session";
import { readOption } from "@/lib/search-params";
import { getT } from "@/lib/i18n/server";
import { titled } from "@/lib/i18n/metadata";

export const generateMetadata = titled("Reset password");

async function BackToSignIn() {
  const t = await getT();
  return (
    <Link href={SIGN_IN_PATH} className="btn btn-ghost">{t("Back to sign in")}</Link>
  );
}

async function RequestStep() {
  const t = await getT();
  return (
    <AuthCard
      kicker={t("Step 1 of 2")}
      title={t("Reset password")}
      intro={t("Enter the email on your account, then the OTP we send to it. The code is valid for {validity}.", { validity: t(OTP_VALIDITY_LABEL) })}
    >
      <ResetRequestForm />
      <BackToSignIn />
    </AuthCard>
  );
}

async function ResetStep() {
  const t = await getT();
  return (
    <AuthCard
      kicker={t("Step 2 of 2")}
      title={t("New password")}
      intro={t("Pick a password you have not used on this account before.")}
    >
      <NewPasswordForm />
      <BackToSignIn />
    </AuthCard>
  );
}

const STEP_VIEWS: Record<(typeof RESET_STEPS)[number], () => ReactNode> = {
  request: RequestStep,
  reset: ResetStep,
};

export default async function ResetPasswordPage(
  props: Readonly<PageProps<"/reset-password">>,
) {
  const params = await props.searchParams;
  const step = readOption(params, RESET_STEP_PARAM, RESET_STEPS);

  // The second leg only exists while the OTP grant does.
  if (step === "reset" && !(await readResetGrant())) {
    redirect(resetStepHref("request"));
  }

  const StepView = STEP_VIEWS[step];
  return <StepView />;
}
