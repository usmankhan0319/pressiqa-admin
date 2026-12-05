import { notFound } from "next/navigation";
import { ServiceEditor } from "@/components/admin/content";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "Edit · Services" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requirePageUser("content.read");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  return <ServiceEditor key={id} id={id} />;
}
