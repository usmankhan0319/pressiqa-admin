import { notFound } from "next/navigation";
import { PageEditor } from "@/components/admin/content";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "Edit · Pages" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requirePageUser("content.read");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  return <PageEditor key={id} id={id} />;
}
