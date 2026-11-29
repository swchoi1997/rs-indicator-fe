/**
 * 관리자 '데이터 수집' 수집 현황판 (013): 오늘의 수집 시간표 · 수집 일정 프리셋 · 신선도 · 원인별 확인할 것 · 출처 통합 검색
 */

import { describe, it, expect } from './harness.ts';
import { presetToCron, runsOnDay, schedulePreset, type SchedulePreset } from '../src/components/admin/collection/scheduleModel.ts';
import { buildDataList, freshness, rowStatus, groupProblems, searchCatalog, timelineLanes } from '../src/components/admin/collection/dashboardModel.ts';
import type { CollectionCategory } from '../src/components/admin/collection/collectionModel.ts';
import type { AdminBatchSchedule, AdminLastRun, CatalogDataset, CatalogWarning, SourceCatalogItem } from '../src/api/types.ts';

const WED = new Date(2026, 10, 25, 9, 0); // 2026-11-25 (수)
const SAT = new Date(2026, 10, 28, 9, 0);
const SUN = new Date(2026, 10, 29, 9, 0);
const hm = (h: number, m: number) => h * 60 + m;

describe('오늘의 수집 시간표: 그날 수집이 도는 시각 (분 단위)', () => {
  it('요일·시·분 목록', () => {
    expect(runsOnDay('mon-sat', '7,19', '10', WED)).toEqual([hm(7, 10), hm(19, 10)]);
    expect(runsOnDay('*', '8', '0', SUN)).toEqual([hm(8, 0)]);
    expect(runsOnDay('mon-sun', '8', '0', SUN)).toEqual([hm(8, 0)]);
    expect(runsOnDay('sat,sun', '8', '0', SAT)).toEqual([hm(8, 0)]);
  });
  it('그날 요일이 아니면 빈 목록', () => {
    expect(runsOnDay('mon-fri', '9-16', '3,33', SAT)).toEqual([]);
    expect(runsOnDay('mon-sat', '7,19', '10', SUN)).toEqual([]);
  });
  it('시간 구간 · 밤을 넘는 구간 · 매시 · 간격(*/n)', () => {
    const day = runsOnDay('mon-fri', '9-16', '3,33', WED)!;
    expect(day.length).toBe(16);
    expect(day[0]).toBe(hm(9, 3));
    expect(day[15]).toBe(hm(16, 33));
    const night = runsOnDay('mon-sat', '22-23,0-6', '1,11,21,31,41,51', WED)!;
    expect(night.length).toBe(54);
    expect(night[0]).toBe(hm(0, 1));
    expect(night).toContain(hm(22, 1));
    expect(runsOnDay('mon-fri', '*', '*/15', WED)!.length).toBe(96);
    expect(runsOnDay('mon-fri', '*', '*/15', WED)!.slice(0, 3)).toEqual([0, 15, 30]);
  });
  it('해석할 수 없으면 null', () => {
    expect(runsOnDay('bad', '1', '1', WED)).toBeNull();
    expect(runsOnDay('mon-fri', '25', '1', WED)).toBeNull();
    expect(runsOnDay('mon-fri', '1', 'x', WED)).toBeNull();
  });
});

describe('수집 일정 프리셋: cron 해석', () => {
  it('N분마다 + 시간대 (밤을 넘는 구간 포함)', () => {
    expect(schedulePreset('mon-fri', '8-20', '1,16,31,46')).toEqual({ kind: 'every', days: 'mon-fri', every: 15, offset: 1, from: 8, to: 20 });
    expect(schedulePreset('mon-fri', '8-20', '1,6,11,16,21,26,31,36,41,46,51,56')).toEqual({ kind: 'every', days: 'mon-fri', every: 5, offset: 1, from: 8, to: 20 });
    expect(schedulePreset('mon-sat', '22-23,0-6', '1,11,21,31,41,51')).toEqual({ kind: 'every', days: 'mon-sat', every: 10, offset: 1, from: 22, to: 6 });
    expect(schedulePreset('mon-sat', '*', '1,11,21,31,41,51')).toEqual({ kind: 'every', days: 'mon-sat', every: 10, offset: 1, from: 0, to: 23 });
    expect(schedulePreset('mon-fri', '0-23', '20')).toEqual({ kind: 'every', days: 'mon-fri', every: 60, offset: 20, from: 0, to: 23 });
  });
  it('하루 몇 번 (정해진 시각)', () => {
    expect(schedulePreset('mon-sat', '7,19', '10')).toEqual({ kind: 'times', days: 'mon-sat', hours: [7, 19], minute: 10 });
    expect(schedulePreset('*', '8', '0')).toEqual({ kind: 'times', days: '*', hours: [8], minute: 0 });
    expect(schedulePreset('mon-fri', '16,18,20', '1')).toEqual({ kind: 'times', days: 'mon-fri', hours: [16, 18, 20], minute: 1 });
  });
  it('프리셋으로 못 나타내면 custom', () => {
    expect(schedulePreset('tue', '8', '0').kind).toBe('custom');
    expect(schedulePreset('mon-fri', '8,9,12', '*/7').kind).toBe('custom');
    expect(schedulePreset('mon-fri', '8-20', '1,2,40').kind).toBe('custom');
  });
});

