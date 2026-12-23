import type { StreamerAudience } from "@/lib/audience";
import { GameSwitchList } from "./GameSwitchList";

function formatKST(iso: string) {
  const d = new Date(new Date(iso).getTime() + 9 * 60 * 60 * 1000);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mi = String(d.getUTCMinutes()).padStart(2, "0");
  return `${d.getUTCMonth() + 1}.${d.getUTCDate()} ${hh}:${mi}`;
}

const fmt = (n: number) => n.toLocaleString("ko-KR");

function Stat({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <div className="space-y-1">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="text-xl font-bold tabular-nums md:text-2xl">{value}</p>
      <p className="text-xs text-muted-foreground">{sub}</p>
    </div>
  );
}

export function StreamerAudienceSection({ data }: { data: StreamerAudience }) {
  const floating = Math.max(0, data.avgViewers - data.coreViewers);
  const corePct = Math.round(data.coreRatio * 100);

  return (
    <div className="space-y-4">
      <h2 className="flex items-center gap-2 text-lg font-bold md:text-xl">
        <span
          className="h-5 w-1 rounded-full md:h-6"
          style={{ background: "var(--chart-1)" }}
        />
        시청자 구성
        <span className="text-xs font-normal text-muted-foreground">추정</span>
      </h2>

      <p className="text-xs text-muted-foreground">
        최근 {data.days}일 · 방송 {data.hours}시간 기준
        {data.days < 7 && " · 데이터가 쌓이는 중이라 값이 바뀔 수 있어요"}
      </p>

      <div className="space-y-4 rounded-lg border bg-card p-4">
        <div className="grid grid-cols-3 gap-3">
          <Stat
            label="고정 시청자"
            value={fmt(data.coreViewers)}
            sub="방송 중 하위 10%"
          />
          <Stat label="유동 시청자" value={fmt(floating)} sub="평균 − 고정" />
          <Stat
            label="고정 비율"
            value={`${corePct}%`}
            sub={`평균 ${fmt(data.avgViewers)}명 중`}
          />
        </div>

        <div className="flex h-2.5 overflow-hidden rounded-full bg-white/10">
          <div style={{ width: `${corePct}%`, background: "var(--chart-2)" }} />
          <div
            style={{ width: `${100 - corePct}%`, background: "var(--chart-5)" }}
          />
        </div>
      </div>

      {data.switches.length > 0 && (
        <GameSwitchList
          switches={data.switches}
          avgRetention={data.avgRetention}
        />
      )}
    </div>
  );
}
