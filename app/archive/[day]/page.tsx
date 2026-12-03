import type { Metadata } from "next";
import DiveGame from "../../components/DiveGame";

export const metadata: Metadata = { title: "Krillion · archive" };

export default async function ArchiveDive({ params }: PageProps<"/archive/[day]">) {
  const { day } = await params;
  return <DiveGame mode="archive" archiveDay={Number(day)} />;
}
