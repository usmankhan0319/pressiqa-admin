import { AuditLogView } from "@/components/admin/audit";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "Audit log" };

export default async function AuditPage() {
  await requirePageUser("audit.read");
  return <AuditLogView />;
}
