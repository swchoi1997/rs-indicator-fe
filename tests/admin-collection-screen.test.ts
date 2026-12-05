/**
 * 관리자 '데이터 수집' 화면 (수집 대상 + 배치 관리 통합): 배치별 묶음 · 필터 · 요약 · 예전 링크 (순수 함수)
 */

import { describe, it, expect } from './harness.ts';
import {
  buildCollectionGroups,
  collectionSummary,
  filterCollectionGroups,
  initTaskTakesStockCode,
  backfillTaskOf,
  noBackfillNoteOf,
  jobProblem,
  initYearChoices,
  yearsAgoStart,
  effectivePlacement,
  menuAddedMessage,
  menuPlacements,
} from '../src/components/admin/collection/collectionModel.ts';
import { resolveAdminHash } from '../src/components/admin/adminHash.ts';
import type { AdminBatchSchedule, AdminDataCatalog, CatalogDataset, CatalogJob, CatalogSource, SourceForm } from '../src/api/types.ts';

const job = (job_id: string, over: Partial<CatalogJob> = {}): CatalogJob => ({
  job_id,
  has_schedule: true,
  is_enabled: true,
  day_of_week: 'mon-fri',
  hour: '9',
  minute: '0',
  next_run_at: null,
  last_run: null,
  ...over,
});
const src = (provider: string, code: string | null, jobId: string, over: Partial<CatalogJob> = {}): CatalogSource => ({
  provider,
  external_code: code,
  latest_date: '20261124',
  job: job(jobId, over),
});
const ds = (key: string, group: string, label: string, sources: CatalogSource[], over: Partial<CatalogDataset> = {}): CatalogDataset => ({
  key,
  group,
  label,
  target: null,
  sources,
  latest_date: '20261124',
  menu_items: [],
  warnings: [],
  ...over,
});
const sched = (job_id: string, job_name: string, over: Partial<AdminBatchSchedule> = {}): AdminBatchSchedule => ({
  job_id,
  job_name,
  target_type: null,
  day_of_week: 'mon-fri',
  hour: '9',
  minute: '0',
  is_enabled: true,
  description: null,
  updated_at: null,
  next_update_at: null,
  last_run: null,
  ...over,
});
const form = (provider: string, collect_job: string, storage: 'macro' | 'index', name: string): Pick<SourceForm, 'provider' | 'collect_job' | 'storage' | 'name'> => ({
  provider,
  collect_job,
  storage,
  name,
});

const STOCK_TARGET = (code: string) => ({ kind: 'stock' as const, key: code, is_active: true, editable: true });

const catalog: AdminDataCatalog = {
  generated_at: '2026-11-25 09:00:00',
  groups: [
    { code: 'index', label: '시장 지수' },
    { code: 'macro', label: '거시 지표' },
    { code: 'stock', label: '관심 종목' },
  ],
  providers: [],
  datasets: [
    ds('index:KOSPI', 'index', '코스피', [src('TOSS', 'KOSPI', 'sync_market_indices')]),
    ds('macro:US10Y', 'macro', '미국채 10년', [src('YFINANCE', '^TNX', 'sync_us10y')], {
      target: { kind: 'macro', key: 'US10Y', is_active: true, editable: true },
      warnings: ['LAST_RUN_FAILED'],
    }),
    ds('macro:UNRATE', 'macro', '미국 실업률', [src('FRED', 'UNRATE', 'sync_fred_macro')], {
      target: { kind: 'macro', key: 'US_UNRATE', is_active: false, editable: true },
    }),
    ds('stock:005930', 'stock', '삼성전자 (KOSPI)', [
      src('TOSS', '005930', 'sync_tracked_stock_candles'),
      src('FDR', '005930', 'sync_tracked_stock_candles_krw'),
      src('TOSS', '005930', 'sync_stock_daily_trends'),
    ], { target: STOCK_TARGET('005930'), warnings: ['NO_MENU'] }),
    ds('stock:NVDA', 'stock', '엔비디아 (NASDAQ)', [src('TOSS', 'NVDA', 'sync_tracked_us_stock_candles')], { target: STOCK_TARGET('NVDA') }),
    ds('macro:ORPHAN', 'macro', '배치 없는 지표', [], { warnings: ['NO_JOB'] }),
  ],
};

