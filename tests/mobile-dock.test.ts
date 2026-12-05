/**
 * 모바일 하단 아일랜드 (TODO 040): 스크롤 줄이기 규칙 · 지표명 정리 (순수 함수)
 */

import { describe, it, expect } from './harness.ts';
import { DOCK_SCROLL_THRESHOLD, DOCK_TOP_ZONE, dockItemTitle, nextDockCompact } from '../src/components/layout/mobileDockModel.ts';

describe('모바일 아일랜드 스크롤 줄이기 (TODO 040)', () => {
  it('아래로 충분히 내리면 줄이고, 위로 충분히 올리면 펼친다', () => {
    expect(nextDockCompact(false, { scrollTop: 400, delta: DOCK_SCROLL_THRESHOLD })).toBe(true);
    expect(nextDockCompact(true, { scrollTop: 400, delta: -DOCK_SCROLL_THRESHOLD })).toBe(false);
  });
  it('작은 흔들림은 무시하고 이전 상태를 유지한다', () => {
    expect(nextDockCompact(true, { scrollTop: 400, delta: 3 })).toBe(true);
    expect(nextDockCompact(true, { scrollTop: 400, delta: -3 })).toBe(true);
    expect(nextDockCompact(false, { scrollTop: 400, delta: 5 })).toBe(false);
  });
  it('맨 위 근처에서는 아래로 내려도 펼친다', () => {
    expect(nextDockCompact(true, { scrollTop: DOCK_TOP_ZONE - 1, delta: 20 })).toBe(false);
    expect(nextDockCompact(false, { scrollTop: DOCK_TOP_ZONE, delta: 20 })).toBe(true);
  });
});

describe('모바일 아일랜드 지표명', () => {
  it("'카테고리 > ' 앞부분을 뺀다", () => {
    expect(dockItemTitle('거시 경제 > 미국채 10년물 금리')).toBe('미국채 10년물 금리');
    expect(dockItemTitle('코스피')).toBe('코스피');
  });
});
