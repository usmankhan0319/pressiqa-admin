import { HeaderFooterBuilder } from "@/components/admin/appearance";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "Header & Footer · Appearance" };

export default async function HeaderFooterPage() {
  await requirePageUser("theme.view");
  return <HeaderFooterBuilder />;
}
