import type { MacroCandleItem } from '../types';

export const calcSMA = (data: MacroCandleItem[], period: number): (number | null)[] => {
  return data.map((_, idx) => {
    if (idx < period - 1) return null;
    let sum = 0;
    for (let k = idx - period + 1; k <= idx; k++) {
      sum += data[k].close;
    }
    return sum / period;
  });
};

export interface BollingerBand {
  mid: number;
  upper: number;
  lower: number;
}

export const calcBollingerBands = (
  data: MacroCandleItem[],
  ma20: (number | null)[]
): (BollingerBand | null)[] => {
  return data.map((_, idx) => {
    if (idx < 19 || ma20[idx] == null) return null;
    const mid = ma20[idx]!;
    let variance = 0;
    for (let k = idx - 19; k <= idx; k++) {
      variance += Math.pow(data[k].close - mid, 2);
    }
    const stdDev = Math.sqrt(variance / 20);
    return {
      mid,
      upper: mid + 2 * stdDev,
      lower: mid - 2 * stdDev,
    };
  });
};

export interface IchimokuItem {
  spanA: number | null;
  spanB: number | null;
}

export const calcIchimoku = (
  data: MacroCandleItem[],
  futureOffset = 26
): IchimokuItem[] => {
  const calcMid = (startIdx: number, length: number) => {
    let maxH = -Infinity;
    let minL = Infinity;
    for (let k = startIdx; k < startIdx + length; k++) {
      if (data[k].high > maxH) maxH = data[k].high;
      if (data[k].low < minL) minL = data[k].low;
    }
    return (maxH + minL) / 2;
  };

  const rawSpanA = data.map((_, idx) => {
    const tenkan = idx >= 8 ? calcMid(idx - 8, 9) : null;
    const kijun = idx >= 25 ? calcMid(idx - 25, 26) : null;
    return tenkan != null && kijun != null ? (tenkan + kijun) / 2 : null;
  });

  const rawSpanB = data.map((_, idx) => {
    return idx >= 51 ? calcMid(idx - 51, 52) : null;
  });

  const totalLength = data.length + futureOffset;
  const ichimokuFull: IchimokuItem[] = [];

  for (let idx = 0; idx < totalLength; idx++) {
    const srcIdx = idx - futureOffset;
    if (srcIdx >= 0 && srcIdx < data.length) {
      ichimokuFull.push({
        spanA: rawSpanA[srcIdx],
        spanB: rawSpanB[srcIdx],
      });
    } else {
      ichimokuFull.push({
        spanA: null,
        spanB: null,
      });
    }
  }

  return ichimokuFull;
};
