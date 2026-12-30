"use client";

import { useState } from "react";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export type WeekOption = {
  start: string; // 그 주 월요일 "2026-12-28"
  year: number;
  month: number;
  weekNo: number;
};

type Props = {
  weeks: WeekOption[]; // 오래된 주 → 최근 주
  index: number;
  onChange: (index: number) => void;
};

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

const boxBtn =
  "flex h-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-sm text-white transition-colors hover:bg-white/10 disabled:text-white/20 disabled:hover:bg-white/[0.04]";

function OptionButton({
  active,
  disabled,
  onClick,
  children,
}: {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`rounded-md px-2.5 py-1.5 text-sm transition-colors ${
        active
          ? "bg-white/15 font-semibold text-white"
          : "text-white/60 hover:bg-white/5 hover:text-white disabled:text-white/15 disabled:hover:bg-transparent"
      }`}
    >
      {children}
    </button>
  );
}

export function WeekPicker({ weeks, index, onChange }: Props) {
  const current = weeks[index];
  const [open, setOpen] = useState(false);
  // 선택 창에서 둘러보는 연/월. 주차를 누르기 전까지는 실제 선택이 바뀌지 않음
  const [view, setView] = useState({
    year: current.year,
    month: current.month,
  });

  const years = [...new Set(weeks.map((w) => w.year))]; // 2026 → 2027 순서
  const monthsOf = (year: number) =>
    new Set(weeks.filter((w) => w.year === year).map((w) => w.month));
  const viewMonths = monthsOf(view.year);

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        aria-label="이전 주"
        disabled={index === 0}
        onClick={() => onChange(index - 1)}
        className={`${boxBtn} w-9`}
      >
        <ChevronLeft className="h-4 w-4" />
      </button>

      <Popover
        open={open}
        onOpenChange={(next) => {
          // 열 때마다 지금 보고 있는 주차의 연/월에서 시작
          if (next) setView({ year: current.year, month: current.month });
          setOpen(next);
        }}
      >
        <PopoverTrigger className={`${boxBtn} gap-2 px-3 font-semibold`}>
          <CalendarDays className="h-4 w-4 text-white/40" />
          {current.year}년 {current.month}월 {current.weekNo}주차
          <ChevronDown className="h-4 w-4 text-white/40" />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)]">
          <div className="flex flex-wrap gap-1">
            {years.map((year) => (
              <OptionButton
                key={year}
                active={year === view.year}
                onClick={() =>
                  setView({ year, month: Math.max(...monthsOf(year)) })
                }
              >
                {year}년
              </OptionButton>
            ))}
          </div>
          <div className="grid grid-cols-6 gap-1 border-y border-white/10 py-2.5 [&>button]:px-0">
            {MONTHS.map((month) => (
              <OptionButton
                key={month}
                active={month === view.month}
                disabled={!viewMonths.has(month)}
                onClick={() => setView({ ...view, month })}
              >
                {month}월
              </OptionButton>
            ))}
          </div>
          <div className="flex flex-wrap gap-1">
            {weeks.map(
              (w, i) =>
                w.year === view.year &&
                w.month === view.month && (
                  <OptionButton
                    key={w.start}
                    active={i === index}
                    onClick={() => {
                      onChange(i);
                      setOpen(false);
                    }}
                  >
                    {w.weekNo}주차
                  </OptionButton>
                ),
            )}
          </div>
        </PopoverContent>
      </Popover>

      <button
        type="button"
        aria-label="다음 주"
        disabled={index === weeks.length - 1}
        onClick={() => onChange(index + 1)}
        className={`${boxBtn} w-9`}
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}
