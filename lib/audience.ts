import { prisma } from "@/lib/prisma";
import { cacheLife } from "next/cache";

const DAY_MS = 24 * 60 * 60 * 1000;
const DAYS = 28; // 최근 4주
const MIN_TICKS = 12; // 1시간(수집 12회) 미만 방송은 제외
const SWITCH_LIMIT = 100;
export type AudienceSwitch = {
  switchedAt: string;
  liveId: number;
  fromCategory: string;
  fromCategoryValue: string;
  fromPoster: string | null;
  toCategory: string;
  toCategoryValue: string;
  toPoster: string | null;
  beforeAvg: number;
  afterAvg: number;
  retention: number;
};

export type StreamerAudience = {
  days: number; // 데이터가 있는 날 수
  hours: number; // 계산에 쓴 방송 시간
  coreViewers: number; // 고정 시청자 (하위 10% 가중평균)
  avgViewers: number; // 평균 시청자
  coreRatio: number; // 고정 ÷ 평균 (0~1)
  switches: AudienceSwitch[];
  avgRetention: number | null; // 최근 전환들의 평균 유지율
};

export async function getStreamerAudience(
  channelId: string,
): Promise<StreamerAudience | null> {
  "use cache";
  cacheLife("dailySummary");

  const from = new Date(Date.now() - DAYS * DAY_MS);

  const [rows, switches] = await Promise.all([
    prisma.streamerDailySummary.findMany({
      where: {
        channelId,
        date: { gte: from },
        p10Viewers: { gt: 0 }, // 새 로직 적용 전 데이터(0)는 제외
        broadcastCount: { gte: MIN_TICKS },
        categoryType: { not: "SPORTS" }, // 공식 중계·watchparty 제외
      },
      select: {
        date: true,
        broadcastCount: true,
        totalViewers: true,
        p10Viewers: true,
      },
    }),
    prisma.gameSwitch.findMany({
      where: { channelId },
      orderBy: { switchedAt: "desc" },
      take: SWITCH_LIMIT,
      select: {
        switchedAt: true,
        liveId: true,
        fromCategory: true,
        fromCategoryValue: true,
        toCategory: true,
        toCategoryValue: true,
        beforeAvg: true,
        afterAvg: true,
        retention: true,
      },
    }),
  ]);

  if (rows.length === 0) return null;
  const categoryIds = [
    ...new Set(switches.flatMap((s) => [s.fromCategory, s.toCategory])),
  ];
  const categories = await prisma.category.findMany({
    where: { categoryId: { in: categoryIds } },
    select: { categoryId: true, posterImageUrl: true },
  });
  const posterMap = new Map(
    categories.map((c) => [c.categoryId, c.posterImageUrl]),
  );
  // 방송 시간(수집 횟수)으로 가중평균
  let ticks = 0;
  let totalViewers = 0;
  let coreSum = 0;
  const dates = new Set<number>();

  for (const r of rows) {
    ticks += r.broadcastCount;
    totalViewers += r.totalViewers;
    coreSum += r.p10Viewers * r.broadcastCount;
    dates.add(r.date.getTime());
  }

  const avgViewers = totalViewers / ticks;
  const coreViewers = coreSum / ticks;

  return {
    days: dates.size,
    hours: Math.round((ticks * 5) / 60),
    coreViewers: Math.round(coreViewers),
    avgViewers: Math.round(avgViewers),
    coreRatio: Math.min(1, coreViewers / avgViewers),
    switches: switches.map((s) => ({
      ...s,
      switchedAt: s.switchedAt.toISOString(),
      fromPoster: posterMap.get(s.fromCategory) ?? null,
      toPoster: posterMap.get(s.toCategory) ?? null,
    })),
    avgRetention:
      switches.length > 0
        ? switches.reduce((sum, s) => sum + s.retention, 0) / switches.length
        : null,
  };
}
