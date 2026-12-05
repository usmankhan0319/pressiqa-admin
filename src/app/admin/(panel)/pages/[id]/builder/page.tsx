import { notFound } from "next/navigation";
import { PageBuilder } from "@/components/admin/page-builder";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "Page builder · Pages" };

export default async function BuilderPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageUser("pages.view");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  return <PageBuilder key={id} pageId={id} />;
}
