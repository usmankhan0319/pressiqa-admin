import { NotificationRulesManager } from "@/components/admin/crm/notification-rules";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "Notification rules" };

export default async function NotificationRulesPage() {
  await requirePageUser("settings.view");
  return <NotificationRulesManager />;
}
