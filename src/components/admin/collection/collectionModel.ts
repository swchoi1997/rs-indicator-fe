// '데이터 수집' 화면 모델 (순수 함수, tests/admin-collection-screen.test.ts)
// 분류(카탈로그 그룹) → 배치 묶음 → 그 배치가 모으는 데이터. 데이터는 첫 번째 출처의 배치에 한 번만 두고,
// 뒤쪽 출처의 배치에는 '함께 수집하는 데이터'(sharedRows)로만 센다.
import type { AdminBatchSchedule, AdminDataCatalog, CatalogDataset, SourceForm } from '../../../api/types';
import { worstTone } from '../catalogWarnings.ts';

export type CollectionForm = Pick<SourceForm, 'provider' | 'collect_job' | 'storage' | 'name'>;
export type AddTarget = { kind: 'stock' } | { kind: 'source'; provider: string; label: string };

export interface JobBlock {
  jobId: string | null; // null = 수집 배치가 없는 데이터 모음
  schedule: AdminBatchSchedule | null;
  rows: CatalogDataset[];
  sharedRows: CatalogDataset[];
  addTarget: AddTarget | null;
}

export interface CollectionCategory {
  code: string;
  label: string;
  blocks: JobBlock[];
}

export type FilterMode = 'all' | 'problems' | 'off';
export interface CollectionFilter {
  query: string;
  provider: string;
  mode: FilterMode;
}

export const OPS_CATEGORY = { code: 'ops', label: '운영·기타' };
// 종목 추가 폼을 여는 배치 (국내 토스 / 미국 토스 캔들: tracked_stocks 전체가 대상)
const STOCK_JOBS = new Set(['sync_tracked_stock_candles', 'sync_tracked_us_stock_candles']);

export function buildCollectionGroups(
  catalog: AdminDataCatalog,
  schedules: AdminBatchSchedule[],
  forms: CollectionForm[]
): CollectionCategory[] {
  const scheduleOf = new Map(schedules.map((s) => [s.job_id, s]));
  const categories = new Map<string, CollectionCategory>();
  for (const g of catalog.groups) categories.set(g.code, { code: g.code, label: g.label, blocks: [] });
  const blocks = new Map<string, JobBlock>(); // key: jobId 또는 '__none__:<group>'

  const category = (code: string) => {
    let c = categories.get(code);
    if (!c) {
      c = code === OPS_CATEGORY.code ? { ...OPS_CATEGORY, blocks: [] } : { code, label: code, blocks: [] };
      categories.set(code, c);
    }
    return c;
  };
  const ensure = (jobId: string | null, group: string): JobBlock => {
    const key = jobId ?? `__none__:${group}`;
    let b = blocks.get(key);
    if (!b) {
      b = { jobId, schedule: jobId ? scheduleOf.get(jobId) ?? null : null, rows: [], sharedRows: [], addTarget: null };
      blocks.set(key, b);
      category(group).blocks.push(b);
    }
    return b;
  };

  for (const d of catalog.datasets) {
    const [first, ...rest] = d.sources;
    ensure(first ? first.job.job_id : null, d.group).rows.push(d);
    for (const s of rest) {
      const b = ensure(s.job.job_id, d.group);
      if (!b.sharedRows.includes(d) && !b.rows.includes(d)) b.sharedRows.push(d);
    }
  }
  // 아직 대상이 없는 출처 배치(관리자 추가 Yahoo·FRED·토스 국고채)는 그 출처가 저장하는 분류에
  for (const f of forms) {
    if (!blocks.has(f.collect_job)) ensure(f.collect_job, categories.has(f.storage) ? f.storage : OPS_CATEGORY.code);
  }
  for (const s of schedules) {
    if (!blocks.has(s.job_id)) ensure(s.job_id, OPS_CATEGORY.code);
  }

  for (const b of blocks.values()) {
    if (!b.jobId) continue;
    const form = forms.find((f) => f.collect_job === b.jobId);
    if (STOCK_JOBS.has(b.jobId) || b.rows.some((d) => d.target?.kind === 'stock')) b.addTarget = { kind: 'stock' };
    else if (form) b.addTarget = { kind: 'source', provider: form.provider, label: form.name };
  }

  // 카탈로그 그룹 순서, 운영·기타는 맨 뒤 (빈 분류는 뺌)
  const ordered = [...catalog.groups.map((g) => g.code), ...[...categories.keys()].filter((c) => c !== OPS_CATEGORY.code && !catalog.groups.some((g) => g.code === c)), OPS_CATEGORY.code];
  return ordered.map((c) => categories.get(c)).filter((c): c is CollectionCategory => !!c && c.blocks.length > 0);
}

