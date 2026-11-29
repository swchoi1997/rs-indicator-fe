/**
 * 관리자 '관심 종목 추가' (015): 코드 형식 · 종목 확인 결과에 따른 추가 가능 여부 · 출처별 상태 · 모으는 곳
 */

import { describe, it, expect } from './harness.ts';
import { collectSources, decideStockAdd, firstPickable, isStockCodeFormat, normalizeStockCode, searchNote, shouldSearchStocks, sourceLine } from '../src/components/admin/collection/stockAdd.ts';
import type { StockPreviewResult, StockPreviewSource, StockSearchItem } from '../src/api/types.ts';

const src = (over: Partial<StockPreviewSource> = {}): StockPreviewSource => ({
  key: 'krx',
  label: 'KRX 정규장 (FDR)',
  count: 2,
  latest_date: '20261125',
  points: [
    { date: '20261124', value: 165000 },
    { date: '20261125', value: 166900 },
  ],
  error: null,
  ...over,
});
const found = (over: Partial<StockPreviewResult> = {}): StockPreviewResult => ({
  code: '005930',
  found: true,
  name: '삼성전자',
  market: 'KOSPI',
  listing_error: null,
  sources: [src({ key: 'toss', label: '토스 통합 (NXT+KRX)' }), src()],
  ...over,
});
const decide = (code: string, result: StockPreviewResult | null, name = '삼성전자', market = 'KOSPI') => decideStockAdd({ code, result, name, market });

describe('종목 코드 형식', () => {
  it('공백 제거·대문자', () => {
    expect(normalizeStockCode(' brk.b ')).toBe('BRK.B');
  });
  it('국내 6자리(영문 섞여도 숫자 1개 이상), 미국 영문 티커', () => {
    expect(isStockCodeFormat('005930')).toBe(true);
    expect(isStockCodeFormat('0001A0')).toBe(true);
    expect(isStockCodeFormat('AAPL')).toBe(true);
    expect(isStockCodeFormat('BRK.B')).toBe(true);
    expect(isStockCodeFormat('12345')).toBe(false);
    expect(isStockCodeFormat('삼성')).toBe(false);
    expect(isStockCodeFormat('')).toBe(false);
  });
});

describe('추가 가능 여부', () => {
  it('확인 전에는 추가 못 함', () => {
    const d = decide('005930', null);
    expect(d.canAdd).toBe(false);
    expect(d.blocker).toBe("'확인'을 눌러 종목을 먼저 확인하세요.");
  });
  it('확인한 뒤 코드를 바꾸면 다시 확인해야 함', () => {
    expect(decide('000660', found()).canAdd).toBe(false);
    expect(decide(' 005930 ', found()).canAdd).toBe(true);
  });
  it('형식이 틀리면 형식 안내', () => {
    expect(decide('12345', null).blocker).toBe('국내 종목은 6자리 코드(예: 005930), 미국 종목은 영문 티커(예: AAPL)로 입력하세요.');
  });
  it('목록에 없는 코드는 막음', () => {
    const d = decide('999990', found({ code: '999990', found: false, name: null, market: null, sources: [] }));
    expect(d.canAdd).toBe(false);
    expect(d.blocker).toBe('종목 목록에 없는 코드입니다. 코드를 다시 확인하세요.');
    expect(d.manual).toBe(false);
  });
  it('목록에서 찾으면 추가 가능, 경고 없음', () => {
    const d = decide('005930', found());
    expect(d).toEqual({ canAdd: true, blocker: null, warnings: [], manual: false });
  });
  it('토스 시세만 실패하면 경고만, 추가는 됨', () => {
    const d = decide('005930', found({ sources: [src({ key: 'toss', label: '토스 통합 (NXT+KRX)', count: 0, points: [], latest_date: null, error: '운영 환경이 아니면, 토큰 발급이 불가능합니다.' }), src()] }));
    expect(d.canAdd).toBe(true);
    expect(d.warnings).toEqual(['시세를 받지 못한 곳이 있습니다. 추가는 되고, 정기 수집 때 다시 받습니다.']);
  });
  it('목록 조회가 실패하면 직접 입력으로 추가 가능 (경고)', () => {
    const r = found({ found: false, name: null, market: null, listing_error: 'listing failure' });
    const d = decide('005930', r, '삼성전자', 'KOSPI');
    expect(d.canAdd).toBe(true);
    expect(d.manual).toBe(true);
    expect(d.warnings).toEqual(['종목 목록을 불러오지 못해 이름과 시장을 확인하지 못했습니다. 직접 입력하면 추가할 수 있습니다.']);
    expect(decide('005930', r, '  ', 'KOSPI').blocker).toBe('종목명을 입력하세요.');
  });
  it('국내 코드에 미국 시장(또는 반대)을 고르면 막음', () => {
    expect(decide('005930', found(), '삼성전자', 'NASDAQ').blocker).toBe('국내 종목은 KOSPI·KOSDAQ·KONEX 중에서 고르세요.');
    const aapl = found({ code: 'AAPL', name: 'Apple Inc.', market: 'NASDAQ', sources: [src({ key: 'toss', label: '토스' })] });
    expect(decide('AAPL', aapl, 'Apple Inc.', 'KOSPI').blocker).toBe('미국 종목은 NASDAQ·NYSE·AMEX 중에서 고르세요.');
    expect(decide('AAPL', aapl, 'Apple Inc.', 'NYSE').canAdd).toBe(true);
  });
});

