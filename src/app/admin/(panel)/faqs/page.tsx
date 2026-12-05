import { FaqsList } from "@/components/admin/faqs";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "FAQs" };

export default async function Page() {
  await requirePageUser("content.read");
  return <FaqsList />;
}
