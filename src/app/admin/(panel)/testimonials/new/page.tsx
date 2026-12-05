import { TestimonialEditor } from "@/components/admin/testimonials";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "New · Testimonials" };

export default async function Page() {
  await requirePageUser("content.write");
  return <TestimonialEditor id="new" />;
}
