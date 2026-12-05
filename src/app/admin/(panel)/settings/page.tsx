import { SettingsManager } from "@/components/admin/settings";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requirePageUser("settings.read");
  return <SettingsManager />;
}
