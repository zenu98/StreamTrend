import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  collectOneReplay,
  getTopStreamers,
  resetChzzkFailures,
  ChzzkBlockedError,
  COLLECT_POOL_SIZE,
} from "@/lib/chatStats";
import { revalidateTag } from "next/cache";
export const maxDuration = 300;

const SKIP_WITHIN_MS = 20 * 60 * 60 * 1000; // 수집했거나 새 영상 없으면 20시간 skip
const ERROR_RETRY_MS = 3 * 60 * 60 * 1000; // 에러였으면 3시간 뒤 재시도
const MAX_PER_RUN = 10; // 1회 실행당 최대 수집 인원
const TIME_BUDGET_MS = 240_000; // 4분 넘으면 다음 사람 시작 안 함

export async function GET(request: NextRequest) {
  if (
    process.env.NODE_ENV === "production" &&
    request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`
  ) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const params = request.nextUrl.searchParams;
  const limitParam = Number(params.get("limit"));
  const limit =
    Number.isFinite(limitParam) && limitParam > 0
      ? limitParam
      : COLLECT_POOL_SIZE;
  const offset = Math.max(0, Number(params.get("offset")) || 0);
  const force = params.get("force") === "1";

  const top = (await getTopStreamers(limit + offset)).slice(offset);

  // 최근에 시도한 채널 (결과와 관계없이). 에러는 더 짧게 skip해서 재시도 기회를 줌
  const now = Date.now();
  const attempts = force
    ? []
    : await prisma.chatCollectAttempt.findMany({
        where: {
          channelId: { in: top.map((s) => s.channelId) },
          attemptedAt: { gte: new Date(now - SKIP_WITHIN_MS) },
        },
      });
  const recentSet = new Set(
    attempts
      .filter(
        (a) =>
          a.result !== "error" ||
          a.attemptedAt.getTime() >= now - ERROR_RETRY_MS,
      )
      .map((a) => a.channelId),
  );

  resetChzzkFailures();
  const startedAt = Date.now();
  let attempted = 0;
  let collected = 0;
  let blocked = false;
  const results: { channelName: string; status: string; error?: string }[] = [];

  for (const s of top) {
    if (blocked) {
      results.push({ channelName: s.channelName, status: "aborted" });
      continue;
    }
    if (recentSet.has(s.channelId)) {
      results.push({ channelName: s.channelName, status: "skipped" });
      continue;
    }
    if (attempted >= MAX_PER_RUN || Date.now() - startedAt > TIME_BUDGET_MS) {
      results.push({ channelName: s.channelName, status: "deferred" });
      continue;
    }
    attempted++;

    let status: "collected" | "no-new-replay" | "error" = "error";
    let errorMsg: string | undefined;

    try {
      const ok = await collectOneReplay(s.channelId, s.channelName);
      status = ok ? "collected" : "no-new-replay";
      if (ok) collected++;
    } catch (e: any) {
      if (e instanceof ChzzkBlockedError) {
        blocked = true;
        console.error("[collect-chat] 차단 의심으로 중단");
      } else {
        console.error("[collect-chat]", s.channelName, e);
      }
      errorMsg = String(e?.cause?.code ?? e?.message ?? e);
    }

    // 차단으로 중단된 건 스트리머 탓이 아니니 기록하지 않음 (다음 실행에 바로 재시도)
    if (!blocked) {
      await prisma.chatCollectAttempt.upsert({
        where: { channelId: s.channelId },
        create: {
          channelId: s.channelId,
          attemptedAt: new Date(),
          result: status,
        },
        update: { attemptedAt: new Date(), result: status },
      });
    }

    results.push({ channelName: s.channelName, status, error: errorMsg });
  }
  if (collected > 0) revalidateTag("ranking", "dailySummary");
  return Response.json({
    collected,
    attempted,
    total: top.length,
    blocked,
    elapsedSec: Math.round((Date.now() - startedAt) / 1000),
    results,
  });
}
