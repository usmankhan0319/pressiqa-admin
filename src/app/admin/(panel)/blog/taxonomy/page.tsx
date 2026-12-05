import { TaxonomyManager } from "@/components/admin/taxonomy";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "Categories & tags" };

export default async function TaxonomyPage() {
  await requirePageUser("content.read");
  return <TaxonomyManager />;
}
