import { CaseStudiesList } from "@/components/admin/content";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "Case Studies" };

export default async function Page() {
  await requirePageUser("content.read");
  return <CaseStudiesList />;
}
