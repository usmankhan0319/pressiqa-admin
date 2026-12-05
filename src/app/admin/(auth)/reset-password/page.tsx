import { ResetForm } from "@/components/admin/auth-forms";

export const metadata = { title: "Reset password" };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  return <ResetForm token={typeof sp.token === "string" ? sp.token : undefined} />;
}
