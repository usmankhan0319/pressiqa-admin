import { Dashboard } from "@/components/admin/dashboard";

export const metadata = { title: "Dashboard" };

/** The panel layout already enforces dashboard.view. */
export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  return <Dashboard denied={sp.denied === "1"} />;
}
