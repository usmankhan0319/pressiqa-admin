import { Suspense } from "react";
import { LeadsManager } from "@/components/admin/leads";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "Leads" };

export default async function LeadsPage() {
  await requirePageUser("leads.read");
  return (
    <Suspense>
      <LeadsManager />
    </Suspense>
  );
}
