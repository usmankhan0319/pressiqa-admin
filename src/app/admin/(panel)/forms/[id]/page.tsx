import { notFound } from "next/navigation";
import { FormEditor } from "@/components/admin/forms-builder/form-editor";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "Edit · Forms" };

export default async function EditFormPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageUser("forms.view");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  return <FormEditor key={id} id={id} />;
}
