import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SubmissionsManager } from "@/components/admin/forms-builder/submissions";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "Submissions · Forms" };

export default async function FormSubmissionsPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageUser("leads.view");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  return (
    <Suspense>
      <SubmissionsManager key={id} formId={id} />
    </Suspense>
  );
}
