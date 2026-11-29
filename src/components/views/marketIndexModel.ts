// 시장 지수 화면 값 표시 (TODO 033): 위쪽 큰 숫자와 봉차트(가격축·현재가·최고/최저·십자선)가 같은 규칙을 씀
// 나스닥·S&P500 은 '$ 1,234.56', 그 밖(코스피·코스닥·VIX·필라델피아 반도체 등 포인트 지수)은 '1,234.56 pt'
// 공용 formatVal 은 짧은 심볼(VIX, SOX)에 $를 붙이므로 여기서 따로 정함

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
