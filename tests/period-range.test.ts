/**
 * 봉 주기 전환 기간 (TODO 044 주봉 12개월, TODO 047 주봉에서 나가면 되돌리기, TODO 046 월봉 5년·규칙 통일)
 */
import { describe, it, expect } from './harness.ts';
import { nextRangeOnPeriodChange } from '../src/utils/periodRange.ts';

describe('봉 주기 전환 기간 (TODO 044·047)', () => {
  const today = '20261206';
  it('주봉: 6개월 기본 기간이면 12개월로 넓히고 넓힌 기록을 남김', () => {
    const r = nextRangeOnPeriodChange('W', '20260606', null, today);
    expect(r.startDate).toBe('20251206');
    expect(r.widened).toEqual({ from: '20260606', to: '20251206' });
  });
  it('주봉: 이미 12개월보다 길게 골라 뒀으면 그대로 (기록 없음)', () => {
    expect(nextRangeOnPeriodChange('W', '20240101', null, today)).toEqual({ startDate: '20240101', widened: null });
    expect(nextRangeOnPeriodChange('W', '20251206', null, today)).toEqual({ startDate: '20251206', widened: null });
  });
  it('주봉 → 일봉: 넓힌 기간을 그대로 보고 있었으면 원래 기간으로 되돌림 (12 → 6)', () => {
    const widened = { from: '20260606', to: '20251206' };
    expect(nextRangeOnPeriodChange('D', '20251206', widened, today)).toEqual({ startDate: '20260606', widened: null });
  });
  it('주봉에서 기간을 직접 바꿨으면 일봉으로 돌아가도 유지', () => {
    const widened = { from: '20260606', to: '20251206' };
    expect(nextRangeOnPeriodChange('D', '20230101', widened, today)).toEqual({ startDate: '20230101', widened: null });
  });
  it('일봉 → 주봉 → 일봉 → 주봉: 6 → 12 → 6 → 12', () => {
    let s = nextRangeOnPeriodChange('W', '20260606', null, today);
    s = nextRangeOnPeriodChange('D', s.startDate, s.widened, today);
    expect(s.startDate).toBe('20260606');
    s = nextRangeOnPeriodChange('W', s.startDate, s.widened, today);
    expect(s.startDate).toBe('20251206');
  });
  it('기록 없이 일봉으로 바꾸면 지금 기간 유지', () => {
    expect(nextRangeOnPeriodChange('D', '20251206', null, today)).toEqual({ startDate: '20251206', widened: null });
  });
});

describe('월봉 5년·주기 전체 규칙 (TODO 046)', () => {
  const today = '20261206';
  const chain = (periods: ('D' | 'W' | 'M')[], start: string) => {
    let state = { startDate: start, widened: null as { from: string; to: string } | null };
    const seen: string[] = [];
    for (const p of periods) {
      state = nextRangeOnPeriodChange(p, state.startDate, state.widened, today);
      seen.push(state.startDate);
    }
    return seen;
  };
  it('월봉: 5년보다 짧으면 5년으로 넓히고 기록', () => {
    expect(nextRangeOnPeriodChange('M', '20260606', null, today)).toEqual({ startDate: '20211206', widened: { from: '20260606', to: '20211206' } });
  });
  it('일→주→월→주→일 = 6개월→12개월→5년→12개월→6개월 (보고된 버그)', () => {
    expect(chain(['W', 'M', 'W', 'D'], '20260606')).toEqual(['20251206', '20211206', '20251206', '20260606']);
  });
  it('일→월→일, 일→월→주→월→일 도 원래 기간으로', () => {
    expect(chain(['M', 'D'], '20260606')).toEqual(['20211206', '20260606']);
    expect(chain(['M', 'W', 'M', 'D'], '20260606')).toEqual(['20211206', '20251206', '20211206', '20260606']);
  });
  it('월봉에서 기간을 직접 바꾸면(3년) 일봉으로 가도 유지, 주봉도 유지', () => {
    const onM = nextRangeOnPeriodChange('M', '20260606', null, today);
    const manual = '20231206';
    expect(nextRangeOnPeriodChange('D', manual, onM.widened, today)).toEqual({ startDate: manual, widened: null });
    expect(nextRangeOnPeriodChange('W', manual, onM.widened, today)).toEqual({ startDate: manual, widened: null });
  });
  it('이미 최소보다 긴 기간(10년)은 주봉·월봉에서도 그대로', () => {
    expect(chain(['W', 'M', 'D'], '20161206')).toEqual(['20161206', '20161206', '20161206']);
  });
  it('주봉 기록이 있는 채로 월봉: 원래 기준(6개월)에서 5년으로', () => {
    const widened = { from: '20260606', to: '20251206' };
    expect(nextRangeOnPeriodChange('M', '20251206', widened, today)).toEqual({ startDate: '20211206', widened: { from: '20260606', to: '20211206' } });
  });
});
