/**
 * 오늘의 투표 화면 규칙 (TODO 055, 카드 문장 057)
 */

import { describe, it, expect } from './harness.ts';
import {
  approxPreviewTimes,
  buildLinkUrl,
  countdownLabel,
  formatChange,
  formatClose,
  relativeSessionPhrase,
  voteHeadline,
  readLinkToken,
  resultLabel,
  shortDate,
  shortDateTime,
  shouldShowVotePopup,
  splitPct,
} from '../src/components/fun/voteModel.ts';
import type { VoteQuestion, VoteToday } from '../src/api/types.ts';

const Q: VoteQuestion = {
  question_id: 7, question_date: '20261207', market: 'US', target_type: 'INDEX', target_code: '^IXIC', target_name: '나스닥',
  base_date: '20261204', base_close: 24186.78, base_change_pct: 1.2401, closes_at: '2026-12-07 23:30:00', result_min_date: '20261207',
  result: null, result_date: null, result_close: null, change_pct: null,
};
const OPEN: VoteToday = { enabled: true, question: Q, is_open: true, my_vote: null, counts: null };

describe('vote: 표시', () => {
  it('날짜·문장·가격', () => {
    expect(shortDate('20261207')).toBe('12/7(월)');
    expect(shortDateTime('2026-12-07 23:30:00')).toBe('12/7(월) 23:30');
    expect(formatClose(Q)).toBe('24,186.78');
    expect(formatClose({ target_type: 'STOCK', base_close: 209500 })).toBe('209,500');
    expect(resultLabel('FLAT')).toBe('보합');
    expect(resultLabel(null)).toBe('채점 전');
  });

  it('비율: 합이 100, 표가 없으면 0', () => {
    expect(splitPct({ up: 2, down: 1 })).toEqual({ up: 67, down: 33, total: 3 });
    expect(splitPct({ up: 0, down: 0 })).toEqual({ up: 0, down: 0, total: 0 });
    expect(splitPct(null)).toBeNull();
  });
});

// 2026-12-07 = 월요일
const at = (s: string) => new Date(s.replace(' ', 'T'));

describe('vote: 카드 문장 (057)', () => {
  it('채점하는 장이 언제인지', () => {
    expect(relativeSessionPhrase('2026-12-07 23:30:00', at('2026-12-07 07:50:00'))).toBe('오늘 밤에');
    expect(relativeSessionPhrase('2026-12-08 09:00:00', at('2026-12-07 16:50:00'))).toBe('내일');
    expect(relativeSessionPhrase('2026-12-08 09:00:00', at('2026-12-08 00:30:00'))).toBe('오늘');
    expect(relativeSessionPhrase('2026-12-07 09:00:00', at('2026-12-04 16:50:00'))).toBe('월요일에');
    expect(relativeSessionPhrase('2026-12-07 23:30:00', at('2026-12-06 10:00:00'))).toBe('내일 밤에');
    expect(relativeSessionPhrase('2026-12-21 09:00:00', at('2026-12-07 10:00:00'))).toBe('12/21(월)에');
  });

  it('머리말: 열림 / 채점 전 / 결과', () => {
    expect(voteHeadline(Q, true, at('2026-12-07 07:50:00'))).toEqual({ name: '나스닥,', ask: '오늘 밤에 오를까요?' });
    expect(voteHeadline(Q, false, at('2026-12-08 01:00:00')).ask).toBe('12/7(월) 결과를 기다리고 있어요');
    expect(voteHeadline({ ...Q, result: 'UP', result_date: '20261207' }, false, at('2026-12-08 08:00:00')).ask).toBe('12/7(월)에 올랐어요');
    expect(voteHeadline({ ...Q, result: 'DOWN', result_date: '20261207' }, false, at('2026-12-08 08:00:00')).ask).toBe('12/7(월)에 내렸어요');
    expect(voteHeadline({ ...Q, result: 'FLAT', result_date: '20261207' }, false, at('2026-12-08 08:00:00')).ask).toBe('12/7(월)에 거의 그대로였어요');
  });

  it('남은 시간·등락률', () => {
    expect(countdownLabel('2026-12-07 23:30:00', at('2026-12-07 18:17:30'))).toBe('5시간 13분 남음');
    expect(countdownLabel('2026-12-07 23:30:00', at('2026-12-07 23:20:00'))).toBe('10분 남음');
    expect(countdownLabel('2026-12-08 09:00:00', at('2026-12-07 06:00:00'))).toBe('1일 3시간 남음');
    expect(countdownLabel('2026-12-07 23:30:00', at('2026-12-07 23:30:00'))).toBe('투표 마감');
    expect(formatChange(1.2401)).toBe('▲1.24%');
    expect(formatChange(-0.5)).toBe('▼0.50%');
    expect(formatChange(0)).toBe('0.00%');
    expect(formatChange(null)).toBeNull();
  });

  it('관리자 미리보기 시각', () => {
    const us = approxPreviewTimes('20261207', 'US');
    expect(us.closesAt).toBe('2026-12-07 23:30:00');
    expect(relativeSessionPhrase(us.closesAt, us.now)).toBe('오늘 밤에');
    const krFri = approxPreviewTimes('20261211', 'KR');
    expect(krFri.closesAt).toBe('2026-12-14 09:00:00');
    expect(relativeSessionPhrase(krFri.closesAt, krFri.now)).toBe('월요일에');
  });
});

describe('vote: 팝업', () => {
  it('열린 문제 + 안 함 + 오늘 처음일 때만', () => {
    expect(shouldShowVotePopup(OPEN, null, '2026-12-07')).toBe(true);
    expect(shouldShowVotePopup(OPEN, '2026-12-07', '2026-12-07')).toBe(false);
    expect(shouldShowVotePopup(OPEN, '2026-12-06', '2026-12-07')).toBe(true);
    expect(shouldShowVotePopup({ ...OPEN, my_vote: 'UP' }, null, '2026-12-07')).toBe(false);
    expect(shouldShowVotePopup({ ...OPEN, is_open: false }, null, '2026-12-07')).toBe(false);
    expect(shouldShowVotePopup({ ...OPEN, enabled: false }, null, '2026-12-07')).toBe(false);
    expect(shouldShowVotePopup({ enabled: true, question: null, is_open: false, my_vote: null, counts: null }, null, '2026-12-07')).toBe(false);
    expect(shouldShowVotePopup(null, null, '2026-12-07')).toBe(false);
  });
});

describe('vote: 이어하기 링크', () => {
  it('만들기·읽기', () => {
    expect(buildLinkUrl('https://a.xyz', 'TOKEN_abc-123')).toBe('https://a.xyz/fun/vote?link=TOKEN_abc-123');
    expect(readLinkToken('?link=TOKEN_abc-123')).toBe('TOKEN_abc-123');
    expect(readLinkToken('?link=short')).toBeNull();
    expect(readLinkToken('')).toBeNull();
  });
});
