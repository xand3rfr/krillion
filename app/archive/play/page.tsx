"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import DiveGame from "../../components/DiveGame";

function Play() {
  const day = Number(useSearchParams().get("day"));
  return <DiveGame key={day} mode="archive" archiveDay={day} />;
}

export default function ArchiveDive() {
  return (
    <Suspense>
      <Play />
    </Suspense>
  );
}
