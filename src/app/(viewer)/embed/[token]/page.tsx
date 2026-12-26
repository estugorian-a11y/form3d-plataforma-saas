import { SharePage } from "@/features/viewer/share-page";

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  return <SharePage token={(await params).token} embed />;
}
