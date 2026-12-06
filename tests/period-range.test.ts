/**
 * 봉 주기 전환 기간 (TODO 044 주봉 12개월, TODO 047 주봉에서 나가면 되돌리기)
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
  it('주봉 → 일봉·월봉: 넓힌 기간을 그대로 보고 있었으면 원래 기간으로 되돌림 (12 → 6)', () => {
    const widened = { from: '20260606', to: '20251206' };
    expect(nextRangeOnPeriodChange('D', '20251206', widened, today)).toEqual({ startDate: '20260606', widened: null });
    expect(nextRangeOnPeriodChange('M', '20251206', widened, today)).toEqual({ startDate: '20260606', widened: null });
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
  it('기록 없이 일봉·월봉으로 바꾸면 지금 기간 유지', () => {
    expect(nextRangeOnPeriodChange('D', '20251206', null, today)).toEqual({ startDate: '20251206', widened: null });
    expect(nextRangeOnPeriodChange('M', '20260606', null, today)).toEqual({ startDate: '20260606', widened: null });
  });
});
