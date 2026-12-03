import { etDateString } from "@/lib/game/day";
import { dailySet } from "@/lib/server/sets";

export async function GET() {
  return Response.json(dailySet(etDateString(), "daily"), {
    headers: { "Cache-Control": "no-store" },
  });
}
