import { AnimationPanel } from "@/components/admin/appearance";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "Animation · Appearance" };

export default async function AnimationPage() {
  await requirePageUser("theme.view");
  return <AnimationPanel />;
}
