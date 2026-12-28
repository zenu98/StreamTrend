import { afterEach, describe, expect, it, vi } from "vitest";

const { findMany, findFirst } = vi.hoisted(() => ({
  findMany: vi.fn(),
  findFirst: vi.fn(),
}));
vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { dailySummary: { findMany, findFirst } },
}));
vi.mock("@/lib/lives", () => ({ getLives: vi.fn() }));

import { getGameStats } from "@/lib/gameStats";
import { filterByDateRange, getKSTLocalDate } from "@/lib/utils";

const row = (day: string, viewers: number) => ({
  date: new Date(`${day}T00:00:00+09:00`),
  totalViewers: viewers * 10,
  broadcastCount: 50,
  snapshotCount: 10,
  maxViewers: viewers,
  peakViewers: viewers,
});

describe("getGameStats (해가 바뀔 때)", () => {
  afterEach(() => vi.useRealTimers());

  it.each([
    ["2027-01-01T12:00:00+09:00", "2026-12-25", "2026-12-31"],
    ["2027-01-03T12:00:00+09:00", "2026-12-27", "2027-01-02"],
    ["2027-01-01T03:00:00+09:00", "2026-12-24", "2026-12-30"], // 새벽은 전날로 침
  ])("%s에도 최근 7일이 작년과 이어진다", async (now, first, last) => {
    vi.useFakeTimers({ now: new Date(now) });
    findMany.mockResolvedValue([row("2026-12-27", 100), row("2026-12-30", 200)]);
    findFirst.mockResolvedValue(row("2026-08-01", 9000));

    const stats = await getGameStats("WutheringWaves");
    const week = filterByDateRange(stats.allRows, {
      from: getKSTLocalDate(-7),
      to: getKSTLocalDate(-1),
    });

    expect(week).toHaveLength(7);
    expect(week[0].date).toBe(first);
    expect(week[6].date).toBe(last);
    expect(week.find((r) => r.date === "2026-12-30")?.maxViewers).toBe(200);
    expect(stats.allRows).toHaveLength(365);

    // 차트는 1년치, 역대 최고는 기간 제한 없이
    expect(findMany.mock.lastCall![0].where.date.gte < new Date("2026-01-10")).toBe(true);
    expect(findFirst.mock.lastCall![0].where.date).toBeUndefined();
    expect(stats.maxViewers).toBe(9000);
    expect(stats.maxViewersDate).toBe("2026-08-01");
  });
});
