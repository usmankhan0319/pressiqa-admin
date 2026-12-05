import { UsersManager, type RoleInfo } from "@/components/admin/users";
import { requirePageUser } from "@/auth/guard";
import { PERMISSIONS, ROLES } from "@/server/permissions";

export const metadata = { title: "Users" };

export default async function UsersPage() {
  await requirePageUser("users.manage");
  const roleInfo: RoleInfo[] = Object.entries(ROLES).map(([key, r]) => ({
    key,
    name: r.name,
    description: r.description,
    permissions: r.permissions.map((p) => ({ key: p, description: PERMISSIONS[p] })),
  }));
  return <UsersManager roleInfo={roleInfo} />;
}
