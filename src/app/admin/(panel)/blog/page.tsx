import { BlogList } from "@/components/admin/content";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "Blog" };

export default async function Page() {
  await requirePageUser("content.read");
  return <BlogList />;
}