const schedules = [
  sched('sync_market_indices', '시장 지수 (KOSPI, KOSDAQ)'),
  sched('sync_us10y', '미국채 10년', { last_run: { status: 'FAILED', started_at: '2026-11-25 08:00:00', finished_at: null, affected_rows: null, elapsed_ms: 10, error_message: 'boom' } as AdminBatchSchedule['last_run'] }),
  sched('sync_fred_macro', '관리자 추가 FRED 지표'),
  sched('sync_yahoo_macro', '관리자 추가 Yahoo 지표', { is_enabled: false }),
  sched('sync_tracked_stock_candles', '국내 관심주식 캔들'),
  sched('sync_tracked_stock_candles_krw', '국내(KRW) 캔들'),
  sched('sync_stock_daily_trends', '투자자·공매도'),
  sched('sync_tracked_us_stock_candles', '미국 관심주식 캔들'),
  sched('report_daily_active_users_telegram', '텔레그램 DAU 발송'),
];
const forms = [
  form('YFINANCE', 'sync_yahoo_macro', 'macro', 'Yahoo Finance 지표'),
  form('FRED', 'sync_fred_macro', 'macro', 'FRED 지표'),
  form('TOSS_INDEX', 'sync_market_indices', 'index', '토스 시장 지수'),
];

const groups = buildCollectionGroups(catalog, schedules, forms);
const block = (jobId: string | null) => groups.flatMap((g) => g.blocks).find((b) => b.jobId === jobId)!;
const categoryOf = (jobId: string | null) => groups.find((g) => g.blocks.some((b) => b.jobId === jobId))?.code;

describe('데이터 수집: 배치별 묶음', () => {
  it('분류는 카탈로그 순서 + 맨 뒤 운영·기타', () => {
    expect(groups.map((g) => g.code)).toEqual(['index', 'macro', 'stock', 'ops']);
    expect(groups[groups.length - 1].label).toBe('운영·기타');
  });

  it('데이터는 첫 번째 출처의 배치 묶음에 한 번만', () => {
    expect(block('sync_tracked_stock_candles').rows.map((d) => d.key)).toEqual(['stock:005930']);
    const appearances = groups.flatMap((g) => g.blocks).flatMap((b) => b.rows).filter((d) => d.key === 'stock:005930');
    expect(appearances.length).toBe(1);
  });

  it('뒤쪽 출처로만 쓰이는 배치도 묶음 머리가 있고, 함께 수집하는 대상 수를 앎', () => {
    const krw = block('sync_tracked_stock_candles_krw');
    expect(krw.rows).toEqual([]);
    expect(krw.sharedRows.map((d) => d.key)).toEqual(['stock:005930']);
    expect(krw.schedule?.job_name).toBe('국내(KRW) 캔들');
    expect(categoryOf('sync_stock_daily_trends')).toBe('stock');
  });

  it('대상이 아직 없는 출처 배치는 그 출처의 저장 분류(거시 지표)에, 추가 버튼과 함께', () => {
    expect(categoryOf('sync_yahoo_macro')).toBe('macro');
    expect(block('sync_yahoo_macro').rows).toEqual([]);
    expect(block('sync_yahoo_macro').addTarget).toEqual({ kind: 'source', provider: 'YFINANCE', label: 'Yahoo Finance 지표' });
    expect(block('sync_fred_macro').addTarget).toEqual({ kind: 'source', provider: 'FRED', label: 'FRED 지표' });
  });

  it('종목 배치는 종목 추가, 고정 대상 배치는 추가 버튼 없음', () => {
    expect(block('sync_tracked_stock_candles').addTarget).toEqual({ kind: 'stock' });
    expect(block('sync_tracked_us_stock_candles').addTarget).toEqual({ kind: 'stock' });
    expect(block('sync_us10y').addTarget).toBe(null);
  });

  it('데이터가 하나도 안 쓰는 배치(리포트)는 운영·기타', () => {
    expect(categoryOf('report_daily_active_users_telegram')).toBe('ops');
  });

  it('수집 배치가 없는 데이터는 그 분류의 "배치 없음" 묶음', () => {
    const none = block(null);
    expect(none.rows.map((d) => d.key)).toEqual(['macro:ORPHAN']);
    expect(categoryOf(null)).toBe('macro');
  });

  it('스케줄 목록에 없는 배치도 묶음은 만들고 schedule 은 null', () => {
    const g = buildCollectionGroups({ ...catalog, datasets: [ds('index:X', 'index', 'X', [src('TOSS', 'X', 'sync_unknown')])] }, [], []);
    const b = g.flatMap((x) => x.blocks).find((x) => x.jobId === 'sync_unknown')!;
    expect(b.schedule).toBe(null);
    expect(b.rows.length).toBe(1);
  });
});

