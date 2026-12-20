"use client";

import Link from "next/link";
import { useActionState, useId, useState } from "react";

import { FormBanner } from "@/components/auth/form-feedback";
import { IconChoiceField } from "@/components/ui/icon-picker";
import { CheckCell } from "@/components/ui/check-cell";
import { Icon } from "@/components/ui/icon";
import type { IconKey } from "@/lib/icon-choice";
import { TableScroll } from "@/components/ui/layout";
import { Panel } from "@/components/ui/panel";
import { saveRoleAction } from "@/lib/access/actions";
import {
  ACCESS_FIELD,
  ROLE_DESCRIPTION_MAX_LENGTH,
  ROLE_NAME_MAX_LENGTH,
  ROLE_NAME_MIN_LENGTH,
  grantValue,
  roleIconChoices,
} from "@/lib/access/fields";
import type { PermissionModule } from "@/lib/access/menus";
import { iconNameOrBlank } from "@/lib/icon-choice";
import { IDLE_AUTH_STATE } from "@/lib/auth/form-state";
import type { GrantMap } from "@/lib/data/access";
import { cx } from "@/lib/tone";
import {
  PERMISSION_ACTIONS,
  type PermissionAction,
} from "@/types/access";
import type { Translate } from "@/lib/i18n/translate";
import { useT } from "@/lib/i18n/client";

/** The role editor. It is a client component because the matrix is live. */

type Grants = Record<string, Partial<Record<PermissionAction, boolean>>>;

/** Below `md` a module folds: its name over its ticks, each with its own caption. */
const ROW_GRID =
  "grid grid-cols-6 items-center gap-2 md:grid-cols-[minmax(0,1fr)_78px_66px_66px_66px_66px_76px]";
const CELL = "flex flex-col items-center gap-1";
const CELL_CAPTION = "text-muted text-[10px] leading-tight capitalize md:hidden";

const NEW_ROLE_IMPACT =
  "Read is granted automatically whenever you allow create, update or delete on a module.";

function toGrants(initial: GrantMap): Grants {
  const grants: Grants = {};
  for (const [menuId, row] of Object.entries(initial)) {
    grants[menuId] = { ...row };
  }
  return grants;
}

function saveLabel(t: Translate, isEdit: boolean, isPending: boolean): string {
  if (isPending) {
    return t("Saving…");
  }
  return isEdit ? t("Save role") : t("Create role");
}

