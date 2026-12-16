/**
 * 주식 기도원 팻말 아래 가격 (TODO 104): 받을 종목, 받을 때, 받은 값 합치기
 */

import { describe, it, expect } from './harness.ts';
import type { UsQuote } from '../src/api/types.ts';
import {
  QUOTE_FETCH_START,
  QUOTE_MAX,
  QUOTE_NEW_SIGN_MIN_MS,
  QUOTE_REFRESH_MS,
  QUOTE_RETRY_MAX,
  QUOTE_RETRY_MS,
  countMissing,
  mergeQuotes,
  quoteFetchDue,
  quoteFetchStarted,
  quoteSymbols,
} from '../src/components/fun/temple/templeSignPrices.ts';

const q = (symbol: string, price: number, change_pct: number | null, market_state = 'REGULAR'): UsQuote => ({
  symbol,
  price,
  prev_close: null,
  change_pct,
  market_state,
  trade_date: '20261211',
  as_of: '2026-12-12 00:00:00',
});

describe('팻말 가격: 받을 종목', () => {
  it('미국 시장 팻말의 티커만, 겹침 없이 정렬, 최대 40개', () => {
    expect(quoteSymbols(['NASDAQ:NVDA', 'NASDAQ:AAPL', 'NYSE:BRK.B', 'NASDAQ:AAPL', 'KRX:005930', 'AAPL'])).toEqual(['AAPL', 'BRK.B', 'NVDA']);
    expect(quoteSymbols([])).toEqual([]);
    const many = Array.from({ length: 50 }, (_, i) => `NYSE:T${String(i).padStart(2, '0')}`);
    expect(quoteSymbols(many).length).toBe(QUOTE_MAX);
  });
});

describe('팻말 가격: 받을 때', () => {
  it('보이는 팻말이 없으면 받지 않고, 처음엔 바로', () => {
    expect(quoteFetchDue(QUOTE_FETCH_START, [], 0)).toBe(null);
    expect(quoteFetchDue(QUOTE_FETCH_START, ['AAPL'], 0)).toBe('first');
  });

  it('1분마다, 새 팻말은 바로(3초 간격 안에선 기다림)', () => {
    const s = quoteFetchStarted(QUOTE_FETCH_START, ['AAPL'], 1000, 'first');
    expect(quoteFetchDue(s, ['AAPL'], 1000 + QUOTE_REFRESH_MS - 1)).toBe(null);
    expect(quoteFetchDue(s, ['AAPL'], 1000 + QUOTE_REFRESH_MS)).toBe('refresh');
    expect(quoteFetchDue(s, ['AAPL', 'MSFT'], 1000 + QUOTE_NEW_SIGN_MIN_MS - 1)).toBe(null);
    expect(quoteFetchDue(s, ['AAPL', 'MSFT'], 1000 + QUOTE_NEW_SIGN_MIN_MS)).toBe('new');
    // 팻말이 줄기만 하면 새로 받지 않음
    const two = quoteFetchStarted(s, ['AAPL', 'MSFT'], 5000, 'new');
    expect(quoteFetchDue(two, ['AAPL'], 9000)).toBe(null);
  });

  it('값이 없던 종목은 15초마다 3번까지 더 받음', () => {
    let s = quoteFetchStarted(QUOTE_FETCH_START, ['NEW'], 0, 'first');
    s = { ...s, missing: 1 };
    let t = 0;
    for (let i = 0; i < QUOTE_RETRY_MAX; i++) {
      t += QUOTE_RETRY_MS;
      expect(quoteFetchDue(s, ['NEW'], t)).toBe('retry');
      s = { ...quoteFetchStarted(s, ['NEW'], t, 'retry'), missing: 1 };
    }
    expect(quoteFetchDue(s, ['NEW'], t + QUOTE_RETRY_MS)).toBe(null);
    expect(quoteFetchDue(s, ['NEW'], t + QUOTE_REFRESH_MS)).toBe('refresh');
    expect(quoteFetchStarted(s, ['NEW'], t + QUOTE_REFRESH_MS, 'refresh').retries).toBe(0);
  });
});

describe('팻말 가격: 받은 값 합치기', () => {
  it('정규장이 아니면 종가, 응답에 없는 종목은 마지막 값 유지, 같으면 그대로', () => {
    const a = mergeQuotes(new Map(), [q('AAPL', 189.32, 1.24), q('MSFT', 410, -0.5, 'CLOSED')]);
    expect(a.get('AAPL')).toEqual({ price: 189.32, changePct: 1.24, closed: false });
    expect(a.get('MSFT')).toEqual({ price: 410, changePct: -0.5, closed: true });
    const b = mergeQuotes(a, [q('AAPL', 190, 1.5)]);
    expect(b.get('AAPL')!.price).toBe(190);
    expect(b.get('MSFT')!.price).toBe(410);
    expect(mergeQuotes(b, [q('AAPL', 190, 1.5)])).toBe(b);
    expect(mergeQuotes(b, [])).toBe(b);
  });

  it('값이 없던 종목 수', () => {
    expect(countMissing(['AAPL', 'NEW'], [q('AAPL', 1, null)])).toBe(1);
    expect(countMissing([], [])).toBe(0);
  });
});
