import { NextRequest } from "next/server";
import { resetChzzkFailures, ChzzkBlockedError } from "@/lib/chatStats";
import {
  collectCategoryReplays,
  collectManualReplays,
  getTargetGames,
} from "@/lib/replays";

export const maxDuration = 300;

const TIME_BUDGET_MS = 240_000; // 4분 넘으면 다음 게임 시작 안 함

export async function GET(request: NextRequest) {
  if (
    process.env.NODE_ENV === "production" &&
    request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`
  ) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  // ?category=WutheringWaves 로 특정 게임만 수집 (테스트용)
  const only = request.nextUrl.searchParams.get("category");
  const games = only ? [only] : await getTargetGames();

  resetChzzkFailures();
  const startedAt = Date.now();
  const results: {
    categoryId: string;
    status: string;
    requests?: number;
    saved?: number;
    pruned?: number;
  }[] = [];
  let blocked = false;

  for (const categoryId of games) {
    if (blocked || Date.now() - startedAt > TIME_BUDGET_MS) {
      results.push({ categoryId, status: blocked ? "aborted" : "deferred" });
      continue;
    }
    try {
      const r = await collectCategoryReplays(categoryId);
      results.push({ categoryId, status: "ok", ...r });
    } catch (e) {
      if (e instanceof ChzzkBlockedError) blocked = true;
      console.error("[replays]", categoryId, e);
      results.push({ categoryId, status: "error" });
    }
  }
  let manual: Awaited<ReturnType<typeof collectManualReplays>> | null = null;
  if (!blocked && !only) {
    try {
      manual = await collectManualReplays();
    } catch (e) {
      console.error("[replays] manual", e);
    }
  }
  return Response.json({
    blocked,
    elapsedSec: Math.round((Date.now() - startedAt) / 1000),
    totalRequests: results.reduce((s, r) => s + (r.requests ?? 0), 0),
    results,
    manual,
  });
}
