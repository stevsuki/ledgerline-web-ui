"use client";

import { deleteRoleAction } from "@/lib/access/actions";
import { ACCESS_FIELD } from "@/lib/access/fields";
import { Icon } from "@/components/ui/icon";
import { useT } from "@/lib/i18n/client";

/** Deleting a role is a form posting to a Server Action, not a handler. */
export function RemoveRoleButton({
  id,
  name,
}: {
  readonly id: string;
  readonly name: string;
}) {
  const t = useT();
  return (
    <form
      action={deleteRoleAction}
      onSubmit={(event) => {
        if (!window.confirm(t("Delete the {name} role?", { name }))) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name={ACCESS_FIELD.id} value={id} />
      <button
        type="submit"
        className="btn btn-icon btn-row btn-remove"
        aria-label={t("Delete {name}", { name })}
      >
        <Icon name="x" size={14} />
      </button>
    </form>
  );
}
