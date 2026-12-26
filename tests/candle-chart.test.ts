/**
 * 캔들 차트 다시 그리기 (TODO 124): 실제 픽셀 크기로 그리는 계산
 */
import { describe, it, expect } from './harness.ts';
import { axisTexts, candleBox, clearOfEndLabels, dateTickCount, plotWidthWithRoom, spreadLabels } from '../src/components/charts/MacroCandleChart/candleChartModel.ts';
import { calculateNiceTicks } from '../src/utils/chartScale.ts';

describe('캔들 차트 계산 (TODO 124)', () => {
  it('몸통은 칸보다 좁고, 넓은 칸에서도 너무 뚱뚱해지지 않음', () => {
    for (const slot of [0.8, 2.3, 8, 40]) {
      const box = candleBox(100, slot, 50, 90);
      expect(box.width <= slot).toBe(true);
      expect(box.width <= 14).toBe(true);
      expect(Math.abs(box.x + box.width / 2 - 100) < 1e-9).toBe(true);
      expect(box.radius <= box.width / 2 && box.radius <= 2).toBe(true);
    }
  });

  it('시가와 종가가 같아도 몸통이 보이고, 위아래가 바뀌어도 같은 몸통', () => {
    expect(candleBox(10, 8, 50, 50).height).toBe(1.5);
    expect(candleBox(10, 8, 90, 50)).toEqual(candleBox(10, 8, 50, 90));
  });

  it('선 끝 숫자는 서로 겹치지 않고 그래프 안에 있으며, 원래 순서를 지킴', () => {
    const ys = spreadLabels([100, 101, 99, 300, 102], 14, 20, 304);
    const sorted = [...ys].sort((a, b) => a - b);
    sorted.forEach((y, i) => {
      expect(y >= 20 && y <= 304).toBe(true);
      if (i > 0) expect(y - sorted[i - 1] >= 14 - 1e-6).toBe(true);
    });
    expect(ys[2] < ys[0] && ys[0] < ys[1] && ys[1] < ys[4] && ys[4] < ys[3]).toBe(true);
    expect(spreadLabels([50, 200], 14, 0, 400)).toEqual([50, 200]);
    expect(spreadLabels([], 14, 0, 400)).toEqual([]);
  });

  it('아래 끝에 몰려도 겹치지 않게 위로 밀어 올림', () => {
    expect(spreadLabels([398, 399, 400], 14, 0, 400)).toEqual([372, 386, 400]);
  });

  it('가격축 글씨: 단위를 빼고, 모두 0인 소수도 뺌', () => {
    expect(axisTexts(['5,000.00 pt', '6,000.00 pt'])).toEqual(['5,000', '6,000']);
    expect(axisTexts(['183,000 원', '200,000 원'])).toEqual(['183,000', '200,000']);
    expect(axisTexts(['4.500 %', '4.750 %'])).toEqual(['4.500%', '4.750%']);
    expect(axisTexts(['$ 140.00', '$ 142.50'])).toEqual(['$140.00', '$142.50']);
    expect(axisTexts(['155.000 엔'])).toEqual(['155']);
  });

  it('선 끝 숫자 자리: 모자랄 때만 봉 폭을 줄임', () => {
    // 뒤에 빈 칸이 없으면 자리만큼 줄임
    expect(plotWidthWithRoom(300, 100, 100, 30)).toBe(270);
    // 구름 칸 20개(60px)로 충분하면 그대로
    expect(plotWidthWithRoom(300, 100, 80, 30)).toBe(300);
    // 일부만 있으면 마지막 봉의 오른쪽 끝이 정확히 자리 앞에 옴
    const w = plotWidthWithRoom(300, 100, 95, 30);
    expect(Math.round((w * 95) / 100)).toBe(270);
    expect(plotWidthWithRoom(300, 0, 0, 30)).toBe(300);
  });

  it('최고/최저 글씨가 선 끝 숫자와 겹치면 왼쪽으로 비킴', () => {
    expect(clearOfEndLabels(260, 100, 80, 250, [105, 200], 14)).toBe(206);
    // 높이가 다르거나 이미 왼쪽이면 그대로
    expect(clearOfEndLabels(260, 100, 80, 250, [130, 200], 14)).toBe(260);
    expect(clearOfEndLabels(120, 100, 80, 250, [105], 14)).toBe(120);
  });

  it('날짜 눈금 수는 폭에 맞춤', () => {
    expect(dateTickCount(260)).toBe(3);
    expect(dateTickCount(900)).toBe(6);
    expect(dateTickCount(40)).toBe(2);
  });

  it('fit: 받은 범위를 그대로 쓰고 그 안의 눈금만', () => {
    const r = calculateNiceTicks(4.21, 5.39, { paddingTop: 20, usableHeight: 400, isInverted: false, fit: true }, 6);
    expect(r.min).toBe(4.21);
    expect(r.max).toBe(5.39);
    expect(r.ticks.map((t) => t.val)).toEqual([4.4, 4.6, 4.8, 5, 5.2]);
    r.ticks.forEach((t) => expect(t.y >= 20 && t.y <= 420).toBe(true));
  });
});
