import { prisma } from "@/lib/prisma";
import { revalidateTag } from "next/cache";
import { isSportsBroadcast } from "./lives";

// 방송 시작·종료 직후 30분은 시청자가 들어오고 빠지는 구간이라 고정 시청자 계산에서 제외
const EDGE_MS = 30 * 60 * 1000;
// 게임 전환 전후 비교 구간: 최대 6회(30분), 최소 3회(15분) 수집분
const SWITCH_WINDOW = 6;
const SWITCH_MIN = 3;
// 시청자가 너무 적은 방송은 비율이 크게 튀어서 전환 기록에서 제외
const SWITCH_MIN_VIEWERS = 30;

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(p * (sorted.length - 1))];
}

function average(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

function getKSTDayBoundary(baseDate: Date, offsetDays = 0): Date {
  const kstBase = new Date(baseDate.getTime() + 9 * 60 * 60 * 1000);
  const kstDay = new Date(kstBase);
  kstDay.setUTCDate(kstDay.getUTCDate() + offsetDays);
  kstDay.setUTCHours(6, 0, 0, 0);
  return new Date(kstDay.getTime() - 9 * 60 * 60 * 1000);
}

export async function summarizeYesterday(
  targetDate?: Date,
  fromOverride?: Date,
  toOverride?: Date,
) {
  const base = targetDate ?? new Date();

  let from: Date;
  let to: Date;

  if (fromOverride && toOverride) {
    from = fromOverride;
    to = toOverride;
  } else if (targetDate) {
    from = getKSTDayBoundary(targetDate, 0);
    to = getKSTDayBoundary(targetDate, 1);
  } else {
    const kstBase = new Date(base.getTime() + 9 * 60 * 60 * 1000);
    const kstHour = kstBase.getUTCHours();
    const todayAt6UTC = getKSTDayBoundary(base, 0);
    from =
      kstHour >= 6 ? getKSTDayBoundary(base, -1) : getKSTDayBoundary(base, -2);
    to = kstHour >= 6 ? todayAt6UTC : getKSTDayBoundary(base, -1);
  }

  const summaryDate = new Date(from.getTime() + 9 * 60 * 60 * 1000);
  summaryDate.setUTCHours(0, 0, 0, 0);
  const summaryDateUTC = new Date(summaryDate.getTime() - 9 * 60 * 60 * 1000);

  const snapshots = await prisma.liveSnapshot.findMany({
    where: { collectedAt: { gte: from, lt: to } },
    select: {
      collectedAt: true,
      liveCategory: true,
      liveCategoryValue: true,
      categoryType: true,
      concurrentUserCount: true,
      channelId: true,
      channelName: true,
      channelImageUrl: true,
      liveTitle: true,
      liveId: true,
    },
  });

  if (snapshots.length === 0) {
    return { skipped: true, reason: "no-snapshots", date: summaryDateUTC };
  }

  // 카테고리별 집계
  const categoryMap = new Map<
    string,
    {
      liveCategory: string;
      liveCategoryValue: string;
      categoryType: string;
      totalViewers: number;
      count: number;
      snapsMap: Map<number, number>;
      peakViewers: number;
    }
  >();

  for (const snap of snapshots) {
    if (!snap.liveCategoryValue) continue;
    // 대회/같이보기 방송은 실제 categoryType이 GAME이어도 SPORTS로 취급
    const effectiveCategoryType = isSportsBroadcast(snap)
      ? "SPORTS"
      : snap.categoryType;
    const key = `${snap.liveCategoryValue}__${effectiveCategoryType}`;
    const prev = categoryMap.get(key) ?? {
      liveCategory: snap.liveCategory,
      liveCategoryValue: snap.liveCategoryValue,
      categoryType: effectiveCategoryType,
      totalViewers: 0,
      count: 0,
      snapsMap: new Map<number, number>(),
      peakViewers: 0,
    };
    const snapsMap = prev.snapsMap;
    const t = snap.collectedAt.getTime();
    snapsMap.set(t, (snapsMap.get(t) ?? 0) + snap.concurrentUserCount);

    categoryMap.set(key, {
      ...prev,
      totalViewers: prev.totalViewers + snap.concurrentUserCount,
      count: prev.count + 1,
      snapsMap,
      peakViewers: Math.max(prev.peakViewers, snap.concurrentUserCount),
    });
  }

  const summaries = Array.from(categoryMap.values()).map((d) => {
    const snapshotCount = d.snapsMap.size;
    const maxViewers =
      d.snapsMap.size > 0 ? Math.max(...d.snapsMap.values()) : 0;

    return {
      date: summaryDateUTC,
      categoryType: d.categoryType,
      liveCategory: d.liveCategory,
      liveCategoryValue: d.liveCategoryValue,
      totalViewers: d.totalViewers,
      broadcastCount: d.count,
      snapshotCount,
      avgViewers: Math.round(d.totalViewers / d.count),
      maxViewers,
      peakViewers: d.peakViewers,
    };
  });

  // 방송(liveId) 단위로 묶기: 시작·종료 30분 판정과 게임 전환 감지에 사용
  type Snap = (typeof snapshots)[number];
  const sessions = new Map<string, Snap[]>();
  for (const snap of snapshots) {
    const k = `${snap.channelId}__${snap.liveId}`;
    const arr = sessions.get(k) ?? [];
    arr.push(snap);
    sessions.set(k, arr);
  }

  const edgeSnaps = new Set<Snap>();
  for (const arr of sessions.values()) {
    arr.sort((a, b) => a.collectedAt.getTime() - b.collectedAt.getTime());
    const start = arr[0].collectedAt.getTime();
    const end = arr[arr.length - 1].collectedAt.getTime();
    for (const s of arr) {
      const t = s.collectedAt.getTime();
      if (t - start < EDGE_MS || end - t < EDGE_MS) edgeSnaps.add(s);
    }
  }

  // 스트리머별 집계
  const streamerMap = new Map<
    string,
    {
      channelId: string;
      channelName: string;
      channelImageUrl: string | null;
      liveCategory: string;
      liveCategoryValue: string;
      categoryType: string;
      maxViewers: number;
      totalViewers: number;
      count: number;
      titleCount: Map<string, number>;
      samples: number[]; // 전체 수집값
      coreSamples: number[]; // 시작·종료 30분을 뺀 수집값
    }
  >();

  for (const snap of snapshots) {
    if (!snap.liveCategoryValue) continue;
    const effectiveCategoryType = isSportsBroadcast(snap)
      ? "SPORTS"
      : snap.categoryType;
    const key = `${snap.channelId}__${snap.liveCategory}__${effectiveCategoryType}`;
    const prev = streamerMap.get(key) ?? {
      channelId: snap.channelId,
      channelName: snap.channelName,
      channelImageUrl: snap.channelImageUrl ?? null,
      liveCategory: snap.liveCategory,
      liveCategoryValue: snap.liveCategoryValue,
      categoryType: effectiveCategoryType,
      maxViewers: 0,
      totalViewers: 0,
      count: 0,
      titleCount: new Map<string, number>(),
      samples: [],
      coreSamples: [],
    };
    prev.samples.push(snap.concurrentUserCount);
    if (!edgeSnaps.has(snap)) prev.coreSamples.push(snap.concurrentUserCount);
    const titleCount = prev.titleCount;
    titleCount.set(snap.liveTitle, (titleCount.get(snap.liveTitle) ?? 0) + 1);

    streamerMap.set(key, {
      ...prev,
      maxViewers: Math.max(prev.maxViewers, snap.concurrentUserCount),
      totalViewers: prev.totalViewers + snap.concurrentUserCount,
      count: prev.count + 1,
      titleCount,
    });
  }

  const streamerSummaries = Array.from(streamerMap.values()).map((d) => {
    const liveTitle =
      [...d.titleCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
    // 짧은 방송이라 가운데 구간이 거의 없으면 전체 값으로 계산
    const base = d.coreSamples.length >= 3 ? d.coreSamples : d.samples;

    return {
      date: summaryDateUTC,
      categoryType: d.categoryType,
      channelId: d.channelId,
      channelName: d.channelName,
      channelImageUrl: d.channelImageUrl,
      liveCategory: d.liveCategory,
      liveCategoryValue: d.liveCategoryValue,
      totalViewers: d.totalViewers,
      maxViewers: d.maxViewers,
      broadcastCount: d.count,
      avgViewers: Math.round(d.totalViewers / d.count),
      liveTitle,
      p10Viewers: percentile(base, 0.1),
      medianViewers: percentile(base, 0.5),
    };
  });

  // 게임 전환 기록: 같은 방송 안에서 게임이 바뀐 지점의 전후 평균 비교
  const gameSwitches: {
    date: Date;
    channelId: string;
    channelName: string;
    liveId: number;
    switchedAt: Date;
    fromCategory: string;
    fromCategoryValue: string;
    toCategory: string;
    toCategoryValue: string;
    beforeAvg: number;
    afterAvg: number;
    retention: number;
  }[] = [];

  for (const arr of sessions.values()) {
    // 같은 게임이 이어지는 구간으로 나누기 (arr는 위에서 시간순 정렬됨)
    const runs: Snap[][] = [];
    for (const s of arr) {
      const last = runs[runs.length - 1];
      if (last && last[0].liveCategory === s.liveCategory) last.push(s);
      else runs.push([s]);
    }

    for (let i = 1; i < runs.length; i++) {
      const prevRun = runs[i - 1];
      const nextRun = runs[i];
      const from = prevRun[0];
      const to = nextRun[0];
      if (!from.liveCategoryValue || !to.liveCategoryValue) continue;
      if (isSportsBroadcast(from) || isSportsBroadcast(to)) continue;

      // 잠깐 다른 카테고리를 거친 경우(15분 미만)는 전환으로 보지 않음
      const before = prevRun.slice(-SWITCH_WINDOW);
      const after = nextRun.slice(0, SWITCH_WINDOW);
      if (before.length < SWITCH_MIN || after.length < SWITCH_MIN) continue;

      const beforeAvg = average(before.map((s) => s.concurrentUserCount));
      const afterAvg = average(after.map((s) => s.concurrentUserCount));
      if (beforeAvg < SWITCH_MIN_VIEWERS) continue;

      gameSwitches.push({
        date: summaryDateUTC,
        channelId: to.channelId,
        channelName: to.channelName,
        liveId: to.liveId,
        switchedAt: to.collectedAt,
        fromCategory: from.liveCategory,
        fromCategoryValue: from.liveCategoryValue,
        toCategory: to.liveCategory,
        toCategoryValue: to.liveCategoryValue,
        beforeAvg: Math.round(beforeAvg),
        afterAvg: Math.round(afterAvg),
        retention: Math.round((afterAvg / beforeAvg) * 1000) / 1000,
      });
    }
  }

  await prisma.$transaction(
    [
      prisma.dailySummary.createMany({ data: summaries, skipDuplicates: true }),
      prisma.streamerDailySummary.createMany({
        data: streamerSummaries,
        skipDuplicates: true,
      }),
      prisma.gameSwitch.createMany({
        data: gameSwitches,
        skipDuplicates: true,
      }),
      prisma.liveSnapshot.deleteMany({
        where: { collectedAt: { gte: from, lt: to } },
      }),
    ],
    { timeout: 60000 },
  );
  revalidateTag("broadcast-rank", "broadcastRank");
  revalidateTag("ranking", { expire: 0 }); // 06:00 집계 직후 랭킹 캐시 즉시 만료
  return {
    success: true,
    date: summaryDateUTC,
    range: { from, to },
    totalCount: summaries.length,
    streamerCount: streamerSummaries.length,
    switchCount: gameSwitches.length,
  };
}
