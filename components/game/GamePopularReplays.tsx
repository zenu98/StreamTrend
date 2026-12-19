"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { Eye } from "lucide-react";
import { MonthWeekFilterTab } from "@/components/ui/month-week-tab";
import type { PopularReplayWeek } from "@/lib/replays";
const PREVIEW_COUNT = 10;

function formatDuration(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h}시간 ${m}분` : `${m}분`;
}

function formatDate(iso: string) {
  const kst = new Date(new Date(iso).getTime() + 9 * 60 * 60 * 1000);
  return `${kst.getUTCMonth() + 1}.${kst.getUTCDate()}`;
}

function formatCount(n: number) {
  return n >= 10000
    ? `${(n / 10000).toFixed(1).replace(/\.0$/, "")}만`
    : n.toLocaleString();
}

const navBtn =
  "flex h-9 shrink-0 items-center gap-1 rounded-lg bg-white/10 px-2.5 text-sm font-medium text-white transition-colors hover:bg-white/20 active:bg-white/25 disabled:bg-white/[0.03] disabled:text-white/20 disabled:hover:bg-white/[0.03]";

export function GamePopularReplays({ weeks }: { weeks: PopularReplayWeek[] }) {
  // 주차를 월별로 묶기 (오래된 달 → 최근 달, 각 달 안에서도 1주차 → 마지막 주차)
  const groups = useMemo(() => {
    const byMonth = new Map<
      string,
      { label: string; weeks: { label: string; week: PopularReplayWeek }[] }
    >();
    for (const w of [...weeks].reverse()) {
      const [year, month, weekNo] = w.key.split("-"); // "2026-12-3"
      const monthKey = `${year}-${month}`;
      const g = byMonth.get(monthKey) ?? { label: `${month}월`, weeks: [] };
      g.weeks.push({ label: `${weekNo}주차`, week: w });
      byMonth.set(monthKey, g);
    }
    return [...byMonth.values()];
  }, [weeks]);

  // 처음엔 가장 최근 달의 가장 최근 주차
  const [sel, setSel] = useState(() => ({
    m: groups.length - 1,
    w: (groups[groups.length - 1]?.weeks.length ?? 1) - 1,
  }));
  const [showAll, setShowAll] = useState(false);

  if (weeks.length === 0) return null;
  const week = groups[sel.m]?.weeks[sel.w]?.week ?? weeks[0];
  const visible = showAll ? week.videos : week.videos.slice(0, PREVIEW_COUNT);

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h2 className="flex items-center gap-2 text-lg md:text-xl font-bold">
          <span
            className="w-1 h-5 md:h-6 rounded-full"
            style={{ background: "var(--chart-1)" }}
          />
          인기 다시보기
        </h2>
        <p className="text-xs text-muted-foreground">
          주차별 · 라이브 당시 조회수 순
        </p>
      </div>

      {/* 월/주차 선택 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MonthWeekFilterTab
          groups={groups}
          monthIndex={sel.m}
          weekIndex={sel.w}
          onChange={(m, w) => {
            setSel({ m, w });
            setShowAll(false);
          }}
        />
        <p className="text-xs font-semibold text-muted-foreground underline underline-offset-4">
          {week.range}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-x-4 gap-y-6 min-[500px]:grid-cols-2 min-[900px]:grid-cols-3 lg:grid-cols-4">
        {visible.map((v, i) => (
          <a
            key={v.videoNo}
            href={`https://chzzk.naver.com/video/${v.videoNo}`}
            target="_blank"
            rel="noopener noreferrer"
            className="group block"
          >
            {/* 썸네일 */}
            <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-muted">
              {v.adult ? (
                <div className="flex h-full w-full items-center justify-center bg-white/[0.04]">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-red-400/70 text-sm font-bold text-red-300">
                    19
                  </span>
                </div>
              ) : (
                v.thumbnailUrl && (
                  <Image
                    src={v.thumbnailUrl}
                    alt={v.videoTitle}
                    fill
                    className="object-cover transition-transform duration-300 group-hover:scale-105"
                    sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                  />
                )
              )}
              <div className="absolute left-1.5 top-1.5 flex items-center gap-0.5">
                <span className="rounded  bg-[#4e41db] px-1.5 py-1 text-[12px] font-bold leading-none text-white">
                  {i + 1}
                </span>
                <p className="flex items-center gap-1 rounded bg-black/80 px-1.5 py-1">
                  <Eye className="h-3 w-3 text-white/90" />
                  <span className="text-[12px] font-bold leading-none tabular-nums text-white">
                    {formatCount(v.livePv)}
                  </span>
                </p>
              </div>
              <span className="absolute bottom-1.5 right-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[11px] font-medium text-white">
                {formatDuration(v.durationSec)}
              </span>
            </div>

            {/* 정보: 프로필 | 제목·채널·조회수 */}
            <div className="mt-3 flex gap-3">
              {v.channelImageUrl ? (
                <Image
                  src={v.channelImageUrl}
                  alt={v.channelName}
                  width={48}
                  height={48}
                  className="h-10 w-10 shrink-0 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-sm text-white/60">
                  {v.channelName[0]}
                </span>
              )}

              <div className="min-w-0 flex-1 ">
                <p className="truncate text-sm font-semibold text-white">
                  {v.videoTitle}
                </p>
                <p className="truncate text-[13px] font-semibold text-muted-foreground">
                  {v.channelName} · {formatDate(v.startedAt)}
                </p>
              </div>
            </div>
          </a>
        ))}
      </div>

      {week.videos.length > PREVIEW_COUNT && (
        <button
          onClick={() => setShowAll((s) => !s)}
          className="w-full rounded-lg border py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
        >
          {showAll ? "접기" : `${week.videos.length}위까지 보기`}
        </button>
      )}
    </div>
  );
}