describe('수집 일정 프리셋 → cron', () => {
  it('N분마다', () => {
    expect(presetToCron({ kind: 'every', days: 'mon-fri', every: 15, offset: 1, from: 8, to: 20 })).toEqual({ day_of_week: 'mon-fri', hour: '8-20', minute: '1,16,31,46' });
    expect(presetToCron({ kind: 'every', days: 'mon-sat', every: 10, offset: 1, from: 22, to: 6 })).toEqual({ day_of_week: 'mon-sat', hour: '22-23,0-6', minute: '1,11,21,31,41,51' });
    expect(presetToCron({ kind: 'every', days: 'mon-fri', every: 60, offset: 20, from: 0, to: 23 })).toEqual({ day_of_week: 'mon-fri', hour: '0-23', minute: '20' });
    expect(presetToCron({ kind: 'every', days: '*', every: 30, offset: 0, from: 9, to: 9 })).toEqual({ day_of_week: '*', hour: '9', minute: '0,30' });
  });
  it('간격으로 나눈 시작 분은 간격보다 작게 (offset 17, 15분마다 → 2,17,32,47)', () => {
    expect(presetToCron({ kind: 'every', days: 'mon-fri', every: 15, offset: 17, from: 8, to: 9 }).minute).toBe('2,17,32,47');
  });
  it('하루 몇 번', () => {
    expect(presetToCron({ kind: 'times', days: 'mon-sat', hours: [19, 7], minute: 10 })).toEqual({ day_of_week: 'mon-sat', hour: '7,19', minute: '10' });
  });
  it('지금 쓰는 일정은 프리셋으로 바꿨다 되돌려도 같은 시각에 돎', () => {
    const live: [string, string, string][] = [
      ['mon-fri', '8-20', '1,6,11,16,21,26,31,36,41,46,51,56'],
      ['mon-fri', '16,18,20', '1'],
      ['mon-fri', '9-16', '1,31'],
      ['mon-sat', '*', '1,11,21,31,41,51'],
      ['mon-fri', '0-23', '1,31'],
      ['mon-fri', '0-23', '1,16,31,46'],
      ['mon-sat', '22-23,0-6', '1,11,21,31,41,51'],
      ['mon-fri', '9-15', '1,16,31,46'],
      ['*', '8', '0'],
      ['mon-fri', '0-23', '20'],
      ['mon-sat', '7,16,21', '5'],
      ['mon-fri', '0-23', '3,18,33,48'],
      ['mon-fri', '0-23', '7,37'],
      ['mon-sat', '7,19', '10'],
      ['mon-fri', '9-16', '3,33'],
      ['mon-sat', '8,20', '40'],
    ];
    for (const [d, h, m] of live) {
      const p: SchedulePreset = schedulePreset(d, h, m);
      expect(p.kind === 'custom' ? `${d} ${h} ${m}` : 'preset').toBe('preset');
      const c = presetToCron(p);
      for (const day of [WED, SAT, SUN]) expect(runsOnDay(c.day_of_week, c.hour, c.minute, day)).toEqual(runsOnDay(d, h, m, day));
    }
  });
});

