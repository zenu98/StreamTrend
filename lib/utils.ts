import { format } from "date-fns";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// 연도까지 포함한 KST 날짜 "YYYY-MM-DD". 날짜를 비교하거나 정렬할 땐 이걸 쓴다.
// ("MM-DD"는 해가 바뀌면 "12-27" > "01-02"가 되어 순서가 틀어짐)
export function toKSTFullDateString(date: Date): string {
  return new Date(date.getTime() + 9 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

// 화면 표시용: "YYYY-MM-DD" → "MM-DD"
export function toShortDate(date: string): string {
  return date.slice(5);
}

// 달력에서 고른 기간(from~to, 양 끝 포함)에 드는 행만 남김. row.date는 "YYYY-MM-DD"
export function filterByDateRange<T extends { date: string }>(
  rows: T[],
  range: { from?: Date; to?: Date } | undefined,
): T[] {
  if (!range?.from || !range?.to) return rows;
  const from = format(range.from, "yyyy-MM-dd");
  const to = format(range.to, "yyyy-MM-dd");
  return rows.filter((r) => r.date >= from && r.date <= to);
}

export function toKSTDateString(date: Date): string {
  return new Date(date.getTime() + 9 * 60 * 60 * 1000)
    .toISOString()
    .slice(5, 10);
}

export function formatDuration(tickCount: number, intervalMinutes = 5): string {
  const totalMinutes = tickCount * intervalMinutes;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}분`;
  if (minutes === 0) return `${hours}시간`;
  return `${hours}시간 ${minutes}분`;
}

export function formatKoreanDate(dateStr: string): string {
  const [mm, dd] = dateStr.split("-");
  const m = parseInt(mm, 10);
  const d = parseInt(dd, 10);
  return Number.isFinite(m) && Number.isFinite(d) ? `${m}월 ${d}일` : dateStr;
}
export function toKSTDateFullString(date: Date): string {
  return new Date(date.getTime() + 9 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10); // "2026-08-03"
}

// 00:00 ~ 06:00시에도 날짜가 넘어가지 않도록 하는 함수
export function getKSTBusinessDate(now: Date = new Date()): Date {
  const kstNow = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  if (kstNow.getUTCHours() < 6) {
    kstNow.setUTCDate(kstNow.getUTCDate() - 1);
  }
  return kstNow;
}

export function getTodayLabel(): string {
  return getKSTBusinessDate().toISOString().slice(5, 10);
}

export function getKSTDateString(
  offsetDays = 0,
  now: Date = new Date(),
): string {
  const businessDate = getKSTBusinessDate(now);
  businessDate.setUTCDate(businessDate.getUTCDate() + offsetDays);
  return businessDate.toISOString().slice(0, 10);
}

// KST 영업일 기준 날짜를, 사용자 브라우저 시간대와 무관하게 "그 달력 날짜 그대로"
// 표현하는 진짜 로컬 Date 객체로 반환. react-day-picker/date-fns처럼 로컬 시간
// getter를 쓰는 라이브러리에 넘길 땐 반드시 이걸 써야 함 — getKSTBusinessDate()가
// 반환하는 Date를 그대로 넘기면, 그 Date의 "UTC 시각"이 KST 값이라 로컬 getter로
// 읽으면 사용자 시간대에 따라 엉뚱한 날짜로 보일 수 있음.
export function getKSTLocalDate(offsetDays = 0, now: Date = new Date()): Date {
  const ymd = getKSTDateString(offsetDays, now);
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d);
}

// lib/utils.ts에 추가

const RANKING_DATA_START_YEAR = 2026;
const RANKING_DATA_START_MONTH = 7; // 7월부터 집계 시작

export type MonthWeekOption = {
  label: string; // "1주차"
  from: Date;
  to: Date;
};

export type MonthGroup = {
  label: string; // "7월"
  year: number;
  month: number; // 1~12
  weeks: MonthWeekOption[];
};

// lib/utils.ts

function kstDateToUTCBoundary(kstDate: Date): Date {
  const d = new Date(kstDate);
  d.setUTCHours(6, 0, 0, 0);
  return new Date(d.getTime() - 9 * 60 * 60 * 1000);
}

// 주어진 날짜가 속한 주의 월요일을 반환 (UTC 날짜 기준, KST 달력 날짜로 취급)
function getMondayOf(date: Date): Date {
  const d = new Date(date);
  const dow = d.getUTCDay(); // 0=일 ~ 6=토
  const diffToMonday = dow === 0 ? 6 : dow - 1;
  d.setUTCDate(d.getUTCDate() - diffToMonday);
  return d;
}

// 그 주(월요일 시작)의 소속 월/년을 "목요일 기준"으로 결정 (ISO 8601 방식)
function getWeekOwnerMonth(monday: Date): { year: number; month: number } {
  const thursday = new Date(monday);
  thursday.setUTCDate(thursday.getUTCDate() + 3);
  return { year: thursday.getUTCFullYear(), month: thursday.getUTCMonth() + 1 };
}

export function getMonthWeekOptions(): MonthGroup[] {
  const todayKst = getKSTBusinessDate();
  todayKst.setUTCHours(0, 0, 0, 0);
  const isMonday = todayKst.getUTCDay() === 1; // 0=일 ~ 6=토

  const firstDayOfStartMonth = new Date(
    Date.UTC(RANKING_DATA_START_YEAR, RANKING_DATA_START_MONTH - 1, 1),
  );
  const cursorMonday = getMondayOf(firstDayOfStartMonth);
  const todayMonday = getMondayOf(todayKst);

  const groupMap = new Map<string, MonthGroup>();

  while (cursorMonday <= todayMonday) {
    const isCurrentWeek = cursorMonday.getTime() === todayMonday.getTime();

    // 월요일에는 이번 주 데이터가 아직 하나도 없으니, 이번 주 자체를 건너뜀
    if (isCurrentWeek && isMonday) {
      break;
    }

    const { year, month } = getWeekOwnerMonth(cursorMonday);

    const belongsBeforeStart =
      year < RANKING_DATA_START_YEAR ||
      (year === RANKING_DATA_START_YEAR && month < RANKING_DATA_START_MONTH);

    if (!belongsBeforeStart) {
      const groupKey = `${year}-${month}`;
      const group = groupMap.get(groupKey) ?? {
        label: `${month}월`,
        year,
        month,
        weeks: [],
      };

      const nextMonday = new Date(cursorMonday);
      nextMonday.setUTCDate(nextMonday.getUTCDate() + 7);

      // 화요일 이후의 "이번 주"는 아직 끝나지 않았으니, to를 오늘까지로 제한
      const weekEndExclusive = isCurrentWeek
        ? (() => {
            const tomorrow = new Date(todayKst);
            tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
            return tomorrow;
          })()
        : nextMonday;

      group.weeks.push({
        label: `${group.weeks.length + 1}주차`,
        from: kstDateToUTCBoundary(cursorMonday),
        to: kstDateToUTCBoundary(weekEndExclusive),
      });

      groupMap.set(groupKey, group);
    }

    cursorMonday.setUTCDate(cursorMonday.getUTCDate() + 7);
  }

  return [...groupMap.values()];
}

export type RankingWeek = {
  start: string; // 그 주 월요일 "2026-12-28"
  year: number;
  month: number;
  weekNo: number;
  rangeLabel: string; // "12.21 ~ 12.27", 아직 안 끝난 주는 "12.28 ~ 진행 중"
  monthIndex: number; // 순위 API에 보내는 값 (getMonthWeekOptions의 몇 번째 달)
  weekIndex: number; // 순위 API에 보내는 값 (그 달의 몇 번째 주)
};

// 달별로 묶인 주차를 한 줄로 펼침 (오래된 주 → 최근 주). 주차 선택기에서 사용
export function getRankingWeeks(now: Date = new Date()): RankingWeek[] {
  const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

  return getMonthWeekOptions().flatMap((group, monthIndex) =>
    group.weeks.map((week, weekIndex) => {
      const { range } = getBusinessWeekInfo(week.from);
      const inProgress = now.getTime() < week.from.getTime() + WEEK_MS;

      return {
        // 월요일 06:00 KST를 +9시간 하면 KST 날짜가 나옴
        start: new Date(week.from.getTime() + 9 * 60 * 60 * 1000)
          .toISOString()
          .slice(0, 10),
        year: group.year,
        month: group.month,
        weekNo: weekIndex + 1,
        rangeLabel: inProgress ? `${range.split(" ~ ")[0]} ~ 진행 중` : range,
        monthIndex,
        weekIndex,
      };
    }),
  );
}
// "오늘(영업일) 06:00 KST"를 실제 UTC 타임스탬프로 반환.
// StreamerDailySummary.date와 직접 비교할 때 씀.
export function getTodayBusinessBoundary(now: Date = new Date()): Date {
  const kstDate = getKSTBusinessDate(now); // 오늘의 KST 날짜(00:00 기준)
  kstDate.setUTCHours(6, 0, 0, 0);
  return new Date(kstDate.getTime() - 9 * 60 * 60 * 1000);
}
// lib/utils.ts
// summarize.ts가 date 컬럼에 "영업일의 KST 00:00"을 저장하므로,
// 06:00 기준 주차 경계를 요약 테이블 조회용으로 6시간 당긴다.
const SUMMARY_DATE_OFFSET_MS = 6 * 60 * 60 * 1000;

export function toSummaryDateRange(from: Date, to: Date) {
  return {
    from: new Date(from.getTime() - SUMMARY_DATE_OFFSET_MS),
    to: new Date(to.getTime() - SUMMARY_DATE_OFFSET_MS),
  };
}
// 어떤 시각이 속한 "랭킹 기준 주차" (06:00 영업일, 월요일 시작, 목요일이 속한 달)
export function getBusinessWeekInfo(date: Date): {
  key: string; // "2026-11-3" (정렬·그룹용)
  label: string; // "11월 3주차"
  range: string; // "11.17 ~ 11.23"
} {
  const biz = getKSTBusinessDate(date);
  biz.setUTCHours(0, 0, 0, 0);

  const monday = getMondayOf(biz);
  const { year, month } = getWeekOwnerMonth(monday);

  const thursday = new Date(monday);
  thursday.setUTCDate(thursday.getUTCDate() + 3);
  const weekNo = Math.ceil(thursday.getUTCDate() / 7);

  const sunday = new Date(monday);
  sunday.setUTCDate(sunday.getUTCDate() + 6);
  const md = (d: Date) => `${d.getUTCMonth() + 1}.${d.getUTCDate()}`;

  return {
    key: `${year}-${month}-${weekNo}`,
    label: `${month}월 ${weekNo}주차`,
    range: `${md(monday)} ~ ${md(sunday)}`,
  };
}
