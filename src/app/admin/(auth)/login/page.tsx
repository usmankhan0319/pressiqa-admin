import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/auth-forms";
import { currentUser } from "@/auth/guard";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : undefined;
  // Already signed in: skip the form.
  if (await currentUser()) redirect(next && next.startsWith("/admin") && !next.startsWith("//") ? next : "/admin/");
  const notice = sp.reset === "1" ? "Your password was changed. Sign in with the new one." : sp.changed === "1" ? "Password updated. Please sign in again." : undefined;
  return <LoginForm next={next} notice={notice} />;
}
