import { prisma } from "@/lib/prisma";
import { toKSTFullDateString } from "@/lib/utils";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const games = searchParams.get("games")?.split(",") ?? [];
  const from = searchParams.get("from") ?? "";
  const to = searchParams.get("to") ?? "";

  if (!games.length || !from || !to) {
    return Response.json({ error: "missing params" }, { status: 400 });
  }

  // DB의 date는 KST 자정이므로, 받은 날짜도 KST 자정으로 해석
  const fromDate = new Date(`${from}T00:00:00+09:00`);
  const toDate = new Date(`${to}T00:00:00+09:00`);
  toDate.setUTCDate(toDate.getUTCDate() + 1);

  const rows = await prisma.dailySummary.findMany({
    where: {
      liveCategory: { in: games },
      date: { gte: fromDate, lt: toDate },
    },
    orderBy: { date: "asc" },
  });

  const gameMap = new Map<
    string,
    Map<
      string,
      {
        concurrentViewers: number;
        maxViewers: number;
        peakViewers: number;
      }
    >
  >();

  for (const row of rows) {
    const date = toKSTFullDateString(row.date);
    if (!gameMap.has(row.liveCategory)) {
      gameMap.set(row.liveCategory, new Map());
    }
    gameMap.get(row.liveCategory)!.set(date, {
      concurrentViewers:
        row.snapshotCount > 0
          ? Math.round(row.totalViewers / row.snapshotCount)
          : 0,
      maxViewers: row.maxViewers,
      peakViewers: row.peakViewers,
    });
  }

  const allDates = [
    ...new Set(rows.map((r) => toKSTFullDateString(r.date))),
  ].sort();

  const result = {
    dates: allDates,
    games: Array.from(gameMap.entries()).map(([categoryId, dateMap]) => ({
      categoryId,
      data: allDates.map((date) => ({
        date,
        concurrentViewers: dateMap.get(date)?.concurrentViewers ?? 0,
        maxViewers: dateMap.get(date)?.maxViewers ?? 0,
        peakViewers: dateMap.get(date)?.peakViewers ?? 0,
      })),
    })),
  };

  return Response.json(result);
}
