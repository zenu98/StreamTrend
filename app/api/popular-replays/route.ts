import { getPopularReplaysOfWeek, getReplayWeeks } from "@/lib/replays";

const MAX_OFFSET = 100;

// 인기 다시보기에서 주차를 고르거나 더보기를 눌렀을 때 영상을 10개씩 내려줌
// GET /api/popular-replays?category=WutheringWaves&week=2026-12-21&offset=10
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const category = searchParams.get("category") ?? "";
  const week = searchParams.get("week") ?? "";
  const offset = Number(searchParams.get("offset") ?? "0");

  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_OFFSET) {
    return Response.json({ error: "invalid offset" }, { status: 400 });
  }

  // 실제로 있는 주차만 허용 (아무 값이나 넣어 캐시를 계속 만들지 못하게)
  const weeks = await getReplayWeeks(category);
  if (!weeks.some((w) => w.start === week)) {
    return Response.json({ error: "week not found" }, { status: 404 });
  }

  return Response.json(await getPopularReplaysOfWeek(category, week, offset));
}