describe('최신 데이터 신선도', () => {
  const today = WED;
  it('상대 시각 + 단계', () => {
    expect(freshness(null, [], today)).toEqual({ label: '아직 없음', level: 0, state: 'none' });
    expect(freshness('20261125', [], today)).toEqual({ label: '오늘', level: 3, state: 'fresh' });
    expect(freshness('20261124', [], today)).toEqual({ label: '어제', level: 3, state: 'fresh' });
    expect(freshness('20261120', [], today)).toEqual({ label: '5일 전', level: 2, state: 'ok' });
    expect(freshness('20261101', [], today)).toEqual({ label: '3주 전', level: 2, state: 'ok' });
  });
  it('오래됨 경고가 있으면 1단계', () => {
    expect(freshness('20260826', ['STALE'], today)).toEqual({ label: '3개월 전', level: 1, state: 'stale' });
    expect(freshness('20241125', ['STALE'], today)).toEqual({ label: '2년 전', level: 1, state: 'stale' });
  });
});

// ---------------- 원인별 확인할 것 ----------------
const run = (status: 'SUCCESS' | 'FAILED', error_message: string | null = null): AdminLastRun => ({
  status,
  affected_rows: null,
  error_message,
  elapsed_ms: 10,
  started_at: '2026-11-25 08:00:00',
  finished_at: '2026-11-25 08:00:01',
});
const TOKEN = 'Exception: 운영 환경이 아니면, 토큰 발급이 불가능합니다.';
const sched = (job_id: string, over: Partial<AdminBatchSchedule> = {}): AdminBatchSchedule => ({
  job_id,
  job_name: `${job_id} 이름`,
  target_type: null,
  day_of_week: 'mon-fri',
  hour: '9',
  minute: '0',
  is_enabled: true,
  description: null,
  updated_at: null,
  next_update_at: null,
  last_run: run('SUCCESS'),
  ...over,
});
const SCHEDULES: AdminBatchSchedule[] = [
  sched('sync_market_indices', { last_run: run('FAILED', TOKEN) }),
  sched('sync_tracked_stock_candles', { last_run: run('FAILED', TOKEN) }),
  sched('sync_tracked_stock_candles_krw'),
  sched('sync_yahoo_macro', { is_enabled: false }),
  sched('sync_gold', { is_enabled: false }),
  sched('report_daily_active_users_telegram', { last_run: run('FAILED', 'Telegram 401 Unauthorized') }),
  sched('sync_nasdaq'),
  sched('sync_fred_macro'),
];
const jobOf = (id: string) => {
  const s = SCHEDULES.find((x) => x.job_id === id)!;
  return { job_id: id, has_schedule: true, is_enabled: s.is_enabled, day_of_week: s.day_of_week, hour: s.hour, minute: s.minute, next_run_at: null, last_run: s.last_run };
};
const ds = (key: string, group: string, label: string, jobs: string[], warnings: CatalogWarning[]): CatalogDataset => ({
  key,
  group,
  label,
  target: null,
  sources: jobs.map((j) => ({ provider: 'TOSS', external_code: null, latest_date: '20261125', job: jobOf(j) })),
  latest_date: '20261125',
  menu_items: [],
  warnings,
});
const DATASETS: CatalogDataset[] = [
  ds('index:0001', 'index', '코스피', ['sync_market_indices'], ['LAST_RUN_FAILED', 'STALE']),
  ds('stock:005930', 'stock', '삼성전자', ['sync_tracked_stock_candles', 'sync_tracked_stock_candles_krw'], ['LAST_RUN_FAILED', 'STALE']),
  ds('macro:NASDAQ', 'index', '나스닥', ['sync_nasdaq'], ['STALE']),
  ds('macro:UNRATE', 'macro', '실업률', ['sync_fred_macro'], ['TARGET_OFF_MENU_VISIBLE']),
  ds('macro:WTI', 'macro', 'WTI', ['sync_fred_macro'], ['NO_MENU']),
  ds('custom:X', 'custom', '사용자 X', [], ['NO_JOB']),
  ds('macro:GOLD', 'macro', '금', ['sync_gold'], ['SCHEDULE_OFF']),
];

