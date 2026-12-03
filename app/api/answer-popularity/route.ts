import type { NextRequest } from "next/server";
import { isValidDateString } from "@/lib/game/day";
import { popularity } from "@/lib/server/store";

export async function GET(req: NextRequest) {
  const date = req.nextUrl.searchParams.get("date");
  if (!isValidDateString(date)) return Response.json({ error: "bad date" }, { status: 400 });
  return Response.json(
    { date, asOf: new Date().toISOString(), prompts: popularity(date) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
