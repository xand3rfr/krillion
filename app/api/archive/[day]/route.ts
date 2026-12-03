import { dateForDayNumber, dayNumberFor, etDateString } from "@/lib/game/day";
import { dailySet } from "@/lib/server/sets";

export async function GET(_req: Request, ctx: RouteContext<"/api/archive/[day]">) {
  const { day } = await ctx.params;
  const n = Number(day);
  const today = dayNumberFor(etDateString());
  if (!Number.isSafeInteger(n) || n < 1 || n >= today) {
    return Response.json({ error: "That dive isn't in the archive." }, { status: 404 });
  }
  return Response.json(dailySet(dateForDayNumber(n), "archive"));
}
