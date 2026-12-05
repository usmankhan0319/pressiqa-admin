import { FaqEditor } from "@/components/admin/faqs";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "New · FAQs" };

export default async function Page() {
  await requirePageUser("content.write");
  return <FaqEditor id="new" />;
}
