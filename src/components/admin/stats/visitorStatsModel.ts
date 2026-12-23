// 관리자 방문 통계 화면의 계산 (순수 함수, tests/visitor-stats.test.ts)
import type { VisitorDaily, VisitorHourly } from '../../../api/types';

export type Tone = 'up' | 'down' | 'flat';

// 오늘 숫자를 비교 기준과 견준 글: '+2 (+66.7%)', '−1 (−20.0%)', '같음'. 기준이 0이면 % 없이
export function compareText(now: number, base: number): { text: string; tone: Tone } {
  const diff = now - base;
  if (diff === 0) return { text: '같음', tone: 'flat' };
  const sign = diff > 0 ? '+' : '−';
  const abs = Math.abs(diff).toLocaleString('ko-KR');
  const pct = base > 0 ? ` (${sign}${((Math.abs(diff) / base) * 100).toFixed(1)}%)` : '';
  return { text: `${sign}${abs}${pct}`, tone: diff > 0 ? 'up' : 'down' };
}

export function sharePct(part: number, total: number): string {
  return total > 0 ? `${Math.round((part / total) * 100)}%` : '-';
}

// 'YYYY-MM-DD HH:MM:SS' → 시 (0~23). 못 읽으면 23 (하루 전체를 보여줌)
export function hourOf(generatedAt: string): number {
  const hh = generatedAt.slice(11, 13);
  if (!/^\d{2}$/.test(hh)) return 23;
  const h = Number(hh);
  return h <= 23 ? h : 23;
}

export interface HourlyRow {
  label: string;
  today: number | null; // 아직 오지 않은 시간은 null (막대 없음)
  yesterday: number;
}

export function hourlyRows(hourly: VisitorHourly[], currentHour: number): HourlyRow[] {
  return hourly.map((h) => ({
    label: `${h.hour}시`,
    today: h.hour <= currentHour ? h.today : null,
    yesterday: h.yesterday,
  }));
}

export interface DailyRow extends VisitorDaily {
  label: string; // 'M/D'
}

export function dailyRows(daily: VisitorDaily[]): DailyRow[] {
  return daily.map((d) => ({ ...d, label: `${Number(d.dt.slice(4, 6))}/${Number(d.dt.slice(6, 8))}` }));
}
