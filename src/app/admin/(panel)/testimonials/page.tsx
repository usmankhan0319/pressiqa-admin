import { TestimonialsList } from "@/components/admin/testimonials";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "Testimonials" };

export default async function Page() {
  await requirePageUser("content.read");
  return <TestimonialsList />;
}