export function RoleForm({
  roleId,
  modules,
  initialName,
  initialDescription,
  initialIcon,
  initialGrants,
  memberCount,
  isSystem,
}: {
  /** Null on the new-role screen; the role's UUID when editing one. */
  readonly roleId: string | null;
  readonly modules: readonly PermissionModule[];
  readonly initialName: string;
  readonly initialDescription: string;
  readonly initialIcon: IconKey;
  readonly initialGrants: GrantMap;
  readonly memberCount: number;
  /** A built-in role: the backend refuses to rename it. */
  readonly isSystem: boolean;
}) {
  const t = useT();
  const [state, formAction, isPending] = useActionState(
    saveRoleAction,
    IDLE_AUTH_STATE,
  );
  const [grants, setGrants] = useState<Grants>(() => toGrants(initialGrants));
  const formId = useId();

  const isEdit = roleId !== null;
  // On a rejected save the icon comes back with the rest of the values.
  const pickedIcon =
    iconNameOrBlank(state.values[ACCESS_FIELD.icon] ?? "") || initialIcon;

  /** Read underpins every other action, so the two move together. */
  function toggleCell(menuId: string, action: PermissionAction) {
    setGrants((previous) => {
      const row = { ...(previous[menuId] ?? {}) };
      row[action] = !row[action];

      if (action !== "read" && row[action]) {
        row.read = true;
      }

      if (action === "read" && !row.read) {
        for (const other of PERMISSION_ACTIONS) {
          if (other !== "read") {
            row[other] = false;
          }
        }
      }

      return { ...previous, [menuId]: row };
    });
  }

  function toggleRow(entry: PermissionModule) {
    setGrants((previous) => {
      const current = previous[entry.id] ?? {};
      const allOn = PERMISSION_ACTIONS.every((action) => current[action]);
      const row: Partial<Record<PermissionAction, boolean>> = {};
      for (const action of PERMISSION_ACTIONS) {
        row[action] = !allOn;
      }
      return { ...previous, [entry.id]: row };
    });
  }

  function setAll(on: boolean) {
    const next: Grants = {};
    for (const entry of modules) {
      const row: Partial<Record<PermissionAction, boolean>> = {};
      for (const action of PERMISSION_ACTIONS) {
        row[action] = on;
      }
      next[entry.id] = row;
    }
    setGrants(next);
  }

  const granted = Object.values(grants).reduce(
    (total, row) => total + Object.values(row).filter(Boolean).length,
    0,
  );
  const touched = Object.values(grants).filter((row) =>
    Object.values(row).some(Boolean),
  ).length;

  const impact = isEdit
    ? t("{memberCount} member(s) hold this role — saving changes their access immediately.", { memberCount })
    : t(NEW_ROLE_IMPACT);

  return (
    <form
      id={formId}
      action={formAction}
      className="animate-fade mx-auto flex w-full max-w-[var(--screen-max)] flex-col gap-6"
    >
      <input type="hidden" name={ACCESS_FIELD.id} value={roleId ?? ""} />

      {/* Every ticked cell, as the backend's permission rows. */}
      {modules.map((entry) =>
        PERMISSION_ACTIONS.filter((action) => grants[entry.id]?.[action])
          .map((action) => (
            <input
              key={`${entry.id}-${action}`}
              type="hidden"
              name={ACCESS_FIELD.grant}
              value={grantValue(entry.id, action)}
            />
          )),
      )}

      <nav className="text-muted flex items-center gap-2 text-note">
        <Link href="/roles" className="btn btn-ghost text-note">{t("Role management")}</Link>
        <span>/</span>
        <span className="text-text">{isEdit ? t("Edit role") : t("Add new role")}</span>
      </nav>

      {state.error ? <FormBanner tone="error" message={state.error} /> : null}

      <Panel className="panel-pad flex flex-col gap-3">
        <div className="field">
          <label htmlFor="role-name">{t("Role name")}</label>
          <input
            id="role-name"
            name={ACCESS_FIELD.name}
            className={cx(
              "input",
              state.fieldErrors[ACCESS_FIELD.name] && "input-invalid",
            )}
            placeholder={t("Input role name")}
            required
            minLength={ROLE_NAME_MIN_LENGTH}
            maxLength={ROLE_NAME_MAX_LENGTH}
            defaultValue={state.values[ACCESS_FIELD.name] ?? initialName}
            // Disabled, not read-only: a disabled input posts nothing.
            disabled={isSystem}
          />
          {state.fieldErrors[ACCESS_FIELD.name] ? (
            <p className="text-expense text-meta mt-1.5">
              {state.fieldErrors[ACCESS_FIELD.name]}
            </p>
          ) : null}
          {isSystem ? (
            <p className="text-meta text-muted mt-1.5">{t("Built-in roles keep their name; their permissions can still change.")}</p>
          ) : null}
        </div>

        {/* On a rejected save the pick is restored like every other field. */}
        <IconChoiceField
          id="role-icon"
          name={ACCESS_FIELD.icon}
          label={t("Icon")}
          note={t("Shown beside the role name in the list.")}
          choices={roleIconChoices(pickedIcon)}
          defaultValue={pickedIcon}
        />

        <div className="field">
          <label htmlFor="role-description">{t("Description")}</label>
          <textarea
            id="role-description"
            name={ACCESS_FIELD.description}
            className="input"
            rows={3}
            maxLength={ROLE_DESCRIPTION_MAX_LENGTH}
            placeholder={t("Input description")}
            defaultValue={
              state.values[ACCESS_FIELD.description] ?? initialDescription
            }
          />
        </div>
      </Panel>

      <Panel>
        <div className="panel-head flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-[1_1_9.5rem]">
            <h2 className="panel-title">{t("Menu permissions")}</h2>
            <p className="text-meta text-muted mt-0.5">
              {t("{granted} granted across {touched} of {count} modules", { granted, touched, count: modules.length })}</p>
          </div>
          <button
            type="button"
            className="btn btn-secondary text-note"
            onClick={() => setAll(true)}
          >{t("Select all menus")}</button>
          <button
            type="button"
            className="btn btn-ghost text-note"
            onClick={() => setAll(false)}
          >{t("Clear")}</button>
        </div>

        <TableScroll minWidth={760}>
          <div className={cx("column-head-access max-md:hidden", ROW_GRID)}>
            <span>{t("Menu name")}</span>
            <span className="text-center">{t("Select all")}</span>
            {PERMISSION_ACTIONS.map((action) => (
              <span key={action} className="text-center capitalize">
                {t(action)}
              </span>
            ))}
          </div>

          {modules.map((entry) => {
            const row = grants[entry.id] ?? {};
            const allOn = PERMISSION_ACTIONS.every((action) => row[action]);

            return (
              <div
                key={entry.id}
                className={cx(
                  "border-divider panel-pad-x border-b py-[11px]",
                  ROW_GRID,
                )}
              >
                <div className="flex min-w-0 items-center gap-[11px] max-md:col-span-6 max-md:pb-1">
                  <Icon name={entry.icon} size={15} className="text-muted" />
                  <span className="truncate text-[13px]">{t(entry.label)}</span>
                </div>

                <div className={CELL}>
                  <CheckCell
                    checked={allOn}
                    label={t(allOn ? "Clear all on {label}" : "Select all on {label}", {
                      label: t(entry.label),
                    })}
                    onToggle={() => toggleRow(entry)}
                  />
                  <span aria-hidden="true" className={CELL_CAPTION}>{t("All")}</span>
                </div>

                {/* Every menu offers every action. */}
                {PERMISSION_ACTIONS.map((action) => (
                  <div key={action} className={CELL}>
                    <CheckCell
                      checked={Boolean(row[action])}
                      label={`${t(action)} ${t(entry.label)}`}
                      onToggle={() => toggleCell(entry.id, action)}
                    />
                    <span aria-hidden="true" className={CELL_CAPTION}>{t(action)}</span>
                  </div>
                ))}
              </div>
            );
          })}
        </TableScroll>

        <p className="text-muted panel-pad-x flex items-start gap-2.5 py-4 text-note">
          <Icon name="shield" size={15} className="mt-0.5" />
          {impact}
        </p>
      </Panel>

      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={isPending} className="btn btn-primary">
          {saveLabel(t, isEdit, isPending)}
        </button>
        <Link href="/roles" className="btn btn-secondary">{t("Cancel")}</Link>
      </div>
    </form>
  );
}
