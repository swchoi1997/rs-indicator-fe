/**
 * 관리자 수집 대상: 수집 가능 목록에서 고른 값·코드 규칙·스케줄 문장 (순수 함수)
 */

import { describe, it, expect } from './harness.ts';
import { describeSchedule } from '../src/utils/schedule.ts';
import {
  formFromCatalogItem,
  isClosedCodeList,
} from '../src/components/admin/sourceCatalog.ts';
import type { SourceCatalogItem } from '../src/api/types.ts';

const item = (over: Partial<SourceCatalogItem>): SourceCatalogItem => ({
  provider: 'FRED',
  code: 'UNRATE',
  name: '미국 실업률',
  name_en: 'Unemployment Rate',
  category: '고용',
  unit: '%',
  cadence: 'M',
  symbol_suggest: 'US_UNRATE',
  description: null,
  origin: 'SEED',
  is_active: true,
  sort_order: 10,
  collected: false,
  ...over,
});

describe('Admin collection: schedule sentence', () => {
  it('few fixed times are listed as HH:MM', () => {
    expect(describeSchedule('mon-sat', '7,19', '10')).toBe('월–토 07:10, 19:10');
    expect(describeSchedule('*', '8', '0')).toBe('매일 08:00');
  });

  it('hour ranges with evenly spaced minutes become an interval', () => {
    expect(describeSchedule('mon-fri', '9-16', '3,33')).toBe('평일 09~16시 30분 간격');
    expect(describeSchedule('mon-fri', '0-23', '3,18,33,48')).toBe('평일 24시간 15분 간격');
    expect(describeSchedule('mon-sat', '22-23,0-6', '1,11,21,31,41,51')).toBe('월–토 22~23시, 00~06시 10분 간격');
  });

  it('one minute every hour', () => {
    expect(describeSchedule('mon-fri', '0-23', '15')).toBe('평일 매시 15분');
    expect(describeSchedule('*', '*', '5')).toBe('매일 매시 5분');
  });

  it('weekend and day lists', () => {
    expect(describeSchedule('sat,sun', '9', '0')).toBe('주말 09:00');
    expect(describeSchedule('mon,wed,fri', '9', '0')).toBe('월·수·금 09:00');
  });

  it('unparseable fields fall back to the raw cron text', () => {
    expect(describeSchedule('mon-fri', '*/2', '0')).toBe('mon-fri · */2시 · 0분');
  });
});

describe('Admin collection: catalog dropdown', () => {
  const list = [
    item({ code: 'CPIAUCSL', name: '미국 소비자물가지수 (CPI)', category: '물가', name_en: 'Consumer Price Index' }),
    item({ code: 'UNRATE', collected: true }),
    item({ code: 'PAYEMS', name: '미국 비농업 고용자 수', name_en: 'All Employees, Total Nonfarm' }),
    item({ code: 'HIDDEN', name: '숨김 항목', is_active: false }),
  ];

  it('fills code, symbol, name and unit from a pick; invalid suggested symbols are left blank', () => {
    expect(formFromCatalogItem(list[0])).toEqual({ code: 'CPIAUCSL', symbol: 'US_UNRATE', name: '미국 소비자물가지수 (CPI)', unit: '%' });
    expect(formFromCatalogItem(item({ provider: 'YFINANCE', code: '^GSPC', symbol_suggest: '^GSPC', name: 'S&P 500', unit: 'pt' }))).toEqual({
      code: '^GSPC',
      symbol: '',
      name: 'S&P 500',
      unit: 'pt',
    });
  });
});

describe('Admin collection: closed code lists', () => {
  it('fixed alternations (Toss indices, Toss bonds) are closed', () => {
    expect(isClosedCodeList('^(KOSPI|KOSDAQ)$')).toBe(true);
    expect(isClosedCodeList('^KR_BOND_(2Y|3Y|5Y|10Y|20Y|30Y)$')).toBe(true);
  });

  it('patterns with classes or repetition (FRED, Yahoo) are open', () => {
    expect(isClosedCodeList('^[A-Z0-9_]{1,30}$')).toBe(false);
    expect(isClosedCodeList('^[A-Za-z0-9^=.\\-]{1,20}$')).toBe(false);
    expect(isClosedCodeList('^KR_BOND_\\d+Y$')).toBe(false);
  });
});
