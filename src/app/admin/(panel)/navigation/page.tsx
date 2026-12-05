import { NavigationManager } from "@/components/admin/navigation";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "Navigation" };

export default async function NavigationPage() {
  await requirePageUser("content.read");
  return <NavigationManager />;
}
