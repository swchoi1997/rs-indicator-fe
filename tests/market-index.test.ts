/**
 * 시장 지수 값 표시 (TODO 033): 나스닥·S&P500 은 $, 나머지 포인트 지수는 pt. 기본 4개는 공용 formatVal 과 같은 글자
 */
import { describe, it, expect } from './harness.ts';
import { isUsDollarIndex, marketIndexFormat } from '../src/components/views/marketIndexModel.ts';
import { formatVal } from '../src/utils/formatters.ts';

describe('시장 지수 값 표시 (033)', () => {
  it('나스닥·S&P500 은 $', () => {
    expect(marketIndexFormat('NASDAQ')(23456.789)).toBe('$ 23,456.79');
    expect(marketIndexFormat('S&P500', '^GSPC')(6000)).toBe('$ 6,000.00');
    expect(isUsDollarIndex('X', '^IXIC')).toBe(true);
  });
  it('VIX·필라델피아 반도체·코스피는 pt', () => {
    expect(marketIndexFormat('VIX', 'VIX')(45)).toBe('45.00 pt');
    expect(marketIndexFormat('SOX', 'SOX')(5123.4)).toBe('5,123.40 pt');
    expect(marketIndexFormat('KOSPI')(2650.123)).toBe('2,650.12 pt');
  });
  it('-0 은 0', () => {
    expect(marketIndexFormat('VIX')(-0)).toBe('0.00 pt');
  });
  it('기본 4개 지수는 예전 차트 표시(formatVal)와 같음', () => {
    for (const code of ['NASDAQ', 'S&P500', 'KOSPI', 'KOSDAQ']) {
      for (const v of [0, 12.3, 2650.126, 23456.789]) {
        expect(marketIndexFormat(code)(v)).toBe(formatVal(v, code));
      }
    }
  });
  it('VIX 는 예전처럼 $ 가 붙지 않음', () => {
    expect(formatVal(45, 'VIX')).toBe('$ 45.00');
    expect(marketIndexFormat('VIX')(45).includes('$')).toBe(false);
  });
});
