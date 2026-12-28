"use client";

import { useState } from "react";
import Image from "next/image";
import { Eye } from "lucide-react";
import { ReplayWeekPicker } from "@/components/game/ReplayWeekPicker";
import type { ReplayPage, ReplayWeek } from "@/lib/replays";

const PAGE_SIZE = 10;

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

type Props = {
  categoryId: string;
  weeks: ReplayWeek[]; // 오래된 주 → 최근 주
  latestPage: ReplayPage; // 가장 최근 주의 첫 10개
};

type WeekState = ReplayPage & { status: "idle" | "loading" | "error" };

const EMPTY_WEEK: WeekState = { videos: [], hasMore: false, status: "loading" };

export function GamePopularReplays({ categoryId, weeks, latestPage }: Props) {
  const lastIndex = weeks.length - 1;
  const [index, setIndex] = useState(lastIndex);
  const [shown, setShown] = useState(PAGE_SIZE); // 화면에 보여줄 개수
  // 불러온 영상을 주차별로 쌓아 둠 (다시 돌아오거나 접었다 펴도 재요청 없음)
  const [loaded, setLoaded] = useState<Record<string, WeekState>>({
    [weeks[lastIndex].start]: { ...latestPage, status: "idle" },
  });

  const week = weeks[index];
  const { videos, hasMore, status } = loaded[week.start] ?? EMPTY_WEEK;
  const visible = videos.slice(0, shown);
  const canShowMore = videos.length > shown || hasMore;

  // 그 주의 영상을 offset번째부터 10개 더 불러와 뒤에 붙임
  async function load(start: string, offset: number) {
    const update = (fn: (prev: WeekState) => WeekState) =>
      setLoaded((all) => ({ ...all, [start]: fn(all[start] ?? EMPTY_WEEK) }));

    update((prev) => ({ ...prev, status: "loading" }));
    try {
      const params = new URLSearchParams({
        category: categoryId,
        week: start,
        offset: String(offset),
      });
      const res = await fetch(`/api/popular-replays?${params}`);
      if (!res.ok) throw new Error(`http ${res.status}`);
      const page: ReplayPage = await res.json();
      update((prev) => {
        // 그사이 순위가 바뀌어 같은 영상이 또 올 수 있으니 중복은 제외
        const seen = new Set(prev.videos.map((v) => v.videoNo));
        const added = page.videos.filter((v) => !seen.has(v.videoNo));
        return {
          videos: [...prev.videos, ...added],
          hasMore: page.hasMore,
          status: "idle",
        };
      });
    } catch {
      update((prev) => ({ ...prev, status: "error" }));
    }
  }

  function selectWeek(next: number) {
    setIndex(next);
    setShown(PAGE_SIZE);
    const { start } = weeks[next];
    const state = loaded[start];
    if (!state || (state.status === "error" && state.videos.length === 0)) {
      load(start, 0);
    }
  }

  function showMore() {
    // 실패 후 다시 누른 경우엔 개수를 또 늘리지 않음
    const next = status === "error" ? shown : shown + PAGE_SIZE;
    setShown(next);
    if (videos.length < next && hasMore) load(week.start, videos.length);
  }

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
        <ReplayWeekPicker weeks={weeks} index={index} onChange={selectWeek} />
        <p className="text-xs font-semibold text-muted-foreground underline underline-offset-4">
          {week.range}
        </p>
      </div>

      {status === "error" && videos.length === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-xl bg-white/[0.02] py-16 text-sm text-muted-foreground">
          <p>영상을 불러오지 못했어요</p>
          <button
            onClick={() => load(week.start, 0)}
            className="rounded-lg border px-4 py-2 font-medium hover:bg-muted/50 hover:text-foreground"
          >
            다시 시도
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-x-4 gap-y-6 min-[500px]:grid-cols-2 min-[900px]:grid-cols-3 lg:grid-cols-4">
        {status === "loading" &&
          videos.length === 0 &&
          Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="animate-pulse">
              <div className="aspect-video w-full rounded-xl bg-white/5" />
              <div className="mt-3 h-10 rounded-lg bg-white/5" />
            </div>
          ))}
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

      {videos.length > 0 && (canShowMore || shown > PAGE_SIZE) && (
        <button
          disabled={status === "loading"}
          onClick={canShowMore ? showMore : () => setShown(PAGE_SIZE)}
          className="w-full rounded-lg border py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground disabled:pointer-events-none disabled:opacity-60"
        >
          {status === "loading"
            ? "불러오는 중..."
            : status === "error"
              ? "불러오지 못했어요 · 다시 시도"
              : canShowMore
                ? "더보기"
                : "접기"}
        </button>
      )}
    </div>
  );
}
