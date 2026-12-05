import { BlogEditor } from "@/components/admin/content";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "New · Blog" };

export default async function Page() {
  await requirePageUser("content.write");
  return <BlogEditor id="new" />;
}
