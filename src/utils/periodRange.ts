// 봉 주기 전환 시 조회 기간 (TODO 044, 047, 046, 순수 함수)
import dayjs from 'dayjs';
import type { PeriodType } from '../types';

// 주봉으로 바꿀 때 최소로 보여 줄 기간 (개월)
export const WEEKLY_MIN_MONTHS = 12;
// 월봉으로 바꿀 때 최소로 보여 줄 기간 (년, TODO 046)
export const MONTHLY_MIN_YEARS = 5;

/** 봉 주기 때문에 자동으로 넓힌 기록: 사용자가 고른 시작일(from) → 자동으로 맞춘 시작일(to) */
export interface WidenedRange {
  from: string;
  to: string;
}

export interface PeriodRangeState {
  startDate: string;
  widened: WidenedRange | null;
}

/** 봉 주기별 최소 시작일 (일봉은 없음) */
function minStartFor(period: PeriodType, today: string): string | null {
  // YYYYMMDD 는 dayjs 기본 파서가 읽음 (customParseFormat 미사용)
  if (period === 'W') return dayjs(today).subtract(WEEKLY_MIN_MONTHS, 'month').format('YYYYMMDD');
  if (period === 'M') return dayjs(today).subtract(MONTHLY_MIN_YEARS, 'year').format('YYYYMMDD');
  return null;
}

/**
 * 봉 주기를 바꿀 때의 새 시작일 (YYYYMMDD) + 넓힌 기록 (TODO 046: 주기 전체에 같은 규칙).
 * 1. 기준 시작일: 자동으로 맞춘 기간을 그대로 보고 있으면(시작일 = 기록의 to) 기록의 from, 아니면 지금 시작일
 *    (기간을 직접 바꿨으면 그 값이 새 기준)
 * 2. 새 시작일 = 기준과 새 주기의 최소 시작일(주봉 12개월, 월봉 5년, 일봉 없음) 중 더 이른 날
 *    → 일→주→월 = 6개월→12개월→5년, 월→주→일 = 5년→12개월→6개월
 */
export function nextRangeOnPeriodChange(
  next: PeriodType,
  startDate: string,
  widened: WidenedRange | null,
  today: string = dayjs().format('YYYYMMDD'),
): PeriodRangeState {
  const base = widened && widened.to === startDate ? widened.from : startDate;
  const minStart = minStartFor(next, today);
  const nextStart = minStart !== null && minStart < base ? minStart : base;
  return { startDate: nextStart, widened: nextStart !== base ? { from: base, to: nextStart } : null };
}
