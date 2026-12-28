import { prisma } from "@/lib/prisma";
import { cacheLife } from "next/cache";
import { chzzkFetch } from "@/lib/chatStats";
import { getBusinessWeekInfo, getKSTBusinessDate } from "@/lib/utils";
import { SUBCULTURE_GAME_IDS } from "./data/subculture";
import { MANUAL_REPLAYS } from "./data/manualReplays";
const CHZZK_API = "https://api.chzzk.naver.com/service";
const SUBCULTURE_IDS = new Set<string>(SUBCULTURE_GAME_IDS);
const DAY = 24 * 60 * 60 * 1000;

const TARGET_GAMES = 30; // 수집할 게임 수 (최근 7일 시청 총량 상위)
// 처음 수집할 때 여기까지 거슬러 올라감: 12월 1주차 시작 (11/30 월요일 06:00 KST)
const COLLECT_START_MS = new Date("2026-11-30T06:00:00+09:00").getTime();
const FIRST_RUN_MAX_PAGES = 60;
const OVERLAP_MS = 60 * 60 * 1000; // 지난번 지점과 1시간 겹쳐 받아 경계 누락 방지
const MAX_PAGES_PER_GAME = 20; // 게임 하나에 한 번에 최대 20페이지(400개)
const DELAY_MS = 1000;
const KEEP_PER_WEEK = 50; // 게임별·주차별 상위 50개만 보관
const REPLAY_PAGE_SIZE = 10; // 화면에서 한 번에 불러오는 개수

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* ───────────── 수집 ───────────── */

// 최근 7일 시청 총량(시청자 × 시간) 상위 게임
// 평균 시청자로 고르면 대형 스트리머가 잠깐 한 게임이 끼어서, 총량으로 고름
// 수집 대상: 서브컬처 게임 목록 (최근 7일 시청 총량이 큰 순서로 정렬)
export async function getTargetGames(): Promise<string[]> {
  const ids = [...SUBCULTURE_GAME_IDS];
  const since = new Date(Date.now() - 7 * DAY);
  const rows = await prisma.$queryRaw<{ liveCategory: string }[]>`
    SELECT "liveCategory"
    FROM "DailySummary"
    WHERE "liveCategory" = ANY(${ids}::text[]) AND "date" >= ${since}
    GROUP BY "liveCategory"
    ORDER BY SUM("totalViewers") DESC
  `;
  // 이번 주에 방송이 없던 게임도 뒤에 붙여서 빠짐없이 돌게 함
  const ordered = rows.map((r) => r.liveCategory);
  return [...ordered, ...ids.filter((id) => !ordered.includes(id))];
}

