import { PagesList } from "@/components/admin/content";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "Pages" };

export default async function Page() {
  await requirePageUser("content.read");
  return <PagesList />;
}
