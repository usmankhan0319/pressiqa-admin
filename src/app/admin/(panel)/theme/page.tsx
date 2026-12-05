import { ThemeStudio } from "@/components/admin/theme-studio";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "Theme Studio" };

export default async function ThemePage() {
  await requirePageUser("theme.view");
  return <ThemeStudio />;
}
