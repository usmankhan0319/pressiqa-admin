import { AccountPage } from "@/components/admin/account";
import { requirePageUser } from "@/auth/guard";
import { PERMISSIONS } from "@/server/permissions";

export const metadata = { title: "Account" };

export default async function AccountRoute() {
  await requirePageUser("dashboard.view");
  return <AccountPage permissionDescriptions={{ ...PERMISSIONS }} />;
}