// 게임 하나의 다시보기를 최신순으로 넘기며 저장하고, 주차별 상위 KEEP_PER_WEEK개만 남김
export async function collectCategoryReplays(categoryId: string) {
  const state = await prisma.replayCollectState.findUnique({
    where: { categoryId },
  });
  const cutoff = state
    ? Number(state.lastPublishDateAt) - OVERLAP_MS
    : COLLECT_START_MS;

  const base = `${CHZZK_API}/v2/categories/GAME/${encodeURIComponent(categoryId)}/videos`;
  let url = base;
  let requests = 0;
  let saved = 0;
  let newest = state ? Number(state.lastPublishDateAt) : 0;
  const pageLimit = state ? MAX_PAGES_PER_GAME : FIRST_RUN_MAX_PAGES;

  while (requests < pageLimit) {
    const res = await chzzkFetch(url);
    requests++;
    if (!res.ok) break;

    const c = (await res.json()).content ?? {};
    const list: any[] = c.data ?? [];
    if (list.length === 0) break;

    const items = list.filter(
      (v) =>
        v.videoType === "REPLAY" &&
        v.videoNo &&
        v.duration > 0 &&
        v.publishDateAt >= cutoff &&
        v.channel?.channelId,
    );

    for (const v of items) newest = Math.max(newest, v.publishDateAt);

    if (items.length > 0) {
      // livePv는 방송 후 고정이라 이미 있는 영상은 건너뜀. 쿼리 1번으로 한꺼번에 넣음
      const r = await prisma.replayVideo.createMany({
        data: items.map((v) => {
          const publishDate = new Date(v.publishDateAt);
          return {
            videoNo: v.videoNo,
            channelId: v.channel.channelId,
            channelName: v.channel.channelName,
            videoTitle: v.videoTitle,
            thumbnailUrl: v.adult ? null : (v.thumbnailImageUrl ?? null), // 연령 제한은 썸네일 저장 안 함
            categoryId,
            categoryValue: v.videoCategoryValue ?? null,
            publishDate,
            startedAt: new Date(publishDate.getTime() - v.duration * 1000),
            durationSec: v.duration,
            livePv: v.livePv ?? 0,
            readCount: v.readCount ?? 0,
            adult: !!v.adult,
          };
        }),
        skipDuplicates: true, // 이미 있는 videoNo는 무시
      });
      saved += r.count;
    }

    // 이 페이지 마지막 영상이 기준 시각보다 오래됐으면 끝
    const oldest = list[list.length - 1].publishDateAt;
    const next = c.page?.next;
    if (oldest < cutoff || !next) break;

    url = `${base}?publishDateAt=${next.publishDateAt}&readCount=${next.readCount}`;
    await sleep(DELAY_MS);
  }

  // 주차(06:00 기준 영업일, 월요일 시작)별로 livePv 상위 KEEP_PER_WEEK개만 남기고 삭제
  // livePv는 고정값이라, 한 번 순위 밖으로 밀린 영상은 다시 들어올 수 없음
  const pruned = await prisma.$executeRaw`
    DELETE FROM "ReplayVideo"
    WHERE "categoryId" = ${categoryId}
      AND "videoNo" IN (
        SELECT "videoNo" FROM (
          SELECT "videoNo",
                 ROW_NUMBER() OVER (
                   PARTITION BY date_trunc('week', "startedAt" + INTERVAL '3 hours')
                   ORDER BY "livePv" DESC
                 ) AS rn
          FROM "ReplayVideo"
          WHERE "categoryId" = ${categoryId}
        ) t
        WHERE rn > ${KEEP_PER_WEEK}
      )
  `;

  // 어디까지 받았는지 기록
  if (newest > 0) {
    await prisma.replayCollectState.upsert({
      where: { categoryId },
      create: { categoryId, lastPublishDateAt: BigInt(newest) },
      update: { lastPublishDateAt: BigInt(newest) },
    });
  }

  return { requests, saved, pruned };
}

/* ───────────── 조회 ───────────── */

export type PopularReplay = {
  videoNo: number;
  channelName: string;
  channelImageUrl: string | null;
  videoTitle: string;
  thumbnailUrl: string | null;
  startedAt: string; // ISO
  durationSec: number;
  livePv: number;
  adult: boolean;
};

export type ReplayWeek = {
  start: string; // 그 주 월요일 "2026-12-28" (조회할 때 쓰는 값)
  year: number;
  month: number;
  weekNo: number;
  range: string; // "12.28 ~ 1.3"
};

// 영상이 있는 주차 목록 (오래된 주 → 최근 주). 영상 자체는 가져오지 않음
export async function getReplayWeeks(
  categoryId: string,
): Promise<ReplayWeek[]> {
  "use cache";
  cacheLife("statsTime");

  // 수집 대상이 아닌 게임은 예전에 저장된 영상이 DB에 남아 있어도 보여주지 않음
  if (!SUBCULTURE_IDS.has(categoryId)) return [];

  // +3시간 = KST(+9)에서 영업일 경계(06:00)를 뺀 값. 월요일 시작으로 묶음
  const rows = await prisma.$queryRaw<{ start: string }[]>`
    SELECT DISTINCT to_char(
      date_trunc('week', "startedAt" + INTERVAL '3 hours'), 'YYYY-MM-DD'
    ) AS start
    FROM "ReplayVideo"
    WHERE "categoryId" = ${categoryId}
    ORDER BY start
  `;

  return rows.map(({ start }) => {
    const info = getBusinessWeekInfo(getWeekStartDate(start));
    const [year, month, weekNo] = info.key.split("-").map(Number);
    return { start, year, month, weekNo, range: info.range };
  });
}

export type ReplayPage = { videos: PopularReplay[]; hasMore: boolean };

