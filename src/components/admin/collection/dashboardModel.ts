// '데이터 수집' 수집 현황판 계산 (순수 함수, tests/admin-collection-dashboard.test.ts)
// 신선도 · 원인별 확인할 것 · 오늘의 수집 시간표 줄 · 출처 통합 검색
import type { AdminBatchSchedule, CatalogDataset, CatalogWarning, SourceCatalogItem } from '../../../api/types';
import type { CollectionCategory } from './collectionModel.ts';
import { runsOnDay } from './scheduleModel.ts';

// ---------------- 신선도 ----------------
export type FreshState = 'none' | 'stale' | 'ok' | 'fresh';
export interface Freshness {
  label: string;
  level: 0 | 1 | 2 | 3; // 막대 칸 수
  state: FreshState;
}

const ymdToDate = (ymd: string) => new Date(Number(ymd.slice(0, 4)), Number(ymd.slice(4, 6)) - 1, Number(ymd.slice(6, 8)));

export function freshness(latest: string | null, warnings: CatalogWarning[], today: Date): Freshness {
  if (!latest) return { label: '아직 없음', level: 0, state: 'none' };
  const midnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.max(0, Math.round((midnight.getTime() - ymdToDate(latest).getTime()) / 86_400_000));
  const label =
    days === 0
      ? '오늘'
      : days === 1
        ? '어제'
        : days < 7
          ? `${days}일 전`
          : days < 30
            ? `${Math.floor(days / 7)}주 전`
            : days < 365
              ? `${Math.floor(days / 30)}개월 전`
              : `${Math.floor(days / 365)}년 전`;
  if (warnings.includes('STALE')) return { label, level: 1, state: 'stale' };
  return days <= 1 ? { label, level: 3, state: 'fresh' } : { label, level: 2, state: 'ok' };
}

// ---------------- 원인별 확인할 것 ----------------
export type ProblemKind = 'failed' | 'missing' | 'off' | 'stale' | 'menu_visible' | 'mismatch';
export interface Problem {
  id: string;
  kind: ProblemKind;
  tone: 'error' | 'warn';
  title: string;
  detail: string; // 쉬운 설명 한 줄
  error?: string; // 실패 묶음의 오류 원문 (펼쳐 보기)
  datasetKeys: string[];
  jobIds: string[];
  // 바로 고치는 동작: 실패한 일정 지금 다시 수집 / 꺼진 일정 켜기 / 과거 데이터 다시 받기
  action: 'run' | 'enable' | 'backfill' | null;
}

// 오류 문구 정리: 첫 줄, 'Exception: ' 같은 접두어 제거
export const normalizeError = (msg: string | null): string =>
  (msg ?? '').split('\n')[0].trim().replace(/^[A-Za-z.]*(Exception|Error):\s*/, '') || '오류 내용이 기록되지 않았습니다.';

const failureTitle = (msg: string) =>
  /토큰/.test(msg) ? '토스 로그인 토큰을 받지 못해 수집이 실패했습니다' : '마지막 수집이 실패했습니다';
const failureHint = (msg: string) =>
  /토큰/.test(msg)
    ? '토스 토큰은 운영 서버에서만 발급됩니다. 운영에서도 보이면 토스 API 키 설정을 확인하세요.'
    : '지금 다시 수집해 보고, 같은 오류가 반복되면 아래 오류 내용을 확인하세요.';

