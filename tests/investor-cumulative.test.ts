/**
 * 주체별 누적 수급을 합계·코스피·코스닥으로 나눔 (TODO 128)
 */
import { describe, it, expect } from './harness.ts';
import { cumMarketFromSymbol, rowsOfMarket } from '../src/components/views/investorCumulativeModel.ts';
import { INVESTOR_CUM_SYMBOL } from '../src/constants/menu.ts';
import { buildRoutePath, parseRoutePath } from '../src/utils/routePath.ts';

const row = (dt: string, market_type: string, foreigner_cum_net: number) => ({ dt, market_type, foreigner_cum_net });

describe('누적 수급 시장 고르기 (TODO 128)', () => {
  it('합계 응답에는 세 시장이 섞여 오므로 고른 시장의 줄만 남김', () => {
    const mixed = [
      row('20261218', 'ALL', 3), row('20261218', 'KOSDAQ', 1), row('20261218', 'KOSPI', 2),
      row('20261224', 'KOSPI', 5), row('20261224', 'ALL', 9), row('20261224', 'KOSDAQ', 4),
    ];
    expect(rowsOfMarket(mixed, 'ALL').map((r) => r.foreigner_cum_net)).toEqual([3, 9]);
    expect(rowsOfMarket(mixed, 'KOSDAQ').map((r) => r.foreigner_cum_net)).toEqual([1, 4]);
    expect(rowsOfMarket([], 'ALL')).toEqual([]);
  });

  it('주소의 값으로 시장을 정하고, 그 밖에는 코스피', () => {
    expect(cumMarketFromSymbol('KOSDAQ')).toBe('KOSDAQ');
    expect(cumMarketFromSymbol('ALL')).toBe('ALL');
    expect(cumMarketFromSymbol('KOSPI')).toBe('KOSPI');
    expect(cumMarketFromSymbol(INVESTOR_CUM_SYMBOL)).toBe('KOSPI');
    expect(cumMarketFromSymbol('INVESTOR_CUM')).toBe('KOSPI');
  });

  it('시장이 붙은 주소를 만들고 되돌림', () => {
    for (const symbol of ['KOSDAQ', 'ALL']) {
      const path = buildRoutePath({ category: 'INVESTOR', item: 'INVESTOR_CUM', symbol });
      expect(path).toBe(`/investor/cumulative/${symbol}`);
      expect(parseRoutePath(path)).toEqual({ category: 'INVESTOR', item: 'INVESTOR_CUM', symbol });
    }
  });
});
