// 오늘의 투표 화면 규칙 (TODO 055, 카드 문장은 057). 순수 함수, tests/vote-model.test.ts
import dayjs from 'dayjs';
import type { VoteCounts, VoteQuestion, VoteToday } from '../../api/types';

export const VOTE_POPUP_SHOWN_KEY = 'vote_popup_shown_on';
export const LINK_QUERY_KEY = 'link';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** 'YYYYMMDD' → '12/7(월)' */
export function shortDate(ymd: string): string {
  const y = Number(ymd.slice(0, 4));
  const m = Number(ymd.slice(4, 6));
  const d = Number(ymd.slice(6, 8));
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${m}/${d}(${WEEKDAYS[wd]})`;
}

/** 'YYYY-MM-DD HH:MM:SS' → '12/7(월) 23:30' */
export function shortDateTime(dt: string): string {
  return `${shortDate(dt.slice(0, 10).replace(/-/g, ''))} ${dt.slice(11, 16)}`;
}

export function formatClose(q: Pick<VoteQuestion, 'target_type' | 'base_close'>, value: number = q.base_close): string {
  const digits = q.target_type === 'STOCK' ? 0 : 2;
  return value.toLocaleString('ko-KR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/**
 * 채점하는 장이 '언제'인지 보는 사람의 오늘 기준으로: '오늘 밤에' · '내일' · '월요일에' · '12/14(월)에'
 * closesAt = 투표 마감(= 그 장 시작, 한국 시간). 18시 이후 시작이면 '밤'(미국장)
 */
export function relativeSessionPhrase(closesAt: string, now: Date): string {
  const c = dayjs(closesAt);
  const diff = c.startOf('day').diff(dayjs(now).startOf('day'), 'day');
  const night = c.hour() >= 18;
  if (diff <= 0) return night ? '오늘 밤에' : '오늘';
  if (diff === 1) return night ? '내일 밤에' : '내일';
  if (diff < 7) return `${WEEKDAYS[c.day()]}요일에`;
  return `${shortDate(c.format('YYYYMMDD'))}에`;
}

/** 카드 머리말 두 줄: 이름 + 질문 ('나스닥,' / '오늘 밤에 오를까요?') */
export function voteHeadline(
  q: Pick<VoteQuestion, 'target_name' | 'closes_at' | 'result_min_date' | 'result' | 'result_date'>,
  isOpen: boolean,
  now: Date
): { name: string; ask: string } {
  const name = `${q.target_name},`;
  if (isOpen) return { name, ask: `${relativeSessionPhrase(q.closes_at, now)} 오를까요?` };
  if (!q.result) return { name, ask: `${shortDate(q.result_min_date)} 결과를 기다리고 있어요` };
  const when = shortDate(q.result_date ?? q.result_min_date);
  if (q.result === 'UP') return { name, ask: `${when}에 올랐어요` };
  if (q.result === 'DOWN') return { name, ask: `${when}에 내렸어요` };
  return { name, ask: `${when}에 거의 그대로였어요` };
}

/** 마감까지 남은 시간: '1일 3시간 남음' · '5시간 12분 남음' · '12분 남음' · '투표 마감' */
export function countdownLabel(closesAt: string, now: Date): string {
  const minutes = Math.ceil(dayjs(closesAt).diff(dayjs(now), 'second') / 60);
  if (minutes <= 0) return '투표 마감';
  const d = Math.floor(minutes / 1440);
  const h = Math.floor((minutes % 1440) / 60);
  const m = minutes % 60;
  if (d > 0) return `${d}일 ${h}시간 남음`;
  if (h > 0) return `${h}시간 ${m}분 남음`;
  return `${m}분 남음`;
}

/** 등락률 표시: '▲1.24%' · '▼0.50%' · '0.00%' (null 이면 null) */
export function formatChange(pct: number | null): string | null {
  if (pct === null) return null;
  const arrow = pct > 0 ? '▲' : pct < 0 ? '▼' : '';
  return `${arrow}${Math.abs(pct).toFixed(2)}%`;
}

/**
 * 관리자 미리보기용 대략의 투표 마감 시각 (TODO 057). 실제 값은 배치가 만든다.
 * 국내: 그날 16:50 출제 → 다음 평일 09:00 / 미국: 그날 07:50 출제 → 그날 23:30 (서머타임 무시)
 */
export function approxPreviewTimes(ymd: string, market: string): { now: Date; closesAt: string } {
  const day = dayjs(`${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`);
  if (market === 'US') {
    return { now: day.hour(7).minute(50).toDate(), closesAt: day.format('YYYY-MM-DD 23:30:00') };
  }
  let next = day.add(1, 'day');
  while (next.day() === 0 || next.day() === 6) next = next.add(1, 'day');
  return { now: day.hour(16).minute(50).toDate(), closesAt: next.format('YYYY-MM-DD 09:00:00') };
}

export function marketLabel(market: string): string {
  return market === 'US' ? '미국장' : '국내장';
}

/** 상승·하락 비율 (%) — 표가 없으면 null */
export function splitPct(counts: VoteCounts | null): { up: number; down: number; total: number } | null {
  if (!counts) return null;
  const total = counts.up + counts.down;
  if (total === 0) return { up: 0, down: 0, total };
  const up = Math.round((counts.up / total) * 100);
  return { up, down: 100 - up, total };
}

export function resultLabel(result: VoteQuestion['result']): string {
  if (result === 'UP') return '상승';
  if (result === 'DOWN') return '하락';
  if (result === 'FLAT') return '보합';
  return '채점 전';
}

/** 그날 처음 들어왔고, 열린 문제가 있고, 아직 안 했으면 팝업 */
export function shouldShowVotePopup(today: VoteToday | null, shownOn: string | null, todayIso: string): boolean {
  if (!today?.enabled || !today.question || !today.is_open || today.my_vote) return false;
  return shownOn !== todayIso;
}

/** '이어하기' 주소: 사이트 첫 화면 + ?link=토큰 */
export function buildLinkUrl(origin: string, token: string): string {
  return `${origin}/?${LINK_QUERY_KEY}=${encodeURIComponent(token)}`;
}

export function readLinkToken(search: string): string | null {
  const t = new URLSearchParams(search).get(LINK_QUERY_KEY);
  return t && t.length >= 10 && t.length <= 100 ? t : null;
}
