"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { AudienceSwitch } from "@/lib/audience";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

type FlowNode = { category: string; name: string; poster: string | null };
type Flow = {
  liveId: number;
  start: FlowNode;
  steps: { sw: AudienceSwitch; node: FlowNode }[];
};

// 06시 기준 영업일: 한국 시간(+9h)에서 6시간을 빼면(-6h) 새벽 방송이 전날로 들어감
function toBusinessDate(iso: string) {
  return new Date(new Date(iso).getTime() + 3 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

function formatDayLabel(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}.${d.getUTCDate()} (${WEEKDAYS[d.getUTCDay()]})`;
}

function formatTime(iso: string) {
  const d = new Date(new Date(iso).getTime() + 9 * 60 * 60 * 1000);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mi = String(d.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mi}`;
}

const fmt = (n: number) => n.toLocaleString("ko-KR");

function formatChange(ratio: number) {
  const pct = Math.round((ratio - 1) * 100);
  return `${pct > 0 ? "+" : ""}${pct}%`;
}

// 시간순 전환 기록을 이어지는 흐름으로 묶기
function buildFlows(items: AudienceSwitch[]): Flow[] {
  const flows: Flow[] = [];

  for (const s of items) {
    const last = flows[flows.length - 1];
    const lastNode = last
      ? (last.steps[last.steps.length - 1]?.node ?? last.start)
      : null;
    const to: FlowNode = {
      category: s.toCategory,
      name: s.toCategoryValue,
      poster: s.toPoster,
    };

    // 같은 방송이고, 앞 기록의 "바꾼 후 게임"이 이번 기록의 "바꾸기 전 게임"이면 이어 붙임
    if (
      last &&
      last.liveId === s.liveId &&
      lastNode?.category === s.fromCategory
    ) {
      last.steps.push({ sw: s, node: to });
    } else {
      flows.push({
        liveId: s.liveId,
        start: {
          category: s.fromCategory,
          name: s.fromCategoryValue,
          poster: s.fromPoster,
        },
        steps: [{ sw: s, node: to }],
      });
    }
  }

  return flows;
}

const navBtn =
  "rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground disabled:pointer-events-none disabled:opacity-30";

function GameNode({ node }: { node: FlowNode }) {
  return (
    <Link
      href={`/games/${encodeURIComponent(node.category)}`}
      className="group relative block h-24 w-[72px] shrink-0 overflow-hidden rounded-md md:h-36 md:w-[108px]"
    >
      {node.poster ? (
        <Image
          src={node.poster}
          alt={node.name}
          fill
          sizes="(min-width: 768px) 108px, 72px"
          className="object-cover transition-transform group-hover:scale-105"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-muted pb-6 text-lg text-muted-foreground md:text-2xl">
          {node.name[0]}
        </div>
      )}

      {/* 아래쪽 어둡게 */}
      <div className="absolute inset-0 bg-linear-to-t from-black/90 via-black/30 via-40% to-transparent to-70%" />

      {/* 제목 */}
      <span className="absolute text-center inset-x-0 bottom-0 line-clamp-2 p-1.5 text-[11px] font-semibold leading-tight text-white md:p-2 md:text-xs">
        {node.name}
      </span>
    </Link>
  );
}

function SwitchEdge({ sw }: { sw: AudienceSwitch }) {
  const diff = sw.afterAvg - sw.beforeAvg;
  return (
    // pb-5: 포스터 아래 게임 이름 높이만큼 올려서 화살표가 포스터 가운데에 오게 함
    <div className="flex w-[120px] shrink-0 flex-col items-center gap-1 px-1 md:w-[170px]">
      <span className="text-xs text-muted-foreground tabular-nums">
        {formatTime(sw.switchedAt)}
      </span>
      <div className="flex w-full items-center">
        <div className="h-px flex-1 bg-white/20" />
        <ChevronRight className="-ml-1.5 h-4 w-4 text-white/40" />
      </div>
      <span
        className={`text-sm font-semibold tabular-nums ${
          diff >= 0 ? "text-emerald-400" : "text-rose-400"
        }`}
      >
        {diff > 0 && "+"}
        {fmt(diff)}명 ({formatChange(sw.retention)})
      </span>
      <span className="text-xs font-semibold text-muted-foreground tabular-nums">
        {fmt(sw.beforeAvg)}명 → {fmt(sw.afterAvg)}명
      </span>
    </div>
  );
}

export function GameSwitchList({
  switches,
  avgRetention,
}: {
  switches: AudienceSwitch[];
  avgRetention: number | null;
}) {
  // 날짜별로 묶고, 하루 안에서는 시간순으로 흐름 만들기
  const days = useMemo(() => {
    const map = new Map<string, AudienceSwitch[]>();
    for (const s of switches) {
      const date = toBusinessDate(s.switchedAt);
      const arr = map.get(date) ?? [];
      arr.push(s);
      map.set(date, arr);
    }
    return [...map.entries()].map(([date, items]) => ({
      date,
      flows: buildFlows([...items].reverse()),
    }));
  }, [switches]);

  const [dayIdx, setDayIdx] = useState(0);
  const day = days[dayIdx];
  if (!day) return null;

  return (
    <div className="space-y-2">
      {/* 제목 줄: 왼쪽 제목, 오른쪽 날짜 이동 */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div className="flex items-baseline gap-2">
          <h3 className="text-sm font-semibold">게임 전환 기록</h3>
          {avgRetention !== null && (
            <span className="text-xs text-muted-foreground">
              평균 변화 {formatChange(avgRetention)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => setDayIdx((i) => i + 1)}
            disabled={dayIdx === days.length - 1}
            className={navBtn}
            aria-label="이전 날짜"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-24 text-center text-sm font-semibold tabular-nums">
            {formatDayLabel(day.date)}
          </span>
          <button
            onClick={() => setDayIdx((i) => i - 1)}
            disabled={dayIdx === 0}
            className={navBtn}
            aria-label="다음 날짜"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 흐름: 넘치면 가로 스크롤 */}
      <div className="overflow-x-auto rounded-lg border bg-card p-4">
        <div className="flex w-max items-center">
          {day.flows.map((flow, fi) => (
            <div key={`${flow.liveId}-${fi}`} className="flex items-center">
              {fi > 0 && (
                <span className="px-4 text-lg text-muted-foreground md:text-2xl">
                  ⋯
                </span>
              )}
              <GameNode node={flow.start} />
              {flow.steps.map(({ sw, node }) => (
                <div key={sw.switchedAt} className="flex items-center">
                  <SwitchEdge sw={sw} />
                  <GameNode node={node} />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