describe('데이터 수집: 배치 상태', () => {
  it('마지막 실행 실패 / 꺼짐 / 스케줄 없음', () => {
    expect(jobProblem(block('sync_us10y'))).toBe('failed');
    expect(jobProblem(block('sync_yahoo_macro'))).toBe('off');
    expect(jobProblem(block('sync_fred_macro'))).toBe(null);
    expect(jobProblem({ jobId: 'x', schedule: null, rows: [], sharedRows: [], addTarget: null })).toBe('no_schedule');
    expect(jobProblem({ jobId: null, schedule: null, rows: [], sharedRows: [], addTarget: null })).toBe(null);
  });
});

describe('데이터 수집: 필터', () => {
  const rowsOf = (gs: ReturnType<typeof filterCollectionGroups>) => gs.flatMap((g) => g.blocks).flatMap((b) => b.rows.map((d) => d.key));

  it('필터가 없으면 그대로 (빈 묶음 포함)', () => {
    const all = filterCollectionGroups(groups, { query: '', provider: '', mode: 'all' });
    expect(all).toEqual(groups);
  });

  it('검색은 이름·key·외부 코드·배치 이름에 걸림, 빈 묶음은 빠짐', () => {
    expect(rowsOf(filterCollectionGroups(groups, { query: '실업', provider: '', mode: 'all' }))).toEqual(['macro:UNRATE']);
    expect(rowsOf(filterCollectionGroups(groups, { query: '^tnx', provider: '', mode: 'all' }))).toEqual(['macro:US10Y']);
    expect(rowsOf(filterCollectionGroups(groups, { query: 'nvda', provider: '', mode: 'all' }))).toEqual(['stock:NVDA']);
    const byJob = filterCollectionGroups(groups, { query: '텔레그램', provider: '', mode: 'all' });
    expect(byJob.flatMap((g) => g.blocks).map((b) => b.jobId)).toEqual(['report_daily_active_users_telegram']);
  });

  it('출처 필터는 어느 출처든 맞으면 (국내 종목은 FDR 로도 걸림)', () => {
    expect(rowsOf(filterCollectionGroups(groups, { query: '', provider: 'FDR', mode: 'all' }))).toEqual(['stock:005930']);
  });

  it('문제만: 경고(정보 제외)가 있는 데이터 + 문제 있는 배치 묶음', () => {
    const gs = filterCollectionGroups(groups, { query: '', provider: '', mode: 'problems' });
    expect(rowsOf(gs)).toEqual(['macro:US10Y', 'macro:ORPHAN']);
    expect(gs.flatMap((g) => g.blocks).map((b) => b.jobId)).toContain('sync_yahoo_macro');
  });

  it('꺼짐만: 수집이 꺼진 대상 + 꺼진 배치', () => {
    const gs = filterCollectionGroups(groups, { query: '', provider: '', mode: 'off' });
    expect(rowsOf(gs)).toEqual(['macro:UNRATE']);
    expect(gs.flatMap((g) => g.blocks).map((b) => b.jobId).sort()).toEqual(['sync_fred_macro', 'sync_yahoo_macro']);
  });
});

