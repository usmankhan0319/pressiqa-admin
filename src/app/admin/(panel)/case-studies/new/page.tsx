import { CaseStudyEditor } from "@/components/admin/content";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "New · Case Studies" };

export default async function Page() {
  await requirePageUser("content.write");
  return <CaseStudyEditor id="new" />;
}
