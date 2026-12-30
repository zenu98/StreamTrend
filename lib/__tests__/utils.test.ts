import { afterEach, describe, expect, it, vi } from "vitest";
import {
  formatDuration,
  getBusinessWeekInfo,
  getKSTBusinessDate,
  getMonthWeekOptions,
  getRankingWeeks,
  toSummaryDateRange,
} from "@/lib/utils";

// KST 시각 문자열 → Date (테스트 가독성용)
const kst = (s: string) => new Date(`${s}+09:00`);
const ymd = (d: Date) => d.toISOString().slice(0, 10);

describe("getKSTBusinessDate (06:00 영업일 경계)", () => {
  it("06:00 이후는 그날", () => {
    expect(ymd(getKSTBusinessDate(kst("2026-11-25T06:00:00")))).toBe(
      "2026-11-25",
    );
    expect(ymd(getKSTBusinessDate(kst("2026-11-25T23:59:00")))).toBe(
      "2026-11-25",
    );
  });

  it("00:00~05:59는 전날로 침", () => {
    expect(ymd(getKSTBusinessDate(kst("2026-11-26T00:30:00")))).toBe(
      "2026-11-25",
    );
    expect(ymd(getKSTBusinessDate(kst("2026-11-26T05:59:59")))).toBe(
      "2026-11-25",
    );
  });

  it("월 경계도 넘어감", () => {
    expect(ymd(getKSTBusinessDate(kst("2026-12-01T03:00:00")))).toBe(
      "2026-11-30",
    );
  });
});

describe("toSummaryDateRange", () => {
  it("06:00 경계를 요약 테이블용으로 6시간 당김", () => {
    const r = toSummaryDateRange(
      kst("2026-11-17T06:00:00"),
      kst("2026-11-24T06:00:00"),
    );
    expect(r.from.getTime()).toBe(kst("2026-11-17T00:00:00").getTime());
    expect(r.to.getTime()).toBe(kst("2026-11-24T00:00:00").getTime());
  });
});

describe("getBusinessWeekInfo", () => {
  it("월요일 시작, 목요일이 속한 달의 N주차", () => {
    expect(getBusinessWeekInfo(kst("2026-11-19T20:00:00"))).toEqual({
      key: "2026-11-3",
      label: "11월 3주차",
      range: "11.16 ~ 11.22",
    });
  });

  it("월요일 새벽 방송은 지난주 일요일로 침", () => {
    expect(getBusinessWeekInfo(kst("2026-11-23T03:00:00")).label).toBe(
      "11월 3주차",
    );
    expect(getBusinessWeekInfo(kst("2026-11-23T07:00:00")).label).toBe(
      "11월 4주차",
    );
  });

  it("달이 걸친 주는 목요일 기준 달로 감", () => {
    // 2026-11-30(월) ~ 12-06(일): 목요일이 12/3 → 12월 1주차
    expect(getBusinessWeekInfo(kst("2026-11-30T12:00:00")).label).toBe(
      "12월 1주차",
    );
  });
});

describe("getMonthWeekOptions와 getBusinessWeekInfo의 주차 번호가 일치", () => {
  afterEach(() => vi.useRealTimers());

  it("랭킹 탭의 'N월 M주차'와 상세 페이지의 'N월 M주차'가 같은 기간", () => {
    vi.useFakeTimers();
    vi.setSystemTime(kst("2026-12-02T12:00:00"));

    for (const group of getMonthWeekOptions()) {
      for (const week of group.weeks) {
        // 그 주 중간 시각으로 주차 정보를 구해서 탭 라벨과 비교
        const mid = new Date(week.from.getTime() + 2 * 24 * 60 * 60 * 1000);
        expect(getBusinessWeekInfo(mid).label).toBe(
          `${group.month}월 ${week.label}`,
        );
      }
    }
  });

  it("월요일에는 이번 주 탭이 아직 없음", () => {
    vi.useFakeTimers();
    vi.setSystemTime(kst("2026-11-30T12:00:00")); // 월요일
    const last = getMonthWeekOptions().at(-1)!;
    expect(`${last.label} ${last.weeks.at(-1)!.label}`).toBe("11월 4주차");
  });
});

describe("getRankingWeeks", () => {
  afterEach(() => vi.useRealTimers());
  const at = (s: string) => {
    vi.useFakeTimers();
    vi.setSystemTime(kst(s));
    return getRankingWeeks();
  };

  it("해가 바뀌어도 주차마다 연도가 붙고 겹치는 주가 없음", () => {
    const weeks = at("2027-07-20T12:00:00");
    const july = weeks.filter((w) => w.month === 7 && w.weekNo === 1);
    expect(july.map((w) => `${w.year} ${w.start}`)).toEqual([
      "2026 2026-06-29",
      "2027 2027-06-28",
    ]);
    expect(new Set(weeks.map((w) => w.start)).size).toBe(weeks.length);
  });

  it("API로 보내는 번호가 같은 주를 가리킴", () => {
    const weeks = at("2027-07-20T12:00:00");
    const groups = getMonthWeekOptions();
    for (const w of weeks) {
      const from = groups[w.monthIndex].weeks[w.weekIndex].from;
      expect(from.getTime()).toBe(kst(`${w.start}T06:00:00`).getTime());
    }
  });

  it("일요일 밤까지는 진행 중, 월요일 06시부터는 끝난 주", () => {
    expect(at("2026-12-30T12:00:00").at(-1)!.rangeLabel).toBe(
      "12.28 ~ 진행 중",
    );
    expect(at("2027-01-04T05:00:00").at(-1)!.rangeLabel).toBe(
      "12.28 ~ 진행 중",
    );
    const ended = at("2027-01-04T07:00:00").at(-1)!;
    expect(`${ended.year}-${ended.month} ${ended.rangeLabel}`).toBe(
      "2026-12 12.28 ~ 1.3",
    );
  });
});

describe("formatDuration", () => {
  it("5분 단위 틱을 시간/분으로", () => {
    expect(formatDuration(0)).toBe("0분");
    expect(formatDuration(6)).toBe("30분");
    expect(formatDuration(12)).toBe("1시간");
    expect(formatDuration(15)).toBe("1시간 15분");
  });
});
