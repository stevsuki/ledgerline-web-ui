
import { RoleForm } from "@/components/roles/role-form";
import { AppScreen } from "@/components/shell/app-screen";
import { defaultRoleIcon } from "@/lib/access/fields";
import { getPermissionModules } from "@/lib/data/access";
import { PAGE_META } from "@/lib/nav";
import { getT } from "@/lib/i18n/server";
import { titled } from "@/lib/i18n/metadata";

export const generateMetadata = titled("Add new role");

export default async function NewRolePage() {
  const t = await getT();
  const modules = await getPermissionModules();

  return (
    <AppScreen
      page="roleNew"
      title={t(PAGE_META.roleNew.title)}
      subtitle={t(PAGE_META.roleNew.subtitle)}
    >
      <RoleForm
        roleId={null}
        modules={modules}
        initialName=""
        initialDescription=""
        initialIcon={defaultRoleIcon(false)}
        initialGrants={{}}
        memberCount={0}
        isSystem={false}
      />
    </AppScreen>
  );
}
