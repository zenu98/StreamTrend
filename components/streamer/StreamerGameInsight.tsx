"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ChevronDown, Clock, Users, Trophy } from "lucide-react";
import { formatDuration } from "@/lib/utils";

export type GameInsightRow = {
  category: string;
  categoryId: string;
  count: number; // 5분 단위 방송 횟수
  avgViewers: number;
  maxViewers: number;
  posterImageUrl: string | null;
};

const SEGMENT_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];
const OTHER_COLOR = "rgba(255,255,255,0.18)";
const TOP_SEGMENTS = 5;

function Poster({ game, size }: { game: GameInsightRow; size: number }) {
  const h = Math.round((size * 4) / 3);
  return game.posterImageUrl ? (
    <Image
      src={game.posterImageUrl}
      alt={game.category}
      width={size}
      height={h}
      className="shrink-0 rounded-md object-cover"
      style={{ width: size, height: h }}
    />
  ) : (
    <div
      className="flex shrink-0 items-center justify-center rounded-md bg-white/10 text-xs text-white/50"
      style={{ width: size, height: h }}
    >
      {game.category[0]}
    </div>
  );
}

function InsightCard({
  label,
  icon,
  game,
  value,
  sub,
}: {
  label: string;
  icon: React.ReactNode;
  game: GameInsightRow;
  value: string;
  sub?: string;
}) {
  return (
    <Link
      href={`/games/${encodeURIComponent(game.categoryId)}`}
      className="flex items-center gap-4 rounded-2xl border border-white/10 bg-card p-4 transition-colors hover:border-white/25 hover:bg-white/[0.04]"
    >
      <Poster game={game} size={48} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground font-semibold">
          {icon}
          {label}
        </p>
        <p className="mt-1 truncate text-base font-bold text-white">
          {game.category}
        </p>
        <p className="mt-0.5 text-sm">
          <span className="font-semibold" style={{ color: "var(--chart-1)" }}>
            {value}
          </span>
          {sub && (
            <span className="ml-1.5 text-xs text-muted-foreground">{sub}</span>
          )}
        </p>
      </div>
    </Link>
  );
}

