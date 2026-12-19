import { clockTimeOf } from "@/lib/dates";
import { getT } from "@/lib/i18n/server";

/** Read off the Jakarta clock, like every date in the app. */
function greetingAt(hour: number): string {
  if (hour >= 4 && hour < 11) {
    return "Good morning, {name}";
  }
  if (hour >= 11 && hour < 15) {
    return "Good afternoon, {name}";
  }
  if (hour >= 15 && hour < 19) {
    // English has one word for both; Indonesian tells siang from sore.
    return "Hello, {name}";
  }
  return "Good evening, {name}";
}

/** The line the app opens on. */
export async function DashboardGreeting({ fullName }: { readonly fullName: string }) {
  const t = await getT();
  const hour = Number.parseInt(clockTimeOf(new Date().toISOString()), 10);
  const name = fullName.trim().split(/\s+/)[0] ?? fullName;

  return (
    <div className="min-w-0 flex-1">
      <p className="greeting">{t(greetingAt(hour), { name })}</p>
      <p className="text-note text-muted mt-1">{t("Here is where your money stands today.")}</p>
    </div>
  );
}
