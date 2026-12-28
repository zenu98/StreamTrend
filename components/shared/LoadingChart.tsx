import { LoadingLabel } from "./LoadingLabel";

type Props = {
  label?: string;
  className?: string;
};

// 꺾은선 경로 (viewBox 120 × 60 기준 좌표)
const LINE = "M4 46 L22 36 L38 40 L56 22 L72 28 L90 12 L116 18";
// 선 아래 영역: 선을 따라간 뒤 바닥으로 내려와 닫기
const AREA = `${LINE} L116 56 L4 56 Z`;

export function LoadingChart({ label, className = "" }: Props) {
  return (
    <div
      role="status"
      className={`flex flex-col items-center gap-3 ${className}`}
    >
      <svg
        viewBox="0 0 120 60"
        className="h-16 w-32 overflow-visible md:h-20 md:w-40"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="loading-line" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0%" style={{ stopColor: "var(--chart-2)" }} />
            <stop offset="100%" style={{ stopColor: "var(--chart-1)" }} />
          </linearGradient>
          <linearGradient id="loading-area" x1="0" x2="0" y1="0" y2="1">
            <stop
              offset="0%"
              style={{ stopColor: "var(--chart-1)", stopOpacity: 0.35 }}
            />
            <stop
              offset="100%"
              style={{ stopColor: "var(--chart-1)", stopOpacity: 0 }}
            />
          </linearGradient>
        </defs>

        {/* 배경 가로선 */}
        {[16, 32, 48].map((y) => (
          <line
            key={y}
            x1="0"
            x2="120"
            y1={y}
            y2={y}
            stroke="white"
            strokeOpacity="0.06"
          />
        ))}

        {/* 선 아래 영역 */}
        <path
          d={AREA}
          fill="url(#loading-area)"
          className="animate-chart-area motion-reduce:animate-none"
        />

        {/* 그려지는 선 */}
        <path
          d={LINE}
          pathLength={100}
          strokeDasharray="100"
          fill="none"
          stroke="url(#loading-line)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="animate-chart-draw motion-reduce:animate-none"
          style={{ filter: "drop-shadow(0 0 4px var(--chart-1))" }}
        />

        {/* 끝점 */}
        <circle
          cx="116"
          cy="18"
          r="3"
          style={{ fill: "var(--chart-1)" }}
          className="origin-center animate-chart-dot [transform-box:fill-box] motion-reduce:animate-none"
        />
      </svg>

      {/* label을 직접 넘기면 고정 문구, 없으면 시간에 따라 바뀌는 문구 */}
      {label ? (
        <p className="text-xs text-white/40">{label}</p>
      ) : (
        <LoadingLabel />
      )}
    </div>
  );
}
