import { FormsList } from "@/components/admin/forms-builder/forms-list";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "Forms" };

export default async function FormsPage() {
  await requirePageUser("forms.view");
  return <FormsList />;
}
