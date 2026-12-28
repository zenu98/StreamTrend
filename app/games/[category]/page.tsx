import { Suspense } from "react";
import {
  getGameCategoryInfo,
  getGameLiveStats,
  getGameStats,
  getGameTopStreamers,
  getGameTopStreamersByDate,
  NON_GAME_CATEGORY_IDS,
} from "@/lib/gameStats";
import Image from "next/image";
import { GameChartTabs } from "@/components/game/GameChartTabs";
import { getAllCategories } from "@/lib/games";
import { GameTopStreamers } from "@/components/game/GameTopStreamers";
import { CurrentStatsStrip } from "@/components/shared/CurrentStatsStrip";

import { getPopularReplaysOfWeek, getReplayWeeks } from "@/lib/replays";
import { GamePopularReplays } from "@/components/game/GamePopularReplays";
import { AllTimeRecordCard } from "@/components/shared/AllTimeRecordCard";

import { LoadingChart } from "@/components/shared/LoadingChart";
import { ViewerConcentrationSection } from "@/components/shared/ViewerConcentrationSection";
import { getTodayLabel, toShortDate } from "@/lib/utils";
import type { Metadata } from "next";
import { get7DaysAllGames } from "@/lib/stats";
import { GameScoreCard } from "@/components/game/GameScoreCard";
import { getAnimeSummaries } from "@/lib/animeStats";
import { AnimeSummaryCards } from "@/components/shared/AnimeSummaryCard";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ category: string }>;
}): Promise<Metadata> {
  const { category } = await params;
  const categoryId = decodeURIComponent(category);
  const categoryInfo = await getGameCategoryInfo(categoryId);

  if (!categoryInfo) return {};

  const title = `${categoryInfo.categoryValue} 실시간 시청자 순위`;
  const description = `치지직 ${categoryInfo.categoryValue} 카테고리의 실시간 시청자 수, 방송 수, 역대 최고 기록을 확인하세요.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: categoryInfo.posterImageUrl
        ? [categoryInfo.posterImageUrl]
        : undefined,
    },
    alternates: {
      canonical: `/games/${encodeURIComponent(categoryId)}`,
    },
  };
}
export default function GameDetailPage({
  params,
}: {
  params: Promise<{ category: string }>;
}) {
  return <GameDetail paramsPromise={params} />;
}

async function GameDetail({
  paramsPromise,
}: {
  paramsPromise: Promise<{ category: string }>;
}) {
  const { category } = await paramsPromise;
  const categoryId = decodeURIComponent(category);

  // await 없이 시작만 해두고, 각 섹션이 필요한 것만 기다린다.
  // 여러 섹션이 같은 promise를 받아도 조회는 한 번만 실행된다.
  const infoPromise = getGameCategoryInfo(categoryId);
  const statsPromise = getGameStats(categoryId);
  const livePromise = getGameLiveStats(categoryId);

  return (
    <main className="p-4  mx-auto w-full  space-y-8 ">
      <Suspense fallback={<HeaderSkeleton />}>
        <GameHeader infoPromise={infoPromise} />
      </Suspense>

      <section className="flex-col space-y-4">
        {categoryId === "animation" && (
          <Suspense
            fallback={
              <div className="h-48 animate-pulse rounded-2xl bg-white/5" />
            }
          >
            <AnimeSection />
          </Suspense>
        )}
        {!NON_GAME_CATEGORY_IDS.has(categoryId) && (
          <Suspense
            fallback={
              <CardSkeleton className="h-[333px] sm:h-[209px] sm:w-[45%]" />
            }
          >
            <ScoreSection categoryId={categoryId} statsPromise={statsPromise} />
          </Suspense>
        )}
        <Suspense
          fallback={
            <CardSkeleton className="h-[109px] w-full max-w-96 md:h-[123px]" />
          }
        >
          <RecordSection statsPromise={statsPromise} />
        </Suspense>
        <Suspense
          fallback={<CardSkeleton className="h-[260px] w-full md:h-[323px]" />}
        >
          <LiveStatsSection livePromise={livePromise} />
        </Suspense>
      </section>

      <Suspense fallback={<SectionLoading />}>
        <ConcentrationSection
          statsPromise={statsPromise}
          livePromise={livePromise}
        />
      </Suspense>

      <section className="space-y-4 ">
        <h2 className="flex items-center gap-2 text-lg md:text-xl font-bold">
          <span
            className="w-1 h-5 md:h-6 rounded-full"
            style={{ background: "var(--chart-1)" }}
          />
          시청자 통계
        </h2>
        <Suspense fallback={<SectionLoading />}>
          <ChartSection
            categoryId={categoryId}
            infoPromise={infoPromise}
            statsPromise={statsPromise}
          />
        </Suspense>
      </section>

      {/* 인기 다시보기 (없는 게임도 있어서 자리를 미리 잡지 않음) */}
      <Suspense fallback={null}>
        <ReplaysSection categoryId={categoryId} />
      </Suspense>

      {/* 역대 최고 시청자 랭킹 */}
      <Suspense fallback={<SectionLoading />}>
        <TopStreamersSection categoryId={categoryId} />
      </Suspense>
    </main>
  );
}

/* ───────────── 섹션: 각자 필요한 데이터만 기다림 ───────────── */

type InfoPromise = ReturnType<typeof getGameCategoryInfo>;
type StatsPromise = ReturnType<typeof getGameStats>;
type LivePromise = ReturnType<typeof getGameLiveStats>;

async function GameHeader({ infoPromise }: { infoPromise: InfoPromise }) {
  const categoryInfo = await infoPromise;

  return (
    <div className="flex items-center gap-4 md:gap-6">
      {categoryInfo?.posterImageUrl && (
        <div className="relative aspect-[3/4] w-32 md:w-48 rounded-lg overflow-hidden shrink-0">
          <Image
            src={categoryInfo.posterImageUrl}
            alt={categoryInfo.categoryValue}
            fill
            sizes="(max-width: 768px) 64px, 96px"
            className="object-cover"
          />
        </div>
      )}
      <h1 className="flex-col text-2xl md:text-3xl font-bold">
        <p>{categoryInfo?.categoryValue}</p>
        <p className="text-xl font-normal text-muted-foreground">
          {categoryInfo?.categoryId.replace(/_/g, " ")}
        </p>
      </h1>
    </div>
  );
}

async function ScoreSection({
  categoryId,
  statsPromise,
}: {
  categoryId: string;
  statsPromise: StatsPromise;
}) {
  const [stats, weeklyGames] = await Promise.all([
    statsPromise,
    get7DaysAllGames(),
  ]);

  return (
    <GameScoreCard
      categoryId={categoryId}
      allRows={stats.allRows}
      allGames={weeklyGames.allGames}
    />
  );
}

async function RecordSection({ statsPromise }: { statsPromise: StatsPromise }) {
  const stats = await statsPromise;

  return (
    <AllTimeRecordCard
      maxViewers={stats.maxViewers}
      maxViewersDate={stats.maxViewersDate}
    />
  );
}

async function LiveStatsSection({ livePromise }: { livePromise: LivePromise }) {
  const liveStats = await livePromise;

  return (
    <CurrentStatsStrip
      currentViewers={liveStats.currentViewers}
      currentCount={liveStats.currentCount}
      viewerTier={liveStats.viewerTier}
      countTier={liveStats.countTier}
      currentMaxViewer={liveStats.currentMaxViewer}
      topLiveStreamers={liveStats.topLiveStreamers}
    />
  );
}

async function ConcentrationSection({
  statsPromise,
  livePromise,
}: {
  statsPromise: StatsPromise;
  livePromise: LivePromise;
}) {
  const [stats, liveStats] = await Promise.all([statsPromise, livePromise]);

  return (
    <section className="space-y-4">
      <ViewerConcentrationSection
        viewerPercentile={liveStats.viewerPercentile}
        countPercentile={liveStats.countPercentile}
        viewerRank={liveStats.viewerRank}
        // countRank={liveStats.countRank}
        viewerTieCount={liveStats.viewerTieCount}
        countTieCount={liveStats.countTieCount}
        totalGames={liveStats.totalGames}
        totalCountAll={liveStats.totalCountAll}
        viewerShare={liveStats.viewerShare}
        countShare={liveStats.countShare}
        currentCount={liveStats.currentCount}
        // topStreamerViewers={liveStats.currentMaxViewer?.concurrentUserCount}
        trendRows={stats.allRows.map((r) => ({
          ...r,
          date: toShortDate(r.date),
        }))}
        currentViewers={liveStats.currentViewers}
        todayLabel={getTodayLabel()}
      />
    </section>
  );
}

async function ChartSection({
  categoryId,
  infoPromise,
  statsPromise,
}: {
  categoryId: string;
  infoPromise: InfoPromise;
  statsPromise: StatsPromise;
}) {
  const [categoryInfo, stats, allCategories, topStreamersByDate] =
    await Promise.all([
      infoPromise,
      statsPromise,
      getAllCategories(),
      getGameTopStreamersByDate(categoryId),
    ]);

  return (
    <GameChartTabs
      allRows={stats.allRows}
      defaultGame={categoryInfo?.categoryValue ?? ""}
      defaultCategoryId={categoryId}
      allCategories={allCategories}
      topStreamersByDate={topStreamersByDate}
    />
  );
}

async function ReplaysSection({ categoryId }: { categoryId: string }) {
  const weeks = await getReplayWeeks(categoryId);
  if (weeks.length === 0) return null;

  // 처음엔 최근 주의 영상만. 지난 주차는 고를 때 API로 불러옴
  const latestPage = await getPopularReplaysOfWeek(
    categoryId,
    weeks[weeks.length - 1].start,
  );

  return (
    <section className="space-y-4">
      <GamePopularReplays
        categoryId={categoryId}
        weeks={weeks}
        latestPage={latestPage}
      />
    </section>
  );
}

async function TopStreamersSection({ categoryId }: { categoryId: string }) {
  const topStreamers = await getGameTopStreamers(categoryId);

  return (
    <section className="space-y-4">
      <GameTopStreamers
        topRecords={topStreamers.topRecords}
        topChannels={topStreamers.topChannels}
        categoryId={categoryId}
        defaultDisplayLimit={topStreamers.defaultDisplayLimit}
      />
    </section>
  );
}

/* ───────────── 로딩 중 자리 표시 ───────────── */

function HeaderSkeleton() {
  return (
    <div className="flex items-center gap-4 md:gap-6">
      <div className="aspect-[3/4] w-32 shrink-0 animate-pulse rounded-lg bg-white/5 md:w-48" />
      <div className="h-8 w-40 animate-pulse rounded-lg bg-white/5" />
    </div>
  );
}

function CardSkeleton({ className }: { className: string }) {
  return (
    <div className={`animate-pulse rounded-2xl bg-white/5 ${className}`} />
  );
}

function SectionLoading() {
  return (
    <div className="flex min-h-80 items-center justify-center rounded-2xl bg-white/[0.02]">
      <LoadingChart />
    </div>
  );
}

export async function AnimeSection({ compact = false }: { compact?: boolean }) {
  const summaries = await getAnimeSummaries();
  return <AnimeSummaryCards summaries={summaries} compact={compact} />;
}
