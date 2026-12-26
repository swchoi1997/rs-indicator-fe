export interface NiceTicksLayout {
  paddingTop: number;
  usableHeight: number;
  // 뒤집기 시 작은 값이 위
  isInverted: boolean;
  // true: 범위를 눈금에 맞춰 넓히지 않고 받은 그대로 쓰며, 그 안의 눈금만
  fit?: boolean;
}

// y축 눈금: 1·2·5·10 단위로 떨어지는 간격과 화면 y 좌표
export const calculateNiceTicks = (
  minV: number,
  maxV: number,
  { paddingTop, usableHeight, isInverted, fit = false }: NiceTicksLayout,
  targetTicks = 6
) => {
  const rangeV = maxV - minV;
  if (rangeV <= 0) return { ticks: [{ val: minV, y: paddingTop }], min: minV, max: maxV, range: 1 };

  const rawStep = rangeV / (targetTicks - 1);
  const exp = Math.floor(Math.log10(rawStep));
  const frac = rawStep / Math.pow(10, exp);

  let niceFrac = 1;
  if (frac < 1.5) niceFrac = 1;
  else if (frac < 3.5) niceFrac = 2;
  else if (frac < 7.5) niceFrac = 5;
  else niceFrac = 10;

  const step = niceFrac * Math.pow(10, exp);
  const niceMin = fit ? minV : Math.floor(minV / step) * step;
  const niceMax = fit ? maxV : Math.ceil(maxV / step) * step;
  const firstTick = fit ? Math.ceil(minV / step) * step : niceMin;
  const niceRange = niceMax - niceMin || 1;

  const ticks: { val: number; y: number }[] = [];
  for (let val = firstTick; val <= niceMax + step * 0.0001; val += step) {
    const roundedVal = Number(val.toFixed(4));
    const ratio = (roundedVal - niceMin) / niceRange;
    const y = paddingTop + usableHeight * (isInverted ? ratio : 1 - ratio);
    ticks.push({ val: roundedVal, y });
  }

  return { ticks, min: niceMin, max: niceMax, range: niceRange };
};
