// 게임/스트리머 통계 화면 전반에서 쓰는 색상 로직 모음.
// (기존엔 components/main/TrendingGame.tsx, components/game/GameScoreCard.tsx 등
//  여러 파일에 각각 따로 정의돼 있었음 — 여기로 통합)

/**
 * 시청자/방송수 비율(percentile)처럼 0~100 단일 값을 5단계로 나눠 색칠할 때 쓰는 색.
 * 게임 상세 페이지의 진행률 바, 링 차트 등에서 사용.
 */
export function getScoreRingColor(score: number): string {
  if (score >= 90) return "#00ce7a";
  if (score >= 70) return "#1bb373";
  if (score >= 50) return "#60a5fa";
  if (score >= 30) return "#f59e0b";
  if (score >= 10) return "#e24b4a";

  return "#94a3b8";
}

/**
 * 인기 점수 고리의 그라데이션 색 [시작, 끝].
 * 다른 색에서 시작해 그 구간의 대표 색(getScoreRingColor와 같은 계열)으로 끝남.
 */
export function getScoreRingGradient(score: number): [string, string] {
  if (score >= 70) return ["#f59e0b", "#1bb373"]; // 주황 → 초록
  if (score >= 50) return ["#00ce7a", "#60a5fa"]; // 초록 → 파랑
  if (score >= 30) return ["#e24b4a", "#f59e0b"]; // 빨강 → 주황
  if (score >= 10) return ["#a855f7", "#e24b4a"]; // 보라 → 빨강

  return ["#8b7fb8", "#94a3b8"]; // 보랏빛 회색 → 회색
}

/**
 * 인기 점수(totalScore) 배지의 텍스트 그라데이션 색상 (3단계).
 * ScoreBadge 등에서 사용.
 */
export function getScoreGradientColors(score: number): [string, string] {
  if (score >= 70) return ["#f59e0b", "#1bb373"];
  if (score >= 40) return ["#00ce7a", "#60a5fa"];
  return ["#e24b4a", "#f59e0b"];
}

/** 하락세/유지/상승세 3구간 공용 색상 (빨강/주황/초록) */
export const TREND_COLORS = ["#e24b4a", "#f59e0b", "#00ce7a"] as const;

export type TrendLabel = "하락세" | "유지" | "상승세";

/**
 * changeRate(전일 대비 증감률)를 3단계 추세로 분류.
 * -0.3 이하는 하락세, +0.3 이상은 상승세, 그 사이는 유지.
 */
export function getTrendSegments(changeRate?: number): {
  label: TrendLabel;
  activeIndex: 0 | 1 | 2;
} {
  const rate = changeRate ?? 0;
  if (rate <= -0.3) return { label: "하락세", activeIndex: 0 };
  if (rate >= 0.3) return { label: "상승세", activeIndex: 2 };
  return { label: "유지", activeIndex: 1 };
}