export function groupProblems(datasets: CatalogDataset[], schedules: AdminBatchSchedule[]): Problem[] {
  const usesJob = (d: CatalogDataset, jobIds: string[]) => d.sources.some((s) => jobIds.includes(s.job.job_id));
  const withWarning = (w: CatalogWarning) => datasets.filter((d) => d.warnings.includes(w));

  // 1) 실패: 같은 원인끼리 (토스 토큰은 문구가 조금 달라도 한 원인, 나머지는 같은 문구)
  const byCause = new Map<string, { jobIds: string[]; messages: string[] }>();
  for (const s of schedules) {
    if (s.last_run?.status !== 'FAILED') continue;
    const msg = normalizeError(s.last_run.error_message);
    const cause = /토큰/.test(msg) ? 'toss-token' : msg;
    const g = byCause.get(cause) ?? { jobIds: [], messages: [] };
    g.jobIds.push(s.job_id);
    if (!g.messages.includes(msg)) g.messages.push(msg);
    byCause.set(cause, g);
  }
  const failed: Problem[] = [...byCause.values()]
    .map(({ jobIds, messages }, i) => ({
      id: `failed:${i}`,
      kind: 'failed' as const,
      tone: 'error' as const,
      title: failureTitle(messages[0]),
      detail: failureHint(messages[0]),
      error: messages.join('\n'),
      datasetKeys: datasets.filter((d) => usesJob(d, jobIds)).map((d) => d.key),
      jobIds,
      action: 'run' as const,
    }))
    .sort((a, b) => b.datasetKeys.length - a.datasetKeys.length);
  const inFailed = new Set(failed.flatMap((p) => p.datasetKeys));

  const out: Problem[] = [...failed];
  const push = (p: Omit<Problem, 'id'>) => {
    if (p.datasetKeys.length || p.jobIds.length) out.push({ ...p, id: p.kind });
  };

  // 2) 수집 일정 없음
  push({
    kind: 'missing',
    tone: 'error',
    title: '수집 일정이 없어 데이터가 들어오지 않습니다',
    detail: '이 데이터를 정기적으로 모으는 일정이 없습니다. 개발 쪽 설정이 필요합니다.',
    datasetKeys: datasets.filter((d) => d.warnings.includes('NO_JOB') || d.warnings.includes('NO_SCHEDULE')).map((d) => d.key),
    jobIds: [],
    action: null,
  });
  // 3) 꺼진 일정 (데이터가 없는 배치도)
  const offJobs = schedules.filter((s) => !s.is_enabled).map((s) => s.job_id);
  push({
    kind: 'off',
    tone: 'warn',
    title: '수집 일정이 꺼져 있습니다',
    detail: '꺼진 일정은 정기 수집이 돌지 않습니다. 켜면 다음 시각부터 다시 모읍니다.',
    datasetKeys: datasets.filter((d) => usesJob(d, offJobs)).map((d) => d.key),
    jobIds: offJobs,
    action: 'enable',
  });
  // 4) 오래됨 (실패·꺼짐 때문인 것은 그쪽에서 다룸)
  push({
    kind: 'stale',
    tone: 'warn',
    title: '새 데이터가 한동안 들어오지 않았습니다',
    detail: '수집은 돌고 있지만 최신 데이터가 오래됐습니다. 과거 데이터를 다시 받거나, 출처에 새 값이 있는지 확인하세요.',
    datasetKeys: withWarning('STALE')
      .filter((d) => !inFailed.has(d.key) && !usesJob(d, offJobs))
      .map((d) => d.key),
    jobIds: [],
    action: 'backfill',
  });
  // 5) 수집 꺼짐인데 메뉴 보임 · 설정 불일치
  push({
    kind: 'menu_visible',
    tone: 'warn',
    title: '수집을 껐는데 대시보드 메뉴에는 보입니다',
    detail: '대시보드에서 오래된 값이 보일 수 있습니다. 수집을 다시 켜거나 메뉴 편집에서 숨기세요.',
    datasetKeys: withWarning('TARGET_OFF_MENU_VISIBLE').map((d) => d.key),
    jobIds: [],
    action: null,
  });
  push({
    kind: 'mismatch',
    tone: 'warn',
    title: '설정과 실제로 모으는 대상이 다릅니다',
    detail: '저장된 외부 코드와 수집 코드에 고정된 대상이 다릅니다. 표시는 실제로 모으는 대상 기준입니다.',
    datasetKeys: withWarning('CONFIG_MISMATCH').map((d) => d.key),
    jobIds: [],
    action: null,
  });
  return out;
}

// ---------------- 오늘의 수집 시간표 ----------------
export type LaneStatus = 'ok' | 'failed' | 'off' | 'none';
export interface TimelineLane {
  code: string;
  label: string;
  minutes: number[]; // 켜진 일정이 그날 도는 시각 (0시부터의 분, 중복 없음)
  status: LaneStatus;
  next: string | null; // 켜진 일정 중 가장 이른 다음 수집
  jobIds: string[];
}

export function timelineLanes(groups: CollectionCategory[], date: Date): TimelineLane[] {
  const lanes: TimelineLane[] = [];
  for (const g of groups) {
    const scheds = g.blocks.map((b) => b.schedule).filter((s): s is AdminBatchSchedule => !!s);
    if (scheds.length === 0) continue;
    const on = scheds.filter((s) => s.is_enabled);
    const minutes = [...new Set(on.flatMap((s) => runsOnDay(s.day_of_week, s.hour, s.minute, date) ?? []))].sort((a, b) => a - b);
    const status: LaneStatus = scheds.some((s) => s.last_run?.status === 'FAILED')
      ? 'failed'
      : on.length === 0
        ? 'off'
        : scheds.some((s) => s.last_run?.status === 'SUCCESS')
          ? 'ok'
          : 'none';
    const next = on.map((s) => s.next_update_at).filter((v): v is string => !!v).sort()[0] ?? null;
    lanes.push({ code: g.code, label: g.label, minutes, status, next, jobIds: scheds.map((s) => s.job_id) });
  }
  return lanes;
}

