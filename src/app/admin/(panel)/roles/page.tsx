import { RolesMatrix } from "@/components/admin/roles/roles-matrix";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "Roles & permissions" };

export default async function RolesPage() {
  await requirePageUser("roles.view");
  return <RolesMatrix />;
}
