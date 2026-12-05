import { notFound } from "next/navigation";
import { TestimonialEditor } from "@/components/admin/testimonials";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "Edit · Testimonials" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requirePageUser("content.read");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  return <TestimonialEditor key={id} id={id} />;
}
