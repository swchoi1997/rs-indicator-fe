/**
 * 공지 팝업 표시 규칙 (TODO 056)
 */

import { describe, it, expect } from './harness.ts';
import { shouldShowNotice } from '../src/components/notice/noticeStorage.ts';

const N = { notice_id: 3, version: 1 };
const EMPTY = { hiddenForever: null, closedOn: null };

describe('notice: 보여줄지', () => {
  it('공지가 없으면 안 보임, 기록이 없으면 보임', () => {
    expect(shouldShowNotice(null, EMPTY, '2026-12-06')).toBe(false);
    expect(shouldShowNotice(N, EMPTY, '2026-12-06')).toBe(true);
  });

  it("'다시 보지 않기' 뒤에는 그 공지가 안 보임", () => {
    expect(shouldShowNotice(N, { hiddenForever: '3:1', closedOn: null }, '2026-12-09')).toBe(false);
  });

  it("'닫기'는 그날만 숨기고 다음 날 다시 보임", () => {
    const m = { hiddenForever: null, closedOn: '3:1:2026-12-06' };
    expect(shouldShowNotice(N, m, '2026-12-06')).toBe(false);
    expect(shouldShowNotice(N, m, '2026-12-07')).toBe(true);
  });

  it('새 공지나 버전이 오른 공지는 기록과 맞지 않아 다시 보임', () => {
    const m = { hiddenForever: '3:1', closedOn: '3:1:2026-12-06' };
    expect(shouldShowNotice({ notice_id: 4, version: 1 }, m, '2026-12-06')).toBe(true);
    expect(shouldShowNotice({ notice_id: 3, version: 2 }, m, '2026-12-06')).toBe(true);
  });
});
