import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { RoleForm } from "@/components/roles/role-form";
import { AppScreen } from "@/components/shell/app-screen";
import {
  getPermissionModules,
  getRole,
  toGrantMap,
} from "@/lib/data/access";
import { PAGE_META } from "@/lib/nav";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(
  props: Readonly<PageProps<"/roles/[roleId]">>,
): Promise<Metadata> {
  const t = await getT();
  const { roleId } = await props.params;
  const role = await getRole(roleId);
  return { title: role ? t("Edit {name}", { name: role.name }) : t("Role not found") };
}

export default async function EditRolePage(
  props: Readonly<PageProps<"/roles/[roleId]">>,
) {
  const t = await getT();
  const { roleId } = await props.params;
  const [role, modules] = await Promise.all([
    getRole(roleId),
    getPermissionModules(),
  ]);

  if (!role) {
    notFound();
  }

  return (
    <AppScreen
      page="roleEdit"
      title={t(PAGE_META.roleEdit.title)}
      subtitle={t(PAGE_META.roleEdit.subtitle)}
    >
      <RoleForm
        roleId={role.id}
        modules={modules}
        initialName={role.name}
        initialDescription={role.description}
        initialIcon={role.icon}
        initialGrants={toGrantMap(role)}
        memberCount={role.userCount}
        isSystem={role.isSystem}
      />
    </AppScreen>
  );
}
