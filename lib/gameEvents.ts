import { prisma } from "@/lib/prisma";
import { cacheLife } from "next/cache";
import { GAME_EVENTS, type GameEvent } from "./data/gameEvents";

const DAY_MS = 24 * 60 * 60 * 1000;
const SNAPSHOTS_PER_DAY = 288; // 5분마다 수집 → 하루 288회
const BEFORE_DAYS = 7; // 업데이트: 이전 7일을 기준선으로 사용
const AFTER_DAYS = 30; // 기준일 이후 30일까지 표시

export type EventCurvePoint = {
  day: number; // 기준일 대비 N일차 (업데이트는 -7부터)
  viewers: number; // 그날 평균 동시 시청자
  pct: number; // 기준선 대비 %
  ma7: number; // 최근 7일 이동평균 (%)
};

export type EventCurve = {
  event: GameEvent;
  baseline: number; // 100%로 잡은 시청자 수
  points: EventCurvePoint[];
};

// "2026-12-10" → DailySummary.date와 같은 형식 (한국 날짜 00:00)
function toSummaryDate(date: string) {
  return new Date(`${date}T00:00:00+09:00`);
}

function average(values: number[]) {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

export async function getEventCurve(
  event: GameEvent,
): Promise<EventCurve | null> {
  "use cache";
  cacheLife("dailySummary");

  const day0 = toSummaryDate(event.date);
  const startDay = event.type === "update" ? -BEFORE_DAYS : 0;
  const from = new Date(day0.getTime() + startDay * DAY_MS);
  const to = new Date(day0.getTime() + AFTER_DAYS * DAY_MS);

  const [rows, latest] = await Promise.all([
    prisma.dailySummary.findMany({
      where: {
        liveCategory: event.categoryId,
        categoryType: "GAME",
        date: { gte: from, lte: to },
      },
      select: { date: true, totalViewers: true },
    }),
    // 집계가 끝난 마지막 날 (그 이후 날짜는 아직 데이터가 없는 게 정상)
    prisma.dailySummary.findFirst({
      orderBy: { date: "desc" },
      select: { date: true },
    }),
  ]);
  if (!latest) return null;

  // 날짜 → N일차로 바꿔서 합치기
  const viewersByDay = new Map<number, number>();
  for (const r of rows) {
    const day = Math.round((r.date.getTime() - day0.getTime()) / DAY_MS);
    viewersByDay.set(day, (viewersByDay.get(day) ?? 0) + r.totalViewers);
  }

  const lastDay = Math.min(
    AFTER_DAYS,
    Math.round((latest.date.getTime() - day0.getTime()) / DAY_MS),
  );

  const daily: { day: number; viewers: number }[] = [];
  for (let day = startDay; day <= lastDay; day++) {
    const total = viewersByDay.get(day) ?? 0; // 기록이 없으면 그날 방송이 없었던 것
    daily.push({ day, viewers: Math.round(total / SNAPSHOTS_PER_DAY) });
  }

  // 기준선: 출시는 0~2일차 평균, 업데이트는 직전 7일 평균
  const baseDays =
    event.type === "release"
      ? daily.filter((d) => d.day >= 0 && d.day <= 2)
      : daily.filter((d) => d.day < 0);
  const baseline = average(baseDays.map((d) => d.viewers));
  if (baseline === 0) return null;

  const points = daily.map((d, i) => {
    const window = daily.slice(Math.max(0, i - 6), i + 1);
    return {
      day: d.day,
      viewers: d.viewers,
      pct: Math.round((d.viewers / baseline) * 1000) / 10,
      ma7:
        Math.round((average(window.map((w) => w.viewers)) / baseline) * 1000) /
        10,
    };
  });

  return { event, baseline: Math.round(baseline), points };
}

export async function getAllEventCurves(): Promise<EventCurve[]> {
  const curves = await Promise.all(GAME_EVENTS.map(getEventCurve));
  return curves.filter((c): c is EventCurve => c !== null);
}