describe('확인할 것: 데이터별이 아니라 원인별로 묶음', () => {
  const problems = groupProblems(DATASETS, SCHEDULES);
  const byId = (prefix: string) => problems.find((p) => p.id.startsWith(prefix))!;

  it('순서: 실패(데이터 많은 순) → 수집 일정 없음 → 꺼짐 → 오래됨 → 수집 꺼짐·메뉴 보임 (정보성 NO_MENU 제외)', () => {
    expect(problems.map((p) => p.kind)).toEqual(['failed', 'failed', 'missing', 'off', 'stale', 'menu_visible']);
  });
  it('같은 오류 문구의 실패는 한 묶음 + 쉬운 설명 (토스 토큰)', () => {
    const p = problems[0];
    expect(p.tone).toBe('error');
    expect(p.datasetKeys).toEqual(['index:0001', 'stock:005930']);
    expect(p.jobIds).toEqual(['sync_market_indices', 'sync_tracked_stock_candles']);
    expect(p.title).toContain('토큰');
    // 쉬운 설명과 원문은 따로 (원문은 펼쳐 보기)
    expect(p.detail).toContain('운영 서버에서만 발급');
    expect(p.detail).not.toContain('운영 환경이 아니면');
    expect(p.error).toContain('운영 환경이 아니면, 토큰 발급이 불가능합니다.');
    expect(p.action).toBe('run');
  });
  it('데이터가 없는 배치의 실패도 보임 (리포트)', () => {
    const p = problems[1];
    expect(p.datasetKeys).toEqual([]);
    expect(p.jobIds).toEqual(['report_daily_active_users_telegram']);
    expect(p.error).toContain('Telegram 401');
    expect(p.detail).toBe('지금 다시 수집해 보고, 같은 오류가 반복되면 아래 오류 내용을 확인하세요.');
  });
  it('꺼진 일정: 데이터가 없는 꺼진 배치까지, 켜기 동작', () => {
    const p = byId('off');
    expect(p.jobIds).toEqual(['sync_yahoo_macro', 'sync_gold']);
    expect(p.datasetKeys).toEqual(['macro:GOLD']);
    expect(p.action).toBe('enable');
  });
  it('오래됨은 이미 실패 묶음에 있는 데이터를 빼고, 과거 데이터 받기 동작', () => {
    const p = byId('stale');
    expect(p.datasetKeys).toEqual(['macro:NASDAQ']);
    expect(p.action).toBe('backfill');
  });
  it('수집 일정 없음 · 수집 꺼짐인데 메뉴 보임', () => {
    expect(byId('missing').datasetKeys).toEqual(['custom:X']);
    expect(byId('menu_visible').datasetKeys).toEqual(['macro:UNRATE']);
  });
  it('문제가 없으면 빈 목록', () => {
    expect(groupProblems([DATASETS[4]], [sched('sync_fred_macro')])).toEqual([]);
  });
});

// ---------------- 시간표 줄 ----------------
describe('시간표 줄: 분류마다 그날 도는 시각을 합침', () => {
  const block = (jobId: string) => ({ jobId, schedule: SCHEDULES.find((s) => s.job_id === jobId) ?? null, rows: [], sharedRows: [], addTarget: null });
  const withTimes = (s: AdminBatchSchedule, hour: string, minute: string, next: string | null = null): AdminBatchSchedule => ({ ...s, hour, minute, next_update_at: next });
  const groups: CollectionCategory[] = [
    {
      code: 'macro',
      label: '거시 경제',
      blocks: [
        { ...block('sync_fred_macro'), schedule: withTimes(sched('sync_fred_macro', { day_of_week: 'mon-sat' }), '7,19', '10', '2026-11-25 19:10:00') },
        { ...block('sync_yahoo_macro'), schedule: withTimes(sched('sync_yahoo_macro', { is_enabled: false }), '0-23', '7,37') },
        { ...block('sync_gold'), schedule: withTimes(sched('sync_gold'), '9', '10', '2026-11-26 09:10:00') },
      ],
    },
    { code: 'index', label: '시장 지수', blocks: [{ ...block('sync_market_indices'), schedule: withTimes(sched('sync_market_indices', { last_run: run('FAILED', TOKEN) }), '8-9', '0,30') }] },
    { code: 'custom', label: '사용자 지표', blocks: [{ jobId: null, schedule: null, rows: [], sharedRows: [], addTarget: null }] },
  ];
  const lanes = timelineLanes(groups, WED);
  it('꺼진 일정은 눈금에서 빠지고, 겹치는 시각은 한 번만', () => {
    expect(lanes[0].minutes).toEqual([hm(7, 10), hm(9, 10), hm(19, 10)]);
    expect(lanes[1].minutes).toEqual([hm(8, 0), hm(8, 30), hm(9, 0), hm(9, 30)]);
  });
  it('상태: 실패가 하나라도 있으면 failed, 다음 수집은 가장 이른 시각', () => {
    expect(lanes[0].status).toBe('ok');
    expect(lanes[0].next).toBe('2026-11-25 19:10:00');
    expect(lanes[1].status).toBe('failed');
  });
  it('배치가 없는 분류는 줄 없음', () => {
    expect(lanes.map((l) => l.code)).toEqual(['macro', 'index']);
  });
});

