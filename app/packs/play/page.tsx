"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import DiveGame from "../../components/DiveGame";

function Play() {
  const params = useSearchParams();
  const pack = params.get("pack") ?? "";
  const dive = Number(params.get("dive") ?? "1");
  return <DiveGame key={`${pack}:${dive}`} mode="pack" packId={pack} packDive={dive} />;
}

export default function PackDive() {
  return (
    <Suspense>
      <Play />
    </Suspense>
  );
}