/** 배치 자체의 문제: 마지막 실행 실패 > 스케줄 꺼짐 > 스케줄 없음 */
export function jobProblem(block: JobBlock): 'failed' | 'off' | 'no_schedule' | null {
  if (!block.jobId) return null;
  if (!block.schedule) return 'no_schedule';
  if (block.schedule.last_run?.status === 'FAILED') return 'failed';
  if (!block.schedule.is_enabled) return 'off';
  return null;
}

const isProblem = (d: CatalogDataset) => worstTone(d.warnings) !== null;
const isOff = (d: CatalogDataset) => !!d.target && d.target.kind !== 'custom' && !d.target.is_active;

const matchesQuery = (d: CatalogDataset, q: string) =>
  [d.label, d.key, d.target?.key ?? '', ...d.sources.map((s) => s.external_code ?? '')].some((v) => v.toLowerCase().includes(q));

const rowMatches = (d: CatalogDataset, f: CollectionFilter, q: string) =>
  (!q || matchesQuery(d, q)) &&
  (!f.provider || d.sources.some((s) => s.provider === f.provider)) &&
  (f.mode === 'all' || (f.mode === 'problems' ? isProblem(d) : isOff(d)));

const blockMatches = (b: JobBlock, f: CollectionFilter, q: string) => {
  if (f.provider) return false; // 출처 필터는 데이터 기준
  const problem = jobProblem(b);
  if (f.mode === 'problems' && !problem) return false;
  // 꺼짐은 실패보다 우선순위가 낮아 jobProblem 이 'failed' 일 수 있음 → 스케줄 상태로 직접 판단 (요약 숫자와 같은 기준)
  if (f.mode === 'off' && !(b.schedule && !b.schedule.is_enabled)) return false;
  if (q && !`${b.schedule?.job_name ?? ''} ${b.jobId ?? ''}`.toLowerCase().includes(q)) return false;
  return true;
};

/** 필터를 적용한 분류 목록 (필터가 없으면 그대로, 있으면 맞는 줄이 없는 묶음·분류는 뺌) */
export function filterCollectionGroups(groups: CollectionCategory[], f: CollectionFilter): CollectionCategory[] {
  const q = f.query.trim().toLowerCase();
  if (!q && !f.provider && f.mode === 'all') return groups;
  return groups
    .map((g) => ({
      ...g,
      blocks: g.blocks
        .map((b) => {
          // 배치 이름이 검색에 걸리면 그 묶음은 통째로
          const whole = q && f.mode === 'all' && !f.provider && blockMatches(b, f, q);
          return whole
            ? b
            : { ...b, rows: b.rows.filter((d) => rowMatches(d, f, q)), sharedRows: b.sharedRows.filter((d) => rowMatches(d, f, q)) };
        })
        .filter((b, i) => {
          const original = g.blocks[i];
          return b.rows.length > 0 || b.sharedRows.length > 0 || blockMatches(original, f, q);
        }),
    }))
    .filter((g) => g.blocks.length > 0);
}

/** 위쪽 요약: 배치 수 · 데이터 수 · 확인 필요(경고) · 꺼짐(수집 꺼진 대상 + 꺼진 배치) */
export function collectionSummary(catalog: AdminDataCatalog, schedules: AdminBatchSchedule[]) {
  return {
    jobs: schedules.length,
    targets: catalog.datasets.length,
    problems: catalog.datasets.filter(isProblem).length,
    off: catalog.datasets.filter(isOff).length + schedules.filter((s) => !s.is_enabled).length,
  };
}

