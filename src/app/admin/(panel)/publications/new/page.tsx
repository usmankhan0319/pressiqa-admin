import { PublicationEditor } from "@/components/admin/content";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "New · Publications" };

export default async function Page() {
  await requirePageUser("content.write");
  return <PublicationEditor id="new" />;
}