// ---------------- 출처 통합 검색 ----------------
const item = (provider: string, code: string, name: string, over: Partial<SourceCatalogItem> = {}): SourceCatalogItem => ({
  provider,
  code,
  name,
  name_en: null,
  category: '기타',
  unit: '',
  cadence: 'D',
  symbol_suggest: code.replace(/\W/g, ''),
  description: null,
  origin: 'SEED',
  is_active: true,
  sort_order: 0,
  collected: false,
  ...over,
});
const ITEMS = [
  item('FRED', 'UNRATE', '미국 실업률', { name_en: 'Unemployment Rate' }),
  item('FRED', 'CPIAUCSL', '미국 소비자물가지수 (CPI)'),
  item('FRED', 'CPILFESL', '미국 근원 CPI'),
  item('YFINANCE', '^VIX', 'VIX 변동성 지수'),
  item('YFINANCE', 'EWZ', '브라질 ETF', { is_active: false }),
  item('TOSS', 'KR_BOND_10Y', '국고채 10년물 금리', { collected: true }),
];

describe('데이터 추가: 모든 출처를 한 목록에서 검색', () => {
  it('빈 검색어면 숨긴 항목만 빼고 전부 (서버 순서)', () => {
    expect(searchCatalog(ITEMS, '').map((i) => i.code)).toEqual(['UNRATE', 'CPIAUCSL', 'CPILFESL', '^VIX', 'KR_BOND_10Y']);
  });
  it('이름·영문 이름·코드로 찾고, 코드 일치가 먼저 (^ 무시)', () => {
    expect(searchCatalog(ITEMS, 'cpi').map((i) => i.code)).toEqual(['CPIAUCSL', 'CPILFESL']);
    expect(searchCatalog(ITEMS, '실업').map((i) => i.code)).toEqual(['UNRATE']);
    expect(searchCatalog(ITEMS, 'unemployment').map((i) => i.code)).toEqual(['UNRATE']);
    expect(searchCatalog(ITEMS, 'vix').map((i) => i.code)).toEqual(['^VIX']);
    expect(searchCatalog(ITEMS, '금리').map((i) => i.code)).toEqual(['KR_BOND_10Y']);
  });
  it('숨긴 항목은 검색해도 안 나옴', () => {
    expect(searchCatalog(ITEMS, 'ewz')).toEqual([]);
  });
});

