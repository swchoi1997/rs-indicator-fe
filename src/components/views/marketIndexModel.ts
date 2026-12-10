// 시장 지수 화면 값 표시 (TODO 033): 위쪽 큰 숫자와 봉차트(가격축·현재가·최고/최저·십자선)가 같은 규칙을 씀
// 나스닥·S&P500 은 '$ 1,234.56', 그 밖(코스피·코스닥·VIX·필라델피아 반도체 등 포인트 지수)은 '1,234.56 pt'
// 공용 formatVal 은 짧은 심볼(VIX, SOX)에 $를 붙이므로 여기서 따로 정함

import type { MacroCandleItem, MarketIndexCandle } from '../../types';

const US_DOLLAR_INDEX = new Set(['NASDAQ', 'S&P500', '^IXIC', '^GSPC']);

export function isUsDollarIndex(itemCode: string, targetSymbol?: string): boolean {
  return US_DOLLAR_INDEX.has(itemCode) || (!!targetSymbol && US_DOLLAR_INDEX.has(targetSymbol));
}

/** 시장 지수 값 표시 함수 (소수 둘째 자리) */
export function marketIndexFormat(itemCode: string, targetSymbol?: string): (v: number) => string {
  const dollar = isUsDollarIndex(itemCode, targetSymbol);
  return (v: number) => {
    const n = Object.is(v, -0) ? 0 : Number(v);
    const text = n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return dollar ? `$ ${text}` : `${text} pt`;
  };
}

/** 지수 캔들 → 봉차트 행. 빈 값은 앞 봉 종가·시가로 채움 (시장 지수 화면과 주식 기도원 제단 화면이 같이 씀, TODO 069) */
export function toIndexCandleRows(data: MarketIndexCandle[]): MacroCandleItem[] {
  return data.map((d, i) => {
    const prevClose = i > 0 ? data[i - 1].close ?? 0 : d.close ?? d.open ?? 0;
    const open = d.open != null ? d.open : prevClose;
    const close = d.close != null ? d.close : open;
    const high = d.high != null ? d.high : Math.max(open, close);
    const low = d.low != null ? d.low : Math.min(open, close);
    return {
      date: d.date,
      open,
      high,
      low,
      close,
      value: close,
    };
  });
}
