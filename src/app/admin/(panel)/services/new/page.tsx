import { ServiceEditor } from "@/components/admin/content";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "New · Services" };

export default async function Page() {
  await requirePageUser("content.write");
  return <ServiceEditor id="new" />;
}