// 한 주의 라이브 조회수 순 영상을 offset번째부터 10개.
// weekStart는 그 주 월요일 "YYYY-MM-DD"
export async function getPopularReplaysOfWeek(
  categoryId: string,
  weekStart: string,
  offset = 0,
): Promise<ReplayPage> {
  "use cache";
  cacheLife("statsTime");

  if (!SUBCULTURE_IDS.has(categoryId)) return { videos: [], hasMore: false };

  const from = getWeekStartDate(weekStart);
  const found = await prisma.replayVideo.findMany({
    where: {
      categoryId,
      startedAt: { gte: from, lt: new Date(from.getTime() + 7 * DAY) },
    },
    // 조회수가 같을 때도 순서가 항상 같아야 페이지가 겹치지 않음
    orderBy: [{ livePv: "desc" }, { videoNo: "asc" }],
    skip: offset,
    take: REPLAY_PAGE_SIZE + 1, // 하나 더 가져와서 다음이 있는지 확인
    select: {
      videoNo: true,
      channelId: true,
      channelName: true,
      videoTitle: true,
      thumbnailUrl: true,
      startedAt: true,
      durationSec: true,
      livePv: true,
      adult: true,
    },
  });

  const rows = found.slice(0, REPLAY_PAGE_SIZE);

  // 프로필 사진은 Streamer 테이블에서 (FK 없이 channelId로 맞춤)
  const streamers = await prisma.streamer.findMany({
    where: { channelId: { in: [...new Set(rows.map((r) => r.channelId))] } },
    select: { channelId: true, channelImageUrl: true },
  });
  const imageMap = new Map(
    streamers.map((s) => [s.channelId, s.channelImageUrl]),
  );

  return {
    videos: rows.map(({ channelId, ...r }) => ({
      ...r,
      channelImageUrl: imageMap.get(channelId) ?? null,
      startedAt: r.startedAt.toISOString(),
    })),
    hasMore: found.length > REPLAY_PAGE_SIZE,
  };
}

// 한 주의 시작 시각: 월요일 06:00 KST
function getWeekStartDate(weekStart: string): Date {
  return new Date(`${weekStart}T06:00:00+09:00`);
}

// 직접 지정한 다시보기를 넣기 (이미 있으면 건너뜀)
export async function collectManualReplays() {
  const failed: { videoNo: number; reason: string }[] = [];
  if (MANUAL_REPLAYS.length === 0) return { added: 0, failed };

  const existing = new Set(
    (
      await prisma.replayVideo.findMany({
        where: { videoNo: { in: MANUAL_REPLAYS.map((m) => m.videoNo) } },
        select: { videoNo: true },
      })
    ).map((r) => r.videoNo),
  );

  let added = 0;
  for (const m of MANUAL_REPLAYS) {
    if (existing.has(m.videoNo)) continue;

    const res = await chzzkFetch(`${CHZZK_API}/v2/videos/${m.videoNo}`);
    if (!res.ok) {
      failed.push({ videoNo: m.videoNo, reason: `http ${res.status}` });
      continue;
    }
    const v = (await res.json()).content;

    if (!v?.channel?.channelId || !v.duration || !v.publishDateAt) {
      failed.push({ videoNo: m.videoNo, reason: "missing-fields" });
      continue;
    }
    if (typeof v.livePv !== "number") {
      failed.push({ videoNo: m.videoNo, reason: "no-livePv" });
      continue;
    }

    const publishDate = new Date(v.publishDateAt);
    await prisma.replayVideo.create({
      data: {
        videoNo: m.videoNo,
        channelId: v.channel.channelId,
        channelName: v.channel.channelName,
        videoTitle: v.videoTitle,
        thumbnailUrl: v.adult ? null : (v.thumbnailImageUrl ?? null),
        categoryId: m.categoryId, // 실제 카테고리 대신 지정한 게임으로 저장
        categoryValue: v.videoCategoryValue ?? null,
        publishDate,
        startedAt: new Date(publishDate.getTime() - v.duration * 1000),
        durationSec: v.duration,
        livePv: v.livePv,
        readCount: v.readCount ?? 0,
        adult: !!v.adult,
      },
    });
    added++;
    await sleep(DELAY_MS);
  }

  return { added, failed };
}