describe('꺼짐 필터: 꺼진 데다 마지막 실행도 실패한 배치', () => {
  it('요약의 꺼짐 숫자에 들어가는 배치는 꺼짐 필터에도 보임', () => {
    const gs = buildCollectionGroups(catalog, schedules.map((s) => (s.job_id === 'sync_us10y' ? { ...s, is_enabled: false } : s)), forms);
    expect(collectionSummary(catalog, schedules.map((s) => (s.job_id === 'sync_us10y' ? { ...s, is_enabled: false } : s))).off).toBe(3);
    const off = filterCollectionGroups(gs, { query: '', provider: '', mode: 'off' });
    expect(off.flatMap((g) => g.blocks).map((b) => b.jobId)).toContain('sync_us10y');
  });
});

describe('데이터 수집: 요약 숫자', () => {
  it('배치 · 데이터 · 확인 필요 · 꺼짐', () => {
    expect(collectionSummary(catalog, schedules)).toEqual({ jobs: 9, targets: 6, problems: 2, off: 2 });
  });
});

describe('관리자 주소(#) 해석: 예전 링크 호환', () => {
  it('새 주소', () => {
    expect(resolveAdminHash('')).toEqual({ section: 'custom', focus: null, tab: 'status' });
    expect(resolveAdminHash('#collect')).toEqual({ section: 'collect', focus: null, tab: 'status' });
    expect(resolveAdminHash('#collect/runs')).toEqual({ section: 'collect', focus: null, tab: 'runs' });
    expect(resolveAdminHash('#collect/macro%3AUS10Y')).toEqual({ section: 'collect', focus: 'macro:US10Y', tab: 'status' });
    expect(resolveAdminHash('#menu/US10Y')).toEqual({ section: 'menu', focus: 'US10Y', tab: 'status' });
  });

  it('#targets → 데이터 수집의 같은 줄·분류', () => {
    expect(resolveAdminHash('#targets')).toEqual({ section: 'collect', focus: null, tab: 'status' });
    expect(resolveAdminHash('#targets/macro%3AUS10Y')).toEqual({ section: 'collect', focus: 'macro:US10Y', tab: 'status' });
    expect(resolveAdminHash('#targets/group:macro')).toEqual({ section: 'collect', focus: 'group:macro', tab: 'status' });
  });

  it('#batch → 데이터 수집, #batch/<job> → 그 배치 묶음', () => {
    expect(resolveAdminHash('#batch')).toEqual({ section: 'collect', focus: null, tab: 'status' });
    expect(resolveAdminHash('#batch/sync_usd_jpy')).toEqual({ section: 'collect', focus: 'job:sync_usd_jpy', tab: 'status' });
  });

  it('모르는 화면·깨진 인코딩은 안전하게', () => {
    expect(resolveAdminHash('#nope/x')).toEqual({ section: 'custom', focus: null, tab: 'status' });
    expect(resolveAdminHash('#collect/%E0%A4%A')).toEqual({ section: 'collect', focus: null, tab: 'status' });
  });
});

describe('과거 데이터 초기 수집: 종목 코드 입력', () => {
  it('종목 작업(캔들 3종 + 종목별 일별 데이터)만 종목 코드를 받음', () => {
    for (const t of ['tracked_stock_candles', 'tracked_stock_candles_krw', 'tracked_us_stock_candles', 'stock_daily_trends']) {
      expect(initTaskTakesStockCode(t)).toBe(true);
    }
    for (const t of ['', 'us10y', 'market_indices', 'toss_macro']) expect(initTaskTakesStockCode(t)).toBe(false);
  });
});

