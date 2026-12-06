/**
 * 미국 관심 종목 TradingView 차트 (TODO 025): 심볼 · 내 설정 읽기 · 위젯 설정
 */
import { describe, it, expect } from './harness.ts';
import { DEFAULT_PREFS, STUDIES, loadChartPrefs, samePrefs, studySummary, tvSymbol, widgetConfig, tvSymbolUrl } from '../src/components/views/tradingViewModel.ts';

describe('TradingView 심볼', () => {
  it('시장 접두어 + 코드', () => {
    expect(tvSymbol('NASDAQ', 'nvda')).toBe('NASDAQ:NVDA');
    expect(tvSymbol('nyse', 'ORCL')).toBe('NYSE:ORCL');
    expect(tvSymbol('AMEX', 'IMO')).toBe('AMEX:IMO');
  });
  it('시장을 모르면 코드만 (TradingView가 찾음)', () => {
    expect(tvSymbol(null, 'AAPL')).toBe('AAPL');
  });
  it('TradingView 종목 페이지 주소', () => {
    expect(tvSymbolUrl('NASDAQ:NVDA')).toBe('https://www.tradingview.com/symbols/NASDAQ-NVDA/');
  });
});

describe('내 차트 설정 읽기', () => {
  it('저장된 값이 없거나 깨지면 기본값', () => {
    expect(loadChartPrefs(null)).toEqual(DEFAULT_PREFS);
    expect(loadChartPrefs('{oops')).toEqual(DEFAULT_PREFS);
    expect(loadChartPrefs('"text"')).toEqual(DEFAULT_PREFS);
  });
  it('알 수 없는 값은 버리고 아는 값만', () => {
    const p = loadChartPrefs(JSON.stringify({ interval: 'W', style: 'x', studies: ['rsi', 'hack', 'rsi', 'macd'] }));
    expect(p).toEqual({ interval: 'W', style: DEFAULT_PREFS.style, studies: ['rsi', 'macd'] });
  });
  it('보조지표를 모두 끈 상태도 유지', () => {
    expect(loadChartPrefs(JSON.stringify({ interval: 'D', style: 'line', studies: [] })).studies).toEqual([]);
  });
});

describe('위젯 설정', () => {
  it('내 설정·테마를 위젯 값으로', () => {
    const c = widgetConfig({ interval: '60', style: 'area', studies: ['volume', 'ma', 'rsi'] }, 'NASDAQ:NVDA', 'dark');
    expect(c.symbol).toBe('NASDAQ:NVDA');
    expect(c.interval).toBe('60');
    expect(c.style).toBe('3');
    expect(c.theme).toBe('dark');
    expect(c.hide_volume).toBe(false);
    expect(c.studies).toEqual(['MASimple@tv-basicstudies', 'RSI@tv-basicstudies']);
    expect(c.locale).toBe('kr');
    expect(c.timezone).toBe('Asia/Seoul');
    expect(c.allow_symbol_change).toBe(false);
  });
  it('거래량을 끄면 hide_volume', () => {
    expect(widgetConfig({ ...DEFAULT_PREFS, studies: [] }, 'NYSE:ORCL', 'light').hide_volume).toBe(true);
  });
  it('데스크톱은 위젯 도구줄을 그대로 둠', () => {
    const c = widgetConfig(DEFAULT_PREFS, 'NASDAQ:NVDA', 'light');
    expect(c.hide_top_toolbar).toBe(false);
    expect(c.hide_side_toolbar).toBe(false);
  });
  it('모바일(compact)은 위쪽 도구줄·그리기 막대를 숨기고 보조지표는 그대로 (TODO 041)', () => {
    const c = widgetConfig({ ...DEFAULT_PREFS, studies: ['ma', 'rsi'] }, 'NASDAQ:NVDA', 'dark', true);
    expect(c.hide_top_toolbar).toBe(true);
    expect(c.hide_side_toolbar).toBe(true);
    expect(c.studies).toEqual(['MASimple@tv-basicstudies', 'RSI@tv-basicstudies']);
  });
});

describe('차트 도구모음 (TODO 026)', () => {
  it('보조지표마다 한 줄 설명', () => {
    expect(STUDIES.every((st) => st.desc.length > 0 && st.desc.length <= 14)).toBe(true);
  });
  it('켜진 보조지표 이름 (목록 순서대로)', () => {
    expect(studySummary(['rsi', 'volume'])).toBe('거래량 · RSI');
    expect(studySummary([])).toBe('없음');
  });
  it('설정이 같은지 (지표 순서는 무시)', () => {
    expect(samePrefs(DEFAULT_PREFS, { interval: 'D', style: 'candles', studies: ['ma', 'volume'] })).toBe(true);
    expect(samePrefs(DEFAULT_PREFS, { ...DEFAULT_PREFS, studies: ['volume'] })).toBe(false);
    expect(samePrefs(DEFAULT_PREFS, { ...DEFAULT_PREFS, interval: 'W' })).toBe(false);
  });
});