export function StreamerGameInsights({ games }: { games: GameInsightRow[] }) {
  const [showAll, setShowAll] = useState(false);

  const total = games.reduce((s, g) => s + g.count, 0);
  const byCount = [...games].sort((a, b) => b.count - a.count);
  const percentOf = (g: GameInsightRow) =>
    total > 0 ? Math.round((g.count / total) * 100) : 0;

  // 카드 1: 가장 많이 한 게임
  const mostPlayed = byCount[0];

  // 카드 2: 평균 시청자 1위 (잠깐 켠 게임 제외: 방송의 3% 이상, 최소 30분)
  const minCount = Math.max(6, total * 0.03);
  const eligible = games.filter((g) => g.count >= minCount);
  const mostWatched = [...(eligible.length ? eligible : games)].sort(
    (a, b) => b.avgViewers - a.avgViewers,
  )[0];

  // 카드 3: 최고 시청자 기록
  const peak = [...games].sort((a, b) => b.maxViewers - a.maxViewers)[0];

  // 비중 띠: 상위 5개 + 기타
  const top = byCount.slice(0, TOP_SEGMENTS);
  const otherCount = byCount
    .slice(TOP_SEGMENTS)
    .reduce((s, g) => s + g.count, 0);
  const segments = [
    ...top.map((g, i) => ({
      key: g.categoryId,
      label: g.category,
      count: g.count,
      color: SEGMENT_COLORS[i],
    })),
    ...(otherCount > 0
      ? [
          {
            key: "__other",
            label: "기타",
            count: otherCount,
            color: OTHER_COLOR,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-5">
      {/* 인사이트 카드 */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <InsightCard
          label="가장 많이 한 게임"
          icon={<Clock className="h-3.5 w-3.5" />}
          game={mostPlayed}
          value={`방송의 ${percentOf(mostPlayed)}%`}
          sub={formatDuration(mostPlayed.count)}
        />
        <InsightCard
          label="평균 시청자 1st"
          icon={<Users className="h-3.5 w-3.5" />}
          game={mostWatched}
          value={`평균 ${mostWatched.avgViewers.toLocaleString()}명`}
        />
        <InsightCard
          label="최고 시청자"
          icon={<Trophy className="h-3.5 w-3.5" />}
          game={peak}
          value={`최고 ${peak.maxViewers.toLocaleString()}명`}
        />
      </div>

      {/* 방송 비중 띠 */}
      <div className="space-y-2.5">
        <p className="text-sm font-medium text-muted-foreground">방송 비중</p>
        <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
          {segments.map((s) => (
            <div
              key={s.key}
              title={`${s.label} ${Math.round((s.count / total) * 100)}%`}
              style={{
                width: `${(s.count / total) * 100}%`,
                background: s.color,
              }}
            />
          ))}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
          {segments.map((s) => (
            <span key={s.key} className="flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-full"
                style={{ background: s.color }}
              />
              <span className="text-white/80">{s.label}</span>
              <span className="text-muted-foreground">
                {Math.round((s.count / total) * 100)}%
              </span>
            </span>
          ))}
        </div>
      </div>

      {/* 전체 게임 목록 (접기/펼치기) */}
      <div>
        <button
          onClick={() => setShowAll((v) => !v)}
          className="flex w-full items-center justify-center gap-1 rounded-lg border py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
        >
          {showAll ? "접기" : `전체 게임 보기 (${games.length}개)`}
          <ChevronDown
            className={`h-4 w-4 transition-transform ${showAll ? "rotate-180" : ""}`}
          />
        </button>
        {showAll && (
          <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            {byCount.map((g) => (
              <Link
                key={g.categoryId}
                href={`/games/${encodeURIComponent(g.categoryId)}`}
                className="group relative block aspect-[3/4] overflow-hidden rounded-xl bg-white/5"
              >
                {/* 배경: 게임 포스터 */}
                {g.posterImageUrl ? (
                  <Image
                    src={g.posterImageUrl}
                    alt={g.category}
                    fill
                    className="object-cover transition-transform duration-300 group-hover:scale-105"
                    sizes="(min-width: 1024px) 16vw, (min-width: 640px) 25vw, 33vw"
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-3xl font-bold text-white/20">
                    {g.category[0]}
                  </div>
                )}

                {/* 글자가 읽히도록 아래쪽 어둡게 */}
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-transparent" />

                {/* 내용 (아래쪽) */}
                <div className="absolute inset-x-0 bottom-0 space-y-1.5 p-3">
                  <p className="truncate text-xs font-medium text-white/90">
                    {g.category}
                  </p>

                  {/* 주인공: 방송 비중 + 시간 */}
                  <p className="flex items-baseline gap-1.5">
                    <span
                      className="text-2xl font-bold leading-none tabular-nums"
                      style={{ color: "var(--chart-1)" }}
                    >
                      {percentOf(g)}%
                    </span>
                    <span className="text-[11px] text-white/60">
                      {formatDuration(g.count)}
                    </span>
                  </p>

                  {/* 막대: 1등 게임을 꽉 찬 기준으로 */}
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${percentOf(g)}%`,
                        background: "var(--chart-1)",
                      }}
                    />
                  </div>

                  {/* 보조: 시청자 */}
                  <div className="space-y-0.5 text-[12px]">
                    <p className="flex items-center ">
                      <span className="text-white/60 mr-1">평균</span>
                      <span className="font-semibold tabular-nums text-white">
                        {g.avgViewers.toLocaleString()}명
                      </span>
                    </p>
                    <p className="flex items-center ">
                      <span className="text-white/60 mr-1">최고</span>
                      <span className="font-semibold tabular-nums text-white">
                        {g.maxViewers.toLocaleString()}명
                      </span>
                    </p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
