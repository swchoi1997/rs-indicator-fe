// 관리자 '투표' 달력 규칙 (TODO 057). 순수 함수, tests/vote-calendar.test.ts
import type { VoteCalendarDay, VoteCandidate } from '../../api/types';

export type DayState = 'question' | 'scheduled' | 'random' | 'past';

/** 평일만 월~금 5칸 주(週) 단위로. 첫 주 앞과 마지막 주 뒤는 null */
export function monthWeeks(days: VoteCalendarDay[]): (VoteCalendarDay | null)[][] {
  const weeks: (VoteCalendarDay | null)[][] = [];
  let row: (VoteCalendarDay | null)[] = [];
  for (const day of days) {
    if (day.weekday >= 5) continue;
    if (row.length === 0 && weeks.length === 0) {
      for (let i = 0; i < day.weekday; i++) row.push(null);
    }
    row.push(day);
    if (day.weekday === 4) {
      weeks.push(row);
      row = [];
    }
  }
  if (row.length > 0) {
    while (row.length < 5) row.push(null);
    weeks.push(row);
  }
  return weeks;
}

export function dayState(day: VoteCalendarDay, today: string): DayState {
  if (day.question) return 'question';
  if (day.date < today) return 'past';
  return day.schedule ? 'scheduled' : 'random';
}

/** 평일 · 오늘 이후 · 아직 문제가 안 나온 날만 지정할 수 있음 (서버도 같은 검사) */
export function canEdit(day: VoteCalendarDay, today: string): boolean {
  return day.weekday < 5 && day.date >= today && !day.question;
}

/** 'YYYYMM' ± n달 */
export function shiftMonth(month: string, delta: number): string {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(4, 6)) - 1 + delta;
  const ny = y + Math.floor(m / 12);
  const nm = ((m % 12) + 12) % 12;
  return `${ny}${String(nm + 1).padStart(2, '0')}`;
}

/** 'YYYYMM' → '2026년 12월' */
export function monthLabel(month: string): string {
  return `${Number(month.slice(0, 4))}년 ${Number(month.slice(4, 6))}월`;
}

/** 이름·코드로 거르기 (대소문자 무시, 공백 무시) */
export function filterCandidates(items: VoteCandidate[], query: string): VoteCandidate[] {
  const q = query.replace(/\s+/g, '').toLowerCase();
  if (!q) return items;
  return items.filter((c) => c.name.replace(/\s+/g, '').toLowerCase().includes(q) || c.target_code.toLowerCase().includes(q));
}

export const candidateKey = (c: { target_type: string; target_code: string }) => `${c.target_type}:${c.target_code}`;
