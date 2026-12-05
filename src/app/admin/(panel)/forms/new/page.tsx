import { FormEditor } from "@/components/admin/forms-builder/form-editor";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "New · Forms" };

export default async function NewFormPage() {
  await requirePageUser("forms.create");
  return <FormEditor id="new" />;
}