describe('출처별 한 줄', () => {
  it('받음: 최근 값과 날짜', () => {
    expect(sourceLine(src())).toEqual({ tone: 'ok', text: '최근 166,900 · 2026-11-25' });
  });
  it('실패: 받지 못함', () => {
    expect(sourceLine(src({ count: 0, points: [], latest_date: null, error: 'x' }))).toEqual({ tone: 'warn', text: '지금은 받지 못했습니다' });
  });
  it('값 없음', () => {
    expect(sourceLine(src({ count: 0, points: [], latest_date: null }))).toEqual({ tone: 'warn', text: '최근 값이 없습니다' });
  });
});

describe('미국 종목 확인 (TradingView, TODO 025)', () => {
  it('토스 시세를 못 받아도 경고하지 않음 (미국은 수집하지 않음)', () => {
    const aapl = found({ code: 'AAPL', name: 'Apple Inc.', market: 'NASDAQ', sources: [src({ key: 'toss', label: '토스', count: 0, points: [], latest_date: null, error: 'token' })] });
    const d = decide('AAPL', aapl, 'Apple Inc.', 'NASDAQ');
    expect(d.canAdd).toBe(true);
    expect(d.warnings).toEqual([]);
  });
});

describe('모으는 곳 (정기 수집 일정)', () => {
  it('국내는 세 곳', () => {
    expect(collectSources('KOSDAQ').map((s) => s.jobId)).toEqual(['sync_tracked_stock_candles', 'sync_tracked_stock_candles_krw', 'sync_stock_daily_trends']);
  });
  it('미국은 모으지 않음 (TradingView 차트로 보여 줌, TODO 025)', () => {
    expect(collectSources('NYSE')).toEqual([]);
  });
});

// 016 이름으로 찾기
const cand = (code: string, name: string, tracked = false): StockSearchItem => ({ stock_code: code, stock_name: name, market: 'KOSPI', tracked });

describe('이름으로 찾기: 언제 찾나', () => {
  it('글자가 있으면 찾음 (이름 · 코드 일부 모두)', () => {
    expect(shouldSearchStocks('삼성', null)).toBe(true);
    expect(shouldSearchStocks(' 0059 ', null)).toBe(true);
    expect(shouldSearchStocks('apple', null)).toBe(true);
  });
  it('빈칸이나 50자 넘으면 찾지 않음', () => {
    expect(shouldSearchStocks('', null)).toBe(false);
    expect(shouldSearchStocks('   ', null)).toBe(false);
    expect(shouldSearchStocks('가'.repeat(51), null)).toBe(false);
  });
  it('고른(확인한) 코드 그대로면 목록을 다시 띄우지 않음', () => {
    expect(shouldSearchStocks('005930', '005930')).toBe(false);
    expect(shouldSearchStocks('aapl', 'AAPL')).toBe(false);
    expect(shouldSearchStocks('00593', '005930')).toBe(true);
  });
});

describe('이름으로 찾기: 엔터로 고를 후보', () => {
  it('이미 추가한 종목은 건너뛰고 첫 후보', () => {
    expect(firstPickable([cand('005930', '삼성전자', true), cand('005935', '삼성전자우')])?.stock_code).toBe('005935');
  });
  it('고를 수 있는 후보가 없으면 null', () => {
    expect(firstPickable([cand('005930', '삼성전자', true)])).toBe(null);
    expect(firstPickable([])).toBe(null);
  });
});

describe('이름으로 찾기: 안내 문구', () => {
  it('목록을 아직 받지 않음', () => {
    expect(searchNote({ state: 'done', items: [], listingCount: 0 })).toBe('종목 목록을 아직 받지 않았습니다 (매일 아침 갱신). 코드로 입력하고 확인을 누르세요.');
  });
  it('찾는 종목 없음', () => {
    expect(searchNote({ state: 'done', items: [], listingCount: 9414 })).toBe('찾는 종목이 없습니다. 코드로 입력해 보세요.');
  });
  it('오류', () => {
    expect(searchNote({ state: 'error', items: [], listingCount: 0 })).toBe('종목을 찾지 못했습니다. 코드로 입력해 보세요.');
  });
  it('후보가 있거나 찾는 중이면 문구 없음', () => {
    expect(searchNote({ state: 'done', items: [cand('005930', '삼성전자')], listingCount: 9414 })).toBe(null);
    expect(searchNote({ state: 'loading', items: [], listingCount: 0 })).toBe(null);
  });
});