// 종목 코드를 받는 초기 수집 작업 (백엔드 run_single_init_task 의 stock_code 작업과 같아야 함)
const STOCK_CODE_INIT_TASKS = new Set(['tracked_stock_candles', 'tracked_stock_candles_krw', 'tracked_us_stock_candles', 'stock_daily_trends']);
export const initTaskTakesStockCode = (task: string): boolean => STOCK_CODE_INIT_TASKS.has(task);

// ---------------- 설정 대상이 없는 데이터의 과거 데이터 받기 (TODO 039) ----------------
// 수급처럼 설정 표 없이 일정으로만 모으는 데이터 → 초기 수집 작업 (백엔드 INIT_TASKS 이름)
const BACKFILL_TASK_BY_DATASET: Record<string, string> = { 'investor:net': 'investor_net' };
// 과거 데이터를 받을 곳이 없는 데이터 → 버튼 대신 보여 줄 안내
const NO_BACKFILL_NOTE_BY_DATASET: Record<string, string> = {
  'investor:daily': '장중 가집계는 과거 데이터를 받을 곳이 없어, 평일 08~20시 일정으로만 쌓입니다.',
};
export const backfillTaskOf = (datasetKey: string): string | null => BACKFILL_TASK_BY_DATASET[datasetKey] ?? null;
export const noBackfillNoteOf = (datasetKey: string): string | null => NO_BACKFILL_NOTE_BY_DATASET[datasetKey] ?? null;

// ---------------- 과거 데이터 받기: 받을 기간 버튼 (021) ----------------
const INIT_RANGE_YEARS = [1, 3, 5, 10, 20];

/** '기본(N년)' 버튼 옆에 보일 년수 (기본값과 같은 년수는 빼서 겹치지 않게) */
export const initYearChoices = (defaultYears: number | null): number[] => INIT_RANGE_YEARS.filter((y) => y !== defaultYears);

/** today(YYYY-MM-DD)에서 N년 전 같은 날 → 구간 시작일 YYYYMMDD. 그 해에 없는 2월 29일은 28일로 */
export function yearsAgoStart(years: number, today: string): string {
  const [y, m, d] = today.split('-').map(Number);
  const year = y - years;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const day = m === 2 && d === 29 && !leap ? 28 : d;
  return `${year}${String(m).padStart(2, '0')}${String(day).padStart(2, '0')}`;
}


// ---- 데이터 추가: 대시보드 메뉴 자리 (TODO 031) ----
// 시장 지수 화면은 봉차트라 봉(OHLC)이 있는 Yahoo 지표와 토스 시장 지수만 넣을 수 있음
export type MenuPlacement = 'MACRO' | 'MARKET' | 'NONE';
export const MENU_PLACEMENT_LABEL: Record<MenuPlacement, string> = { MACRO: '거시 경제', MARKET: '시장 지수', NONE: '넣지 않음' };

/** 출처별로 고를 수 있는 메뉴 자리 (앞이 기본값) */
export function menuPlacements(source: Pick<SourceForm, 'provider' | 'storage'>): MenuPlacement[] {
  if (source.storage === 'index') return ['MARKET', 'NONE'];
  if (source.provider === 'YFINANCE') return ['MACRO', 'MARKET', 'NONE'];
  return ['MACRO', 'NONE'];
}

/** 고른 값이 이 출처에 없으면 기본값 */
export function effectivePlacement(source: Pick<SourceForm, 'provider' | 'storage'>, chosen: MenuPlacement | null): MenuPlacement {
  const options = menuPlacements(source);
  return chosen && options.includes(chosen) ? chosen : options[0];
}

/** 메뉴에 넣은 뒤 완료 안내 */
export function menuAddedMessage(placement: Exclude<MenuPlacement, 'NONE'>, visible: boolean): string {
  const where = `대시보드 '${MENU_PLACEMENT_LABEL[placement]}' 메뉴`;
  return visible ? `${where}에 추가했습니다.` : `${where}에 숨긴 채 넣었습니다. 메뉴 편집에서 켜면 대시보드에 보입니다.`;
}
