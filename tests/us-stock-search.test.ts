/**
 * 미국 증시 '다른 종목 보기' (TODO 027): 찾기 입력 · 후보 이동 · 고른 결과 · 안내 문구
 */
import { describe, it, expect } from './harness.ts';
import { moveActive, parseUsSymbol, pickResult, searchNote, searchQuery, toUsSymbol } from '../src/components/views/usStockSearchModel.ts';

describe('찾을 말', () => {
  it('앞뒤 공백을 지우고, 공백만 있으면 빈 값', () => {
    expect(searchQuery('  appl ')).toBe('appl');
    expect(searchQuery('   ')).toBe('');
  });
  it('50자까지만', () => {
    expect(searchQuery('A'.repeat(60)).length).toBe(50);
  });
});

describe('후보 이동 (↑↓)', () => {
  it('처음 누르면 ↓는 첫 후보, ↑는 마지막 후보', () => {
    expect(moveActive(-1, 3, 1)).toBe(0);
    expect(moveActive(-1, 3, -1)).toBe(2);
  });
  it('끝에서 처음으로 돌아감', () => {
    expect(moveActive(2, 3, 1)).toBe(0);
    expect(moveActive(0, 3, -1)).toBe(2);
  });
  it('후보가 없으면 -1', () => {
    expect(moveActive(0, 0, 1)).toBe(-1);
  });
});

describe('고른 후보 처리', () => {
  const defaults = ['NVDA', 'GOOGL', 'ORCL'];
  it('기본 종목이면 그 종목으로 이동', () => {
    expect(pickResult({ stock_code: 'nvda', stock_name: 'NVIDIA Corporation', market: 'NASDAQ' }, defaults)).toEqual({ kind: 'default', code: 'NVDA' });
  });
  it('아니면 잠깐 보는 종목 (코드는 대문자)', () => {
    expect(pickResult({ stock_code: 'aapl', stock_name: 'Apple Inc.', market: 'NASDAQ' }, defaults)).toEqual({
      kind: 'temp',
      stock: { code: 'AAPL', name: 'Apple Inc.', market: 'NASDAQ' },
    });
  });
});

describe('안내 문구', () => {
  it('처음 찾는 중', () => {
    expect(searchNote('loading', 0)).toBe('찾는 중...');
    expect(searchNote('loading', 3)).toBe(null);
  });
  it('결과 없음·오류', () => {
    expect(searchNote('done', 0)).toBe('찾는 종목이 없습니다. 티커나 영문 이름으로 찾아 보세요.');
    expect(searchNote('error', 0)).toBe('종목을 찾지 못했습니다. 잠시 후 다시 시도하세요.');
  });
  it('결과가 있거나 아직 안 찾았으면 없음', () => {
    expect(searchNote('done', 2)).toBe(null);
    expect(searchNote('idle', 0)).toBe(null);
  });
});

describe("'다른 종목 보기' 주소 symbol (029)", () => {
  it('시장:티커를 읽음 (소문자·공백 허용)', () => {
    expect(parseUsSymbol('NASDAQ:AAPL')).toEqual({ market: 'NASDAQ', code: 'AAPL' });
    expect(parseUsSymbol(' nyse:brk.b ')).toEqual({ market: 'NYSE', code: 'BRK.B' });
    expect(parseUsSymbol('AMEX:IMO')).toEqual({ market: 'AMEX', code: 'IMO' });
  });
  it('고르기 전 기본값·미국 밖 시장·이상한 값은 null', () => {
    expect(parseUsSymbol('US_OTHER')).toBe(null);
    expect(parseUsSymbol('KRX:005930')).toBe(null);
    expect(parseUsSymbol('NASDAQ:<b>')).toBe(null);
    expect(parseUsSymbol('NASDAQ:1ABC')).toBe(null);
    expect(parseUsSymbol('NASDAQ:AAPL:X')).toBe(null);
    expect(parseUsSymbol('')).toBe(null);
    expect(parseUsSymbol(null)).toBe(null);
  });
  it('시장·티커 → symbol', () => {
    expect(toUsSymbol('nasdaq', ' aapl ')).toBe('NASDAQ:AAPL');
    expect(parseUsSymbol(toUsSymbol('NYSE', 'ORCL'))).toEqual({ market: 'NYSE', code: 'ORCL' });
  });
});
