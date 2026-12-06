// 봉 주기 전환 시 조회 기간 (TODO 044, 047, 순수 함수)
import dayjs from 'dayjs';
import type { PeriodType } from '../types';

// 주봉으로 바꿀 때 최소로 보여 줄 기간 (개월)
export const WEEKLY_MIN_MONTHS = 12;

/** 주봉 때문에 자동으로 넓힌 기록: 원래 시작일(from) → 넓힌 시작일(to) */
export interface WidenedRange {
  from: string;
  to: string;
}

export interface PeriodRangeState {
  startDate: string;
  widened: WidenedRange | null;
}

/**
 * 봉 주기를 바꿀 때의 새 시작일 (YYYYMMDD) + 넓힌 기록.
 * - 주봉: 지금 기간이 최근 12개월보다 짧으면 12개월 전으로 넓히고 원래 시작일을 기록, 이미 더 길면 그대로.
 * - 일봉·월봉: 넓힌 기간을 그대로 보고 있으면(시작일이 넓힌 값 그대로) 원래 시작일로 되돌림 (12 → 6).
 *   주봉에서 기간을 직접 바꿨으면 그 기간 유지.
 */
export function nextRangeOnPeriodChange(
  next: PeriodType,
  startDate: string,
  widened: WidenedRange | null,
  today: string = dayjs().format('YYYYMMDD'),
): PeriodRangeState {
  if (next !== 'W') {
    const restored = widened && widened.to === startDate ? widened.from : startDate;
    return { startDate: restored, widened: null };
  }
  // YYYYMMDD 는 dayjs 기본 파서가 읽음 (customParseFormat 미사용)
  const minStart = dayjs(today).subtract(WEEKLY_MIN_MONTHS, 'month').format('YYYYMMDD');
  if (startDate > minStart) return { startDate: minStart, widened: { from: startDate, to: minStart } };
  return { startDate, widened: null };
}
