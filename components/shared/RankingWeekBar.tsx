"use client";

import { WeekPicker } from "@/components/shared/WeekPicker";
import type { RankingWeek } from "@/lib/utils";

type Props = {
  weeks: RankingWeek[]; // 오래된 주 → 최근 주
  index: number;
  onChange: (index: number) => void;
};

// 순위 페이지용 주차 선택 줄: 선택기 + 날짜 범위 + 최신 주차로 돌아가기
export function RankingWeekBar({ weeks, index, onChange }: Props) {
  const week = weeks[index];
  const lastIndex = weeks.length - 1;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <WeekPicker weeks={weeks} index={index} onChange={onChange} />
      <p className="text-xs text-muted-foreground tabular-nums">
        {week.rangeLabel}
      </p>
      {index !== lastIndex && (
        <button
          type="button"
          onClick={() => onChange(lastIndex)}
          className="rounded-full border border-white/20 px-2.5 py-1 text-xs font-medium text-white/80 transition-colors hover:bg-white/10"
        >
          최신 주차로
        </button>
      )}
    </div>
  );
}
