import { ServicesList } from "@/components/admin/content";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "Services" };

export default async function Page() {
  await requirePageUser("content.read");
  return <ServicesList />;
}
