import { ConfigManager } from "@/components/admin/config/config-manager";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "Configuration" };

export default async function ConfigPage() {
  await requirePageUser("settings.view");
  return <ConfigManager />;
}
