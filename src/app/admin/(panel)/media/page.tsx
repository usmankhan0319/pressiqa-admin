import { MediaLibrary } from "@/components/admin/media-library";
import { requirePageUser } from "@/auth/guard";

export const metadata = { title: "Media Library" };

export default async function MediaPage() {
  await requirePageUser("media.read");
  return <MediaLibrary />;
}
