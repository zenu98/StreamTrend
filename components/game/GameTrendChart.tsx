"use client";

import { useMemo } from "react";
import { DateRange } from "react-day-picker";
import { ChartLineLabel } from "@/components/ui/charts/chart-line-label";
import { filterByDateRange } from "@/lib/utils";

type Row = {
  date: string;
  totalViewers: number;
  concurrentViewers: number;
  broadcastCount: number;
  maxViewers: number;
  peakViewers: number;
};

type Metric = "concurrentViewers" | "maxViewers" | "peakViewers";

type Props = {
  allRows: Row[];
  dateRange: DateRange | undefined;
  metric: Metric;
  topStreamersByDate?: Record<
    string,
    {
      channelId: string;
      channelName: string;
      channelImageUrl: string | null;
      maxViewers: number;
    }[]
  >;
};

const metricLabels: Record<Metric, string> = {
  concurrentViewers: "평균 시청자",
  maxViewers: "최고 동시시청자",
  peakViewers: "최고 시청자",
};

export function GameTrendChart({
  allRows = [],
  dateRange,
  metric,
  topStreamersByDate,
}: Props) {
  const filtered = useMemo(
    () => filterByDateRange(allRows, dateRange),
    [allRows, dateRange],
  );

  return (
    <div className="space-y-4">
      {filtered.length === 0 ? (
        <p className="text-sm text-muted-foreground">데이터 없음</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <ChartLineLabel
            title={metricLabels[metric]}
            description={`날짜별 ${metricLabels[metric]}`}
            data={filtered}
            dataKey={metric}
            topStreamersByDate={topStreamersByDate}
          />
          <ChartLineLabel
            title="방송 수"
            description="날짜별 평균 방송 수"
            data={filtered}
            dataKey="broadcastCount"
          />
        </div>
      )}
    </div>
  );
}
