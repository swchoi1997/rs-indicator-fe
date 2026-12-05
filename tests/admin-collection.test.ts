/**
 * 관리자 수집 대상: 수집 가능 목록 드롭다운·수집 방식 안내·스케줄 문장 (순수 함수)
 */

import { describe, it, expect } from './harness.ts';
import { describeSchedule } from '../src/utils/schedule.ts';
import {
  catalogOptionLabel,
  collectMethodSummary,
  formFromCatalogItem,
  groupCatalog,
  isClosedCodeList,
} from '../src/components/admin/sourceCatalog.ts';
import type { AdminBatchSchedule, AdminDataCatalog, SourceCatalogItem, SourceForm } from '../src/api/types.ts';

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

  it('groups by category in server order and omits hidden rows', () => {
    const groups = groupCatalog(list, '');
    expect(groups.map((g) => g.category)).toEqual(['물가', '고용']);
    expect(groups[1].items.map((i) => i.code)).toEqual(['UNRATE', 'PAYEMS']);
  });

  it('filters by Korean name, code or English name, ignoring case', () => {
    expect(groupCatalog(list, '고용자').flatMap((g) => g.items.map((i) => i.code))).toEqual(['PAYEMS']);
    expect(groupCatalog(list, 'cpiau').flatMap((g) => g.items.map((i) => i.code))).toEqual(['CPIAUCSL']);
    expect(groupCatalog(list, 'nonfarm').flatMap((g) => g.items.map((i) => i.code))).toEqual(['PAYEMS']);
    expect(groupCatalog(list, '없는말')).toEqual([]);
  });

  it('labels already-added items', () => {
    expect(catalogOptionLabel(list[0])).toBe('미국 소비자물가지수 (CPI) · CPIAUCSL');
    expect(catalogOptionLabel(list[1])).toBe('미국 실업률 · UNRATE (이미 추가됨)');
  });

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

describe('Admin collection: collection method summary', () => {
  const source = { provider: 'FRED', collect_job: 'sync_fred_macro', collect_note: '값 하나짜리 시계열' } as SourceForm;
  const schedule = { job_id: 'sync_fred_macro', day_of_week: 'mon-sat', hour: '7,19', minute: '10', is_enabled: true } as AdminBatchSchedule;
  const job = { job_id: 'sync_fred_macro', has_schedule: true, is_enabled: true, day_of_week: 'mon-sat', hour: '7,19', minute: '10', next_run_at: null, last_run: null };
  const catalog = {
    generated_at: '',
    groups: [],
    providers: [],
    datasets: [
      { key: 'macro:US_UNRATE', group: 'MACRO', label: '미국 실업률', target: null, sources: [{ provider: 'FRED', external_code: 'UNRATE', latest_date: null, job }], latest_date: null, menu_items: [], warnings: [] },
      { key: 'macro:RATE_US', group: 'MACRO', label: '미국 기준금리', target: null, sources: [{ provider: 'FRED', external_code: 'DFEDTARU', latest_date: null, job: { ...job, job_id: 'sync_policy_rates' } }], latest_date: null, menu_items: [], warnings: [] },
    ],
  } as AdminDataCatalog;

  it('counts only datasets collected by the provider job and describes its schedule', () => {
    const s = collectMethodSummary(source, catalog, [schedule]);
    expect(s.jobId).toBe('sync_fred_macro');
    expect(s.schedule).toBe('월–토 07:10, 19:10');
    expect(s.datasets.map((d) => d.label)).toEqual(['미국 실업률']);
  });

  it('reports a missing or disabled schedule', () => {
    expect(collectMethodSummary(source, catalog, []).schedule).toBe('스케줄 없음');
    expect(collectMethodSummary(source, catalog, [{ ...schedule, is_enabled: false }]).schedule).toBe('스케줄 꺼짐');
  });

  it('works before the catalog and schedules load', () => {
    const s = collectMethodSummary(source, null, null);
    expect(s.datasets).toEqual([]);
    expect(s.schedule).toBe(null);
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