// 021 과거 데이터 받기: 받을 기간 버튼
describe('받을 기간: 년수 → 시작일', () => {
  it('오늘에서 N년 전 같은 날 (YYYYMMDD)', () => {
    expect(yearsAgoStart(10, '2026-11-26')).toBe('20161126');
    expect(yearsAgoStart(1, '2026-01-05')).toBe('20250105');
  });
  it('2월 29일은 평년이면 28일로', () => {
    expect(yearsAgoStart(1, '2028-02-29')).toBe('20270228');
    expect(yearsAgoStart(4, '2028-02-29')).toBe('20240229');
  });
});

describe('받을 기간: 버튼 목록', () => {
  it('기본값과 같은 년수는 빼고 보여 줌 (기본 버튼과 겹치지 않게)', () => {
    expect(initYearChoices(5)).toEqual([1, 3, 10, 20]);
    expect(initYearChoices(10)).toEqual([1, 3, 5, 20]);
  });
  it('기본값을 아직 모르면 모두', () => {
    expect(initYearChoices(null)).toEqual([1, 3, 5, 10, 20]);
  });
});

describe('데이터 추가: 대시보드 메뉴 자리 (TODO 031)', () => {
  const yahoo = { provider: 'YFINANCE', storage: 'macro' as const };
  const fred = { provider: 'FRED', storage: 'macro' as const };
  const tossIndex = { provider: 'TOSS_INDEX', storage: 'index' as const };
  it('Yahoo 는 거시 경제·시장 지수·넣지 않음, 기본은 거시 경제', () => {
    expect(menuPlacements(yahoo)).toEqual(['MACRO', 'MARKET', 'NONE']);
    expect(effectivePlacement(yahoo, null)).toBe('MACRO');
    expect(effectivePlacement(yahoo, 'MARKET')).toBe('MARKET');
  });
  it('값 하나짜리(FRED)는 시장 지수 불가, 골랐던 값이 없으면 기본값', () => {
    expect(menuPlacements(fred)).toEqual(['MACRO', 'NONE']);
    expect(effectivePlacement(fred, 'MARKET')).toBe('MACRO');
    expect(effectivePlacement(fred, 'NONE')).toBe('NONE');
  });
  it('토스 시장 지수는 시장 지수·넣지 않음', () => {
    expect(menuPlacements(tossIndex)).toEqual(['MARKET', 'NONE']);
    expect(effectivePlacement(tossIndex, 'MACRO')).toBe('MARKET');
  });
  it('완료 안내: 공개 / 숨김', () => {
    expect(menuAddedMessage('MARKET', true)).toBe("대시보드 '시장 지수' 메뉴에 추가했습니다.");
    expect(menuAddedMessage('MACRO', false)).toBe("대시보드 '거시 경제' 메뉴에 숨긴 채 넣었습니다. 메뉴 편집에서 켜면 대시보드에 보입니다.");
  });
});

describe('설정 대상이 없는 데이터의 과거 데이터 받기 (TODO 039)', () => {
  it('마감 확정 수급은 investor_net 초기 수집으로 받는다', () => {
    expect(backfillTaskOf('investor:net')).toBe('investor_net');
    expect(noBackfillNoteOf('investor:net')).toBe(null);
  });
  it('장중 가집계 수급은 받을 곳이 없어 안내만 보인다', () => {
    expect(backfillTaskOf('investor:daily')).toBe(null);
    expect(noBackfillNoteOf('investor:daily')).toContain('평일 08~20시');
  });
  it('다른 데이터는 해당 없음 (대상 설정으로 받음)', () => {
    expect(backfillTaskOf('macro:US10Y')).toBe(null);
    expect(noBackfillNoteOf('macro:US10Y')).toBe(null);
  });
});
