/**
 * 공지 팝업 표시 규칙 (TODO 056)
 */

import { describe, it, expect } from './harness.ts';
import { shouldShowNotice } from '../src/components/notice/noticeStorage.ts';

const N = { notice_id: 3, version: 1 };
const EMPTY = { hiddenForever: null, closedOn: null, seenSession: null };

describe('notice: 보여줄지', () => {
  it('공지가 없으면 안 보임, 기록이 없으면 보임', () => {
    expect(shouldShowNotice(null, EMPTY, '2026-12-06')).toBe(false);
    expect(shouldShowNotice(N, EMPTY, '2026-12-06')).toBe(true);
  });

  it("'다시 보지 않기' 뒤에는 그 공지가 안 보임", () => {
    expect(shouldShowNotice(N, { hiddenForever: '3:1', closedOn: null, seenSession: null }, '2026-12-09')).toBe(false);
  });

  it("'닫기'는 그날만 숨기고 다음 날 다시 보임", () => {
    const m = { hiddenForever: null, closedOn: '3:1:2026-12-06', seenSession: null };
    expect(shouldShowNotice(N, m, '2026-12-06')).toBe(false);
    expect(shouldShowNotice(N, m, '2026-12-07')).toBe(true);
  });

  it('새 공지나 버전이 오른 공지는 기록과 맞지 않아 다시 보임', () => {
    const m = { hiddenForever: '3:1', closedOn: '3:1:2026-12-06', seenSession: null };
    expect(shouldShowNotice({ notice_id: 4, version: 1 }, m, '2026-12-06')).toBe(true);
    expect(shouldShowNotice({ notice_id: 3, version: 2 }, m, '2026-12-06')).toBe(true);
  });

  it('같은 방문(탭)에서 이미 본 공지는 다시 안 보임 (TODO 092)', () => {
    expect(shouldShowNotice(N, { ...EMPTY, seenSession: '3:1' }, '2026-12-11')).toBe(false);
  });

  it('방문 기록이 다른 공지·버전이면 다시 보임', () => {
    expect(shouldShowNotice(N, { ...EMPTY, seenSession: '3:0' }, '2026-12-11')).toBe(true);
    expect(shouldShowNotice(N, { ...EMPTY, seenSession: '2:1' }, '2026-12-11')).toBe(true);
  });

  it("새 방문(방문 기록 없음)에도 '닫기'·'다시 보지 않기'는 그대로 지켜짐", () => {
    expect(shouldShowNotice(N, { ...EMPTY, closedOn: '3:1:2026-12-11' }, '2026-12-11')).toBe(false);
    expect(shouldShowNotice(N, { ...EMPTY, hiddenForever: '3:1' }, '2026-12-11')).toBe(false);
  });
});
