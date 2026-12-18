import Link from "next/link";

import { AuthCard } from "@/components/auth/auth-card";
import { RegisterForm } from "@/components/auth/register-form";
import { SIGN_IN_PATH } from "@/lib/auth/routes";
import { getT } from "@/lib/i18n/server";
import { titled } from "@/lib/i18n/metadata";

export const generateMetadata = titled("Create account");

export default async function RegisterPage() {
  const t = await getT();
  return (
    <AuthCard title={t("Create account")}>
      <RegisterForm />

      <Link href={SIGN_IN_PATH} className="btn btn-ghost">{t("Already have an account? Sign in")}</Link>
    </AuthCard>
  );
}
