import { notFound } from "next/navigation";
import { FaqEditor } from "@/components/admin/faqs";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "Edit · FAQs" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requirePageUser("content.read");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  return <FaqEditor key={id} id={id} />;
}