// ---------------- 데이터 목록 줄 ----------------
describe('데이터 목록: 데이터 한 줄씩 + 아직 모으는 데이터가 없는 수집 일정', () => {
  const b = (jobId: string | null, rows: CatalogDataset[], sharedRows: CatalogDataset[] = []) => ({
    jobId,
    schedule: jobId ? SCHEDULES.find((s) => s.job_id === jobId) ?? null : null,
    rows,
    sharedRows,
    addTarget: null,
  });
  const [kospi, samsung, nasdaq, unrate, wti, custom] = DATASETS;
  const all: CollectionCategory[] = [
    { code: 'index', label: '시장 지수', blocks: [b('sync_market_indices', [kospi]), b('sync_nasdaq', [nasdaq])] },
    { code: 'macro', label: '거시 경제', blocks: [b('sync_fred_macro', [unrate, wti]), b('sync_yahoo_macro', [])] },
    { code: 'stock', label: '관심 종목', blocks: [b('sync_tracked_stock_candles', [samsung]), b('sync_tracked_stock_candles_krw', [], [samsung])] },
    { code: 'custom', label: '사용자 지표', blocks: [b(null, [custom])] },
    { code: 'ops', label: '운영·기타', blocks: [b('report_daily_active_users_telegram', [])] },
  ];
  const keys = (cats: ReturnType<typeof buildDataList>) => cats.map((c) => `${c.code}=${c.entries.map((e) => (e.kind === 'data' ? e.d.key : `job:${e.jobId}`)).join(',')}`);

  it('데이터는 주 수집 일정 줄에서 한 번만, 함께 수집만 하는 일정은 줄 없음, 데이터 없는 일정은 따로 한 줄', () => {
    expect(keys(buildDataList(all, all, null))).toEqual([
      'index=index:0001,macro:NASDAQ',
      'macro=macro:UNRATE,macro:WTI,job:sync_yahoo_macro',
      'stock=stock:005930',
      'custom=custom:X',
      'ops=job:report_daily_active_users_telegram',
    ]);
  });
  it('데이터 줄은 주 수집 일정 id 를 가짐', () => {
    const e = buildDataList(all, all, null)[2].entries[0];
    expect(e.kind === 'data' ? e.jobId : null).toBe('sync_tracked_stock_candles');
  });
  it('필터로 줄어든 묶음이라도 원래 데이터가 있던 일정은 "데이터 없는 일정" 줄로 바뀌지 않음', () => {
    const filtered: CollectionCategory[] = [{ code: 'macro', label: '거시 경제', blocks: [{ ...all[1].blocks[0], rows: [] }] }];
    expect(keys(buildDataList(filtered, all, null))).toEqual([]);
  });
  it('확인할 것에서 고른 묶음: 그 데이터와 일정만', () => {
    expect(keys(buildDataList(all, all, { datasetKeys: ['index:0001', 'stock:005930'], jobIds: ['report_daily_active_users_telegram'] }))).toEqual([
      'index=index:0001',
      'stock=stock:005930',
      'ops=job:report_daily_active_users_telegram',
    ]);
  });
});

describe('데이터 줄 상태: 색과 함께 보이는 짧은 글자', () => {
  const [kospi, , nasdaq, unrate, wti, custom, gold] = DATASETS;
  it('가장 심각한 원인 하나', () => {
    expect(rowStatus(kospi)).toEqual({ tone: 'error', text: '수집 실패' });
    expect(rowStatus(custom)).toEqual({ tone: 'error', text: '일정 없음' });
    expect(rowStatus(gold)).toEqual({ tone: 'warn', text: '일정 꺼짐' });
    expect(rowStatus(nasdaq)).toEqual({ tone: 'warn', text: '오래됨' });
    expect(rowStatus(wti)).toEqual({ tone: 'ok', text: '정상' });
  });
  it('수집을 끈 대상은 경고보다 꺼짐이 먼저', () => {
    expect(rowStatus({ ...unrate, target: { kind: 'macro', key: 'UNRATE', is_active: false, editable: true } })).toEqual({ tone: 'off', text: '수집 꺼짐' });
  });
});

describe('확인할 것: 문구가 조금 다른 토스 토큰 실패도 한 묶음', () => {
  const OTHER = 'Exception: 토스 종목별 일별 데이터 전체 수집 실패: 005930/investor: 운영 환경이 아니면, 토큰 발급이 불가능합니다.';
  const schedules = [
    sched('sync_market_indices', { last_run: run('FAILED', TOKEN) }),
    sched('sync_tracked_stock_candles', { last_run: run('FAILED', OTHER) }),
  ];
  const failed = groupProblems(DATASETS, schedules).filter((p) => p.kind === 'failed');
  it('토큰 원인 묶음은 하나, 두 일정 모두 포함', () => {
    expect(failed.length).toBe(1);
    expect(failed[0].jobIds).toEqual(['sync_market_indices', 'sync_tracked_stock_candles']);
    expect(failed[0].datasetKeys).toEqual(['index:0001', 'stock:005930']);
  });
  it('오류 원문은 서로 다른 문구를 모두 보여 줌', () => {
    expect(failed[0].error).toContain('운영 환경이 아니면, 토큰 발급이 불가능합니다.');
    expect(failed[0].error).toContain('005930/investor');
  });
});
