import { Icon } from "@/components/ui/icon";

/** Shape contract: 22×22 · radius 6. The role matrix cell, and a row's tick. */
export function CheckCell({
  checked,
  label,
  onToggle,
}: {
  readonly checked: boolean;
  readonly label: string;
  readonly onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      title={label}
      className="perm-cell"
      onClick={onToggle}
    >
      {checked ? <Icon name="check" size={12} /> : null}
    </button>
  );
}