// ---------------- 출처 통합 검색 ----------------
/** 숨긴 항목을 뺀 모든 출처의 수집 가능 목록에서 검색 (코드 일치 → 코드 앞부분 → 이름 앞부분 → 나머지, 같은 순위는 서버 순서) */
export function searchCatalog(items: SourceCatalogItem[], query: string): SourceCatalogItem[] {
  const active = items.filter((it) => it.is_active);
  const q = query.trim().toLowerCase().replace(/^\^/, '');
  if (!q) return active;
  const code = (it: SourceCatalogItem) => it.code.toLowerCase().replace(/^\^/, '');
  const rank = (it: SourceCatalogItem) => {
    if (code(it) === q) return 0;
    if (code(it).startsWith(q)) return 1;
    if (it.name.toLowerCase().startsWith(q)) return 2;
    return 3;
  };
  return active
    .filter((it) => [it.name, it.name_en ?? '', it.code, it.category, code(it)].some((v) => v.toLowerCase().includes(q)))
    .map((it, i) => ({ it, i, r: rank(it) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.it);
}

// ---------------- 데이터 목록 줄 ----------------
export type ListEntry =
  | { kind: 'data'; d: CatalogDataset; jobId: string | null } // jobId: 이 데이터를 주로 모으는 일정
  | { kind: 'job'; jobId: string; schedule: AdminBatchSchedule | null }; // 아직 모으는 데이터가 없는 일정 (리포트, 관리자 추가 출처)

export interface ListCategory {
  code: string;
  label: string;
  entries: ListEntry[];
}

/**
 * 분류별 목록 줄. shown 은 검색·필터를 적용한 묶음, all 은 원래 묶음(데이터 없는 일정인지 판단용).
 * only 가 있으면(확인할 것에서 고른 묶음) 그 데이터·일정만.
 */
export function buildDataList(
  shown: CollectionCategory[],
  all: CollectionCategory[],
  only: { datasetKeys: string[]; jobIds: string[] } | null
): ListCategory[] {
  const emptyJobs = new Set(
    all.flatMap((g) => g.blocks).filter((b) => b.jobId && b.rows.length === 0 && b.sharedRows.length === 0).map((b) => b.jobId as string)
  );
  return shown
    .map((g) => ({
      code: g.code,
      label: g.label,
      entries: g.blocks.flatMap((b): ListEntry[] => {
        const rows: ListEntry[] = b.rows
          .filter((d) => !only || only.datasetKeys.includes(d.key))
          .map((d) => ({ kind: 'data', d, jobId: b.jobId }));
        if (b.jobId && emptyJobs.has(b.jobId) && (!only || only.jobIds.includes(b.jobId))) rows.push({ kind: 'job', jobId: b.jobId, schedule: b.schedule });
        return rows;
      }),
    }))
    .filter((c) => c.entries.length > 0);
}

// ---------------- 데이터 줄 상태 ----------------
export type RowTone = 'ok' | 'warn' | 'error' | 'off';
const ROW_STATUS: [CatalogWarning[], RowTone, string][] = [
  [['LAST_RUN_FAILED'], 'error', '수집 실패'],
  [['NO_JOB', 'NO_SCHEDULE'], 'error', '일정 없음'],
  [['SCHEDULE_OFF'], 'warn', '일정 꺼짐'],
  [['STALE'], 'warn', '오래됨'],
  [['CONFIG_MISMATCH'], 'warn', '설정 다름'],
  [['TARGET_OFF_MENU_VISIBLE'], 'warn', '꺼짐·메뉴 보임'],
];

/** 줄 앞 점의 색과 함께 보이는 짧은 상태 (수집을 끈 대상은 꺼짐이 먼저) */
export function rowStatus(d: CatalogDataset): { tone: RowTone; text: string } {
  if (d.target && d.target.kind !== 'custom' && !d.target.is_active) return { tone: 'off', text: '수집 꺼짐' };
  for (const [codes, tone, text] of ROW_STATUS) if (codes.some((c) => d.warnings.includes(c))) return { tone, text };
  return { tone: 'ok', text: '정상' };
}
