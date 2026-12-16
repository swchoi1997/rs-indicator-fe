// 팻말 아래 가격 (TODO 104): 언제 받을지, 받은 값을 팻말 가격으로 바꾸기 (순수 함수, 시험 가능)
import type { UsQuote } from '../../../api/types';
import type { PicketPrice } from './templeAnt';
import { splitSign } from './templeModel.ts';

/** 보이는 팻말이 있으면 이 간격으로 다시 받음 (서버도 1분마다 채움) */
export const QUOTE_REFRESH_MS = 60_000;
/** 새 팻말이 보이면 바로 받되, 이보다 자주는 아님 (팻말이 자주 바뀌어도 요청이 몰리지 않게) */
export const QUOTE_NEW_SIGN_MIN_MS = 3_000;
/** 처음 찾은 종목은 서버가 아직 값을 못 채웠을 수 있어 이 간격으로 몇 번 더 받음 */
export const QUOTE_RETRY_MS = 15_000;
export const QUOTE_RETRY_MAX = 3;
/** 한 번에 찾는 종목 수 (서버 최대와 같음) */
export const QUOTE_MAX = 40;
/** 이 간격마다 받을 때인지 봄 */
export const QUOTE_TICK_MS = 2_000;

const US_MARKETS = new Set(['NASDAQ', 'NYSE', 'AMEX']);

/** 팻말들 → 받을 미국 티커 (겹침 없이, 정렬, 최대 QUOTE_MAX) */
export function quoteSymbols(signs: readonly string[]): string[] {
  const out = new Set<string>();
  for (const sign of signs) {
    const { market, ticker } = splitSign(sign);
    if (US_MARKETS.has(market) && ticker) out.add(ticker.toUpperCase());
  }
  return [...out].sort().slice(0, QUOTE_MAX);
}

export interface QuoteFetchState {
  /** 마지막으로 받기 시작한 시각 (ms). 아직 없으면 null */
  lastAt: number | null;
  /** 마지막으로 찾은 티커들 */
  asked: ReadonlySet<string>;
  /** 마지막 응답에서 값이 없던 티커 수 */
  missing: number;
  /** 값이 없어 다시 받은 횟수 (찾는 티커가 바뀌거나 1분 받기 때 0) */
  retries: number;
}

export const QUOTE_FETCH_START: QuoteFetchState = { lastAt: null, asked: new Set(), missing: 0, retries: 0 };

export type QuoteFetchReason = 'first' | 'refresh' | 'new' | 'retry';

/** 지금 받을 때인지 (받을 이유, 아니면 null). 보이는 팻말이 없으면 받지 않음 */
export function quoteFetchDue(s: QuoteFetchState, wanted: readonly string[], now: number): QuoteFetchReason | null {
  if (wanted.length === 0) return null;
  if (s.lastAt === null) return 'first';
  const elapsed = now - s.lastAt;
  if (elapsed >= QUOTE_REFRESH_MS) return 'refresh';
  if (elapsed >= QUOTE_NEW_SIGN_MIN_MS && wanted.some((t) => !s.asked.has(t))) return 'new';
  if (elapsed >= QUOTE_RETRY_MS && s.missing > 0 && s.retries < QUOTE_RETRY_MAX) return 'retry';
  return null;
}

/** 받기 시작할 때의 다음 상태 */
export function quoteFetchStarted(s: QuoteFetchState, wanted: readonly string[], now: number, reason: QuoteFetchReason): QuoteFetchState {
  return { lastAt: now, asked: new Set(wanted), missing: s.missing, retries: reason === 'retry' ? s.retries + 1 : 0 };
}

/**
 * 받은 값을 이전 가격에 합침 (티커 → 가격). 응답에 없는 티커는 이전 값을 그대로 둠
 * (서버가 잠깐 못 받아도 마지막 값 유지). 바뀐 게 없으면 prev 를 그대로 돌려줌
 */
export function mergeQuotes(prev: ReadonlyMap<string, PicketPrice>, quotes: readonly UsQuote[]): ReadonlyMap<string, PicketPrice> {
  let next: Map<string, PicketPrice> | null = null;
  for (const q of quotes) {
    if (!Number.isFinite(q.price)) continue;
    const price: PicketPrice = { price: q.price, changePct: q.change_pct, closed: q.market_state !== 'REGULAR' };
    const old = prev.get(q.symbol);
    if (old && old.price === price.price && old.changePct === price.changePct && old.closed === price.closed) continue;
    next ??= new Map(prev);
    next.set(q.symbol, price);
  }
  return next ?? prev;
}

/** 찾은 티커 중 응답에 값이 없던 수 */
export function countMissing(wanted: readonly string[], quotes: readonly UsQuote[]): number {
  const got = new Set(quotes.map((q) => q.symbol));
  return wanted.filter((t) => !got.has(t)).length;
}
