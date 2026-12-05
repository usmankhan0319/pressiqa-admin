import { PageEditor } from "@/components/admin/content";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "New · Pages" };

export default async function Page() {
  await requirePageUser("content.write");
  return <PageEditor id="new" />;
}
