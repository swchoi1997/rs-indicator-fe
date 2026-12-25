import type { PolicyRateTimelineItem } from '../types';

// 최신 기준금리 간 금리차 (어느 한쪽 값이 없으면 null)
export const calcPolicyRateSpreads = (
  usRate: number | undefined,
  krRate: number | undefined,
  jpRate: number | undefined,
  euRate: number | undefined
) => {
  const spreadKrUs =
    krRate !== undefined && usRate !== undefined ? krRate - usRate : null;
  const spreadUsJp =
    usRate !== undefined && jpRate !== undefined ? usRate - jpRate : null;
  const spreadUsEu =
    usRate !== undefined && euRate !== undefined ? usRate - euRate : null;

  return { spreadKrUs, spreadUsJp, spreadUsEu };
};

// x축 분기 시작일 눈금. 기간이 길면 건너뛰어 최대 maxTicks개만 남김
export const selectQuarterTicks = (
  timeline: Pick<PolicyRateTimelineItem, 'date'>[],
  maxTicks: number
): string[] => {
  const allQuarterTicks: string[] = [];
  for (const item of timeline) {
    const dt = item.date;
    if (!dt || dt.length !== 8) continue;
    const md = dt.slice(4, 8);
    if (['0101', '0401', '0701', '1001'].includes(md)) {
      allQuarterTicks.push(dt);
    }
  }
  const tickStep = Math.max(1, Math.ceil(allQuarterTicks.length / maxTicks));
  return allQuarterTicks.filter((_, i) => i % tickStep === 0);
};
