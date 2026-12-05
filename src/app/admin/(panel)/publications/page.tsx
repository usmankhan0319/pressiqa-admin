import { PublicationsList } from "@/components/admin/content";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "Publications" };

export default async function Page() {
  await requirePageUser("content.read");
  return <PublicationsList />;
}
