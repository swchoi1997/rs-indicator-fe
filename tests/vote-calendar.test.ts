/**
 * 관리자 '투표' 달력 규칙 (TODO 057)
 */

import { describe, it, expect } from './harness.ts';
import { canEdit, dayState, filterCandidates, monthLabel, monthWeeks, shiftMonth } from '../src/components/admin/voteCalendarModel.ts';
import type { VoteCalendarDay, VoteCandidate } from '../src/api/types.ts';

// 2026-12: 1일 = 화요일(weekday 1), 31일 = 목요일
const DEC: VoteCalendarDay[] = Array.from({ length: 31 }, (_, i) => ({
  date: `202612${String(i + 1).padStart(2, '0')}`,
  weekday: (i + 1) % 7,
  schedule: null,
  question: null,
}));

describe('vote calendar: 주 나누기', () => {
  it('평일만 월~금 5칸, 앞뒤는 빈칸', () => {
    const weeks = monthWeeks(DEC);
    expect(weeks.length).toBe(5);
    expect(weeks[0][0]).toBeNull();
    expect(weeks[0][1]?.date).toBe('20261201');
    expect(weeks[0][4]?.date).toBe('20261204');
    expect(weeks[1][0]?.date).toBe('20261207');
    expect(weeks[4][3]?.date).toBe('20261231');
    expect(weeks[4][4]).toBeNull();
    expect(weeks.every((w) => w.length === 5)).toBe(true);
  });
});

describe('vote calendar: 칸 상태', () => {
  const day = (over: Partial<VoteCalendarDay>): VoteCalendarDay => ({ date: '20261208', weekday: 1, schedule: null, question: null, ...over });
  const sched = { market: 'US', target_type: 'INDEX', target_code: '^IXIC', display_name: '나스닥' };
  const q = { question_id: 1, market: 'US', target_type: 'INDEX', target_code: '^IXIC', target_name: '나스닥', result: null, change_pct: null, vote_count: 0 };

  it('문제 / 지정 / 무작위 / 지난 날', () => {
    expect(dayState(day({ question: q }), '20261207')).toBe('question');
    expect(dayState(day({ schedule: sched }), '20261207')).toBe('scheduled');
    expect(dayState(day({}), '20261207')).toBe('random');
    expect(dayState(day({ date: '20261204' }), '20261207')).toBe('past');
  });

  it('지정 가능: 평일 · 오늘 이후 · 문제 전', () => {
    expect(canEdit(day({}), '20261207')).toBe(true);
    expect(canEdit(day({ date: '20261207', weekday: 0 }), '20261207')).toBe(true);
    expect(canEdit(day({ date: '20261204', weekday: 4 }), '20261207')).toBe(false);
    expect(canEdit(day({ question: q }), '20261207')).toBe(false);
    expect(canEdit(day({ date: '20261212', weekday: 5 }), '20261207')).toBe(false);
  });
});

describe('vote calendar: 달 이동 · 후보 거르기', () => {
  it('달 이동', () => {
    expect(shiftMonth('202612', 1)).toBe('202701');
    expect(shiftMonth('202601', -1)).toBe('202512');
    expect(shiftMonth('202606', 0)).toBe('202606');
    expect(monthLabel('202612')).toBe('2026년 12월');
  });

  it('이름·코드로 거르기', () => {
    const items: VoteCandidate[] = [
      { market: 'US', target_type: 'INDEX', target_code: '^IXIC', name: '나스닥' },
      { market: 'US', target_type: 'INDEX', target_code: '^GSPC', name: 'S&P500' },
      { market: 'KR', target_type: 'STOCK', target_code: '005930', name: '삼성전자' },
    ];
    expect(filterCandidates(items, '').length).toBe(3);
    expect(filterCandidates(items, '삼성').map((c) => c.target_code)).toEqual(['005930']);
    expect(filterCandidates(items, 's&p 500').map((c) => c.target_code)).toEqual(['^GSPC']);
    expect(filterCandidates(items, 'ixic').map((c) => c.name)).toEqual(['나스닥']);
  });
});
