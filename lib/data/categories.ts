import type { Category, CategoryKey } from "@/types/ledger";

/** The artboard's `CATS` map (Finance App.dc.html, lines ~1494-1503). */
export const CATEGORIES: Readonly<Record<CategoryKey, Category>> = {
  housing: { key: "housing", label: "Housing", icon: "home" },
  food: { key: "food", label: "Food & drink", icon: "cup" },
  transport: { key: "transport", label: "Transport", icon: "car" },
  subs: { key: "subs", label: "Subscriptions", icon: "monitor" },
  utilities: { key: "utilities", label: "Utilities", icon: "wifi" },
  health: { key: "health", label: "Health", icon: "heart" },
  other: { key: "other", label: "Other", icon: "bag" },
  income: { key: "income", label: "Client income", icon: "bank" },
};
