import { AdminProviders } from "@/components/admin/context";
import { AdminShell } from "@/components/admin/shell";
import { requirePageUser } from "@/auth/guard";

/** Every page in this group needs a valid session with dashboard.view; pages add their own permission checks. */
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const u = await requirePageUser("dashboard.view");
  const user = { id: u.id, name: u.name, email: u.email, role: u.role, permissions: u.permissions };
  return (
    <AdminProviders user={user}>
      <AdminShell>{children}</AdminShell>
    </AdminProviders>
  );
}
