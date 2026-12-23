/**
 * 관리자 방문 통계 계산 (TODO 118)
 */

import { describe, it, expect } from './harness.ts';
import { compareText, dailyRows, hourOf, hourlyRows, sharePct } from '../src/components/admin/stats/visitorStatsModel.ts';
import { resolveAdminHash } from '../src/components/admin/adminHash.ts';

describe('visitor-stats: 어제와 비교', () => {
  it('늘면 +, 줄면 −, 같으면 같음', () => {
    expect(compareText(5, 3)).toEqual({ text: '+2 (+66.7%)', tone: 'up' });
    expect(compareText(4, 5)).toEqual({ text: '−1 (−20.0%)', tone: 'down' });
    expect(compareText(3, 3)).toEqual({ text: '같음', tone: 'flat' });
  });

  it('기준이 0이면 % 없이', () => {
    expect(compareText(2, 0)).toEqual({ text: '+2', tone: 'up' });
  });

  it('비율은 반올림, 전체가 0이면 -', () => {
    expect(sharePct(1, 3)).toBe('33%');
    expect(sharePct(0, 0)).toBe('-');
  });
});

describe('visitor-stats: 차트 데이터', () => {
  it('집계 시각에서 시를 읽고, 못 읽으면 23', () => {
    expect(hourOf('2024-03-06 10:07:30')).toBe(10);
    expect(hourOf('')).toBe(23);
  });

  it('아직 오지 않은 시간의 오늘 막대는 비움', () => {
    const rows = hourlyRows(
      [
        { hour: 9, today: 3, yesterday: 1 },
        { hour: 10, today: 2, yesterday: 0 },
        { hour: 11, today: 0, yesterday: 4 },
      ],
      10,
    );
    expect(rows.map((r) => r.today)).toEqual([3, 2, null]);
    expect(rows[2]).toEqual({ label: '11시', today: null, yesterday: 4 });
  });

  it('일별 라벨은 M/D', () => {
    expect(dailyRows([{ dt: '20240305', visitors: 4, page_views: 9, new_users: 1 }])[0].label).toBe('3/5');
  });
});

describe('visitor-stats: 관리자 주소', () => {
  it('#stats 는 방문 통계', () => {
    expect(resolveAdminHash('#stats').section).toBe('stats');
  });
});
