// '데이터 수집 > 수집 기록' 탭: 요청한 작업 · 수집 결과 · 과거 데이터 받기(여러 데이터 한 번에) · 고급
import { twMerge } from 'tailwind-merge';
import React, { useCallback, useEffect, useState } from 'react';
import dayjs from 'dayjs';
import { DownloadCloud, RefreshCw } from 'lucide-react';
import {
  adminGetInitPeriod,
  adminSetInitPeriod,
  adminListInitTasks,
  adminListJobRuns,
  adminListRunRequests,
  adminRunInit,
  getApiErrorMessage,
  isUnauthorizedError,
} from '../../../api/client';
import type { AdminBatchJobRun, AdminRunRequest } from '../../../types';
import { LoadingSpinner } from '../../common/LoadingSpinner';
import { EmptyState } from '../../common/EmptyState';
import { FeedbackLine, SectionCard, StatusPill, useAdminAction, useAdminList } from '../adminUi';
import { BTN_PRIMARY, CHIP, INPUT, LABEL } from '../adminStyles';
import { initTaskTakesStockCode, initYearChoices, yearsAgoStart } from './collectionModel';
import { DateRangeFields, EMPTY_RANGE, rangeLabel, toInitRange, type RangeDraft } from '../DateRangeFields';

const REQUEST_TYPE_LABEL: Record<string, string> = {
  job: '지금 수집',
  init: '과거 데이터 받기',
  custom: '사용자 지표 계산',
  reload: '일정 다시 읽기',
  preview: '미리보기',
};
const POLL_MS = 4000;

export const formatElapsed = (ms: number) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)}초` : `${ms}ms`);
export const shortTime = (v: string | null) => (v ? v.slice(5, 16) : '-');

// ---------------- 최근 실행 요청 (진행 중이면 자동 새로고침) ----------------
export const RunRequestsPanel: React.FC<{ onUnauthorized: () => void; refreshKey: number }> = ({ onUnauthorized, refreshKey }) => {
  const [rows, setRows] = useState<AdminRunRequest[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    adminListRunRequests(30)
      .then((data) => {
        if (cancelled) return;
        setRows(data);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (isUnauthorizedError(err)) {
          onUnauthorized();
          return;
        }
        console.error('실행 요청 목록 조회 실패:', err);
        setError(getApiErrorMessage(err, '실행 요청 목록을 불러오지 못했습니다.'));
      });
    return () => {
      cancelled = true;
    };
  }, [onUnauthorized, refreshKey, tick]);

  const active = (rows ?? []).some((r) => r.status === 'PENDING' || r.status === 'RUNNING');
  useEffect(() => {
    if (!active) return;
    const id = window.setTimeout(() => setTick((t) => t + 1), POLL_MS);
    return () => window.clearTimeout(id);
  }, [active, rows]);

  // 브라우저와 DB 시간대가 달라도 맞도록 서버가 계산한 대기 시간 사용
  const stalePending = (rows ?? []).some((r) => r.status === 'PENDING' && (r.waiting_seconds ?? 0) > 60);

  return (
    <SectionCard
      title="요청한 작업"
      description={active ? '진행 중인 요청이 있어 4초마다 새로고침합니다.' : '지금 수집 · 과거 데이터 받기 · 사용자 지표 계산 · 일정 다시 읽기 요청이 여기에 쌓입니다.'}
      actions={
        <button type="button" onClick={() => setTick((t) => t + 1)} aria-label="새로고침" className="w-10 h-10 sm:w-9 sm:h-9 inline-flex items-center justify-center rounded-pill text-muted hover:text-ink hover:bg-surface-soft cursor-pointer">
          <RefreshCw className="w-4 h-4" />
        </button>
      }
    >
      {stalePending && (
        <p className="px-4 pt-3 text-[11px] text-red-600 dark:text-red-400">
          1분 넘게 기다리는 요청이 있습니다. 수집 프로그램(배치 워커, python -m app.worker)이 켜져 있는지 확인하세요.
        </p>
      )}
      {error ? (
        <EmptyState title={error} className="py-8" />
      ) : rows === null ? (
        <LoadingSpinner message="불러오는 중입니다..." />
      ) : rows.length === 0 ? (
        <EmptyState title="요청한 작업이 없습니다." className="py-8" />
      ) : (
        <ul className="divide-y divide-hairline max-h-[28rem] overflow-y-auto">
          {rows.map((r) => (
            <li key={r.request_id} className="px-4 py-2.5 space-y-0.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-ink min-w-0 truncate">
                  {REQUEST_TYPE_LABEL[r.request_type] ?? r.request_type} · <span className="font-mono">{r.target}</span>
                  {r.stock_code && <span className="font-mono text-muted"> ({r.stock_code})</span>}
                  {r.params?.start_date && (
                    <span className="text-muted num"> · {r.params.start_date}~{r.params.end_date ?? ''}</span>
                  )}
                </span>
                <StatusPill status={r.status} />
              </div>
              <p className="text-[11px] text-muted num">
                요청 {shortTime(r.requested_at)}
                {r.finished_at && ` · 종료 ${shortTime(r.finished_at)}`}
              </p>
              {r.error_message && <p className="text-[11px] text-red-600 dark:text-red-400 break-words">{r.error_message}</p>}
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
};

// ---------------- 실행 이력 ----------------
export const JobRunsPanel: React.FC<{
  onUnauthorized: () => void;
  jobs: { job_id: string; job_name: string }[];
  jobFilter: string;
  onJobFilterChange: (v: string) => void;
  refreshKey: number;
}> = ({ onUnauthorized, jobs, jobFilter, onJobFilterChange, refreshKey }) => {
  const [statusFilter, setStatusFilter] = useState<'' | 'SUCCESS' | 'FAILED'>('');
  // refreshKey가 바뀌면(수동 실행 요청 등) 다시 조회
  const fetcher = useCallback(() => {
    void refreshKey;
    return adminListJobRuns({ job_id: jobFilter || undefined, status: statusFilter || undefined, limit: 100 });
  }, [jobFilter, statusFilter, refreshKey]);
  const { data, error, loading, reload } = useAdminList<AdminBatchJobRun[]>(fetcher, onUnauthorized, '수집 결과를 불러오지 못했습니다.');
  const jobName = (id: string) => jobs.find((j) => j.job_id === id)?.job_name ?? '';

  return (
    <SectionCard
      title="수집 결과"
      description="정해진 일정과 지금 수집으로 돈 결과입니다 (최근 30일 보관)."
      actions={
        <button type="button" onClick={reload} aria-label="새로고침" className="w-10 h-10 sm:w-9 sm:h-9 inline-flex items-center justify-center rounded-pill text-muted hover:text-ink hover:bg-surface-soft cursor-pointer">
          <RefreshCw className="w-4 h-4" />
        </button>
      }
    >
      <div className="p-3 flex flex-wrap gap-2 border-b border-hairline">
        <select aria-label="수집 일정 선택" value={jobFilter} onChange={(e) => onJobFilterChange(e.target.value)} className={twMerge(INPUT, 'w-auto min-w-0 flex-1 sm:flex-none sm:w-64 cursor-pointer')}>
          <option value="">모든 수집 일정</option>
          {jobs.map((j) => (
            <option key={j.job_id} value={j.job_id}>
              {j.job_name}
            </option>
          ))}
        </select>
        <select aria-label="결과 선택" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as '' | 'SUCCESS' | 'FAILED')} className={twMerge(INPUT, 'w-28 cursor-pointer')}>
          <option value="">전체 결과</option>
          <option value="SUCCESS">성공</option>
          <option value="FAILED">실패</option>
        </select>
      </div>
      {loading ? (
        <LoadingSpinner message="불러오는 중입니다..." />
      ) : error ? (
        <EmptyState title={error} className="py-8" />
      ) : (data ?? []).length === 0 ? (
        <EmptyState title="수집 결과가 없습니다." description="수집이 한 번 돈 뒤부터 쌓입니다." className="py-8" />
      ) : (
        <ul className="divide-y divide-hairline max-h-[28rem] overflow-y-auto">
          {(data ?? []).map((r) => (
            <li key={r.id} className="px-4 py-2.5 space-y-0.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-ink truncate">
                  {jobName(r.job_id)} <span className="font-mono text-[11px] text-subtle">{r.job_id}</span>
                </span>
                <StatusPill status={r.status} />
              </div>
              <p className="text-[11px] text-muted num">
                {shortTime(r.started_at)} · {r.affected_rows ?? '-'}건 · {formatElapsed(r.elapsed_ms)}
              </p>
              {r.error_message && <p className="text-[11px] text-red-600 dark:text-red-400 break-words">{r.error_message}</p>}
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
};

// ---------------- 초기 수집 ----------------
const INIT_YEAR_OPTIONS = [1, 2, 3, 5, 10, 15, 20];

// 처음 세팅 기본 기간 ('고급' 안): 처음 세팅(python -m app.worker init)과 '과거 데이터 받기'의 '기본'이 몇 년치를 받을지
// 칩을 누르면 확인 후 바로 저장 (따로 저장 버튼 없음)
export const InitPeriodSetting: React.FC<{ onUnauthorized: () => void; onChanged: (years: number) => void }> = ({ onUnauthorized, onChanged }) => {
  const { data, setData, error } = useAdminList(adminGetInitPeriod, onUnauthorized, '기본 기간을 불러오지 못했습니다.');
  const { feedback, busyKey, run } = useAdminAction(onUnauthorized);
  const current = data?.years ?? null;
  const options = current !== null && !INIT_YEAR_OPTIONS.includes(current) ? [...INIT_YEAR_OPTIONS, current].sort((a, b) => a - b) : INIT_YEAR_OPTIONS;

  useEffect(() => {
    if (current !== null) onChanged(current);
  }, [current, onChanged]);

  const choose = async (years: number) => {
    if (years === current || busyKey !== null) return;
    if (!window.confirm(`처음 세팅 기본 기간을 ${years}년으로 바꿀까요? 다음에 '기본'으로 받을 때부터 적용됩니다.`)) return;
    const res = await run('period', () => adminSetInitPeriod(years), `처음 세팅 기본 기간을 ${years}년으로 바꿨습니다.`, '기본 기간을 바꾸지 못했습니다.');
    if (res.ok) setData(res.result);
  };

  return (
    <div className="space-y-2">
      <div>
        <h3 className="text-sm font-semibold text-ink">처음 세팅 기본 기간</h3>
        <p className="text-[11px] text-muted">
          처음 세팅(python -m app.worker init)과 '과거 데이터 받기'에서 '기본'을 고르면 이만큼 받습니다. 기준금리·FRED 지표와 정기 수집에는 적용되지 않습니다.
        </p>
      </div>
      {error ? (
        <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
      ) : current === null ? (
        <p className="text-xs text-muted">불러오는 중입니다...</p>
      ) : (
        <div role="radiogroup" aria-label="처음 세팅 기본 기간" className="flex flex-wrap gap-1.5">
          {options.map((y) => (
            <button
              key={y}
              type="button"
              role="radio"
              aria-checked={y === current}
              disabled={busyKey !== null}
              onClick={() => void choose(y)}
              className={twMerge(CHIP(y === current), 'num disabled:opacity-50 disabled:cursor-not-allowed')}
            >
              {y}년
            </button>
          ))}
        </div>
      )}
      {data && (
        <p className="text-xs text-muted num">
          지금 {data.years}년 · 일봉 {data.counts.D ?? '-'}개 · 주봉 {data.counts.W ?? '-'}개 · 월봉 {data.counts.M ?? '-'}개
        </p>
      )}
      <FeedbackLine feedback={feedback} />
    </div>
  );
};

// 받을 기간: 기본(설정값) · N년(오늘부터 N년 전까지, 이번 요청만) · 날짜 직접
type InitPeriodChoice = 'default' | 'custom' | number;

export const InitPanel: React.FC<{ onUnauthorized: () => void; onAccepted: () => void; defaultYears: number | null }> = ({ onUnauthorized, onAccepted, defaultYears }) => {
  const { data: tasks } = useAdminList(adminListInitTasks, onUnauthorized, '과거 데이터 받기 작업 목록을 불러오지 못했습니다.');
  const { feedback, busyKey, run } = useAdminAction(onUnauthorized);
  const [task, setTask] = useState('');
  const [stockCode, setStockCode] = useState('');
  const [periodChoice, setPeriod] = useState<InitPeriodChoice>('default');
  // 고른 년수가 나중에 기본값과 같아지면(버튼이 사라짐) '기본'으로 봄
  const period: InitPeriodChoice = periodChoice === defaultYears ? 'default' : periodChoice;
  const [rangeDraft, setRangeDraft] = useState<RangeDraft>(EMPTY_RANGE);
  const isStockTask = initTaskTakesStockCode(task);
  const { range, error: rangeError } =
    period === 'default' ? {} : period === 'custom' ? toInitRange(rangeDraft) : { range: { start_date: yearsAgoStart(period, dayjs().format('YYYY-MM-DD')) }, error: undefined };
  const defaultLabel = defaultYears === null ? '기본 기간' : `기본 기간(${defaultYears}년)`;
  const customMissing = period === 'custom' && !range && !rangeError;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task || rangeError || customMissing) return;
    const label = isStockTask && stockCode ? `${task} (${stockCode})` : task;
    if (!window.confirm(`과거 데이터 받기 [${label}] · ${range ? rangeLabel(range) : defaultLabel}을 요청할까요? 외부 API를 많이 호출해 몇 분 걸릴 수 있습니다.`)) return;
    const res = await run(
      'init',
      () => adminRunInit(task, isStockTask ? stockCode.trim() : undefined, range),
      `과거 데이터 받기 [${label}]를 요청했습니다. 위 '요청한 작업'에서 진행 상황을 보세요.`,
      '과거 데이터 받기를 요청하지 못했습니다.'
    );
    if (res.ok) onAccepted();
  };

  const choices: { key: string; value: InitPeriodChoice; label: string }[] = [
    { key: 'default', value: 'default', label: defaultYears === null ? '기본' : `기본 (${defaultYears}년)` },
    ...initYearChoices(defaultYears).map((y) => ({ key: `y${y}`, value: y as InitPeriodChoice, label: `${y}년` })),
    { key: 'custom', value: 'custom', label: '날짜 직접' },
  ];

  return (
    <SectionCard
      title="과거 데이터 받기 (여러 데이터 한 번에)"
      description="작업을 고르고 받을 기간을 정해 요청합니다. 데이터 하나만 받을 때는 수집 현황 목록에서 그 줄을 눌러 받는 게 편합니다."
    >
      <form onSubmit={submit} className="p-3 sm:p-4 grid gap-3 sm:grid-cols-2 items-end">
        <label className="block space-y-1">
          <span className={LABEL}>작업</span>
          <select value={task} onChange={(e) => setTask(e.target.value)} className={twMerge(INPUT, 'cursor-pointer')}>
            <option value="">선택하세요</option>
            {(tasks ?? []).map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1">
          <span className={LABEL}>종목 코드 (선택)</span>
          <input value={stockCode} onChange={(e) => setStockCode(e.target.value.toUpperCase())} disabled={!isStockTask} placeholder={isStockTask ? '비우면 전체' : '종목 작업만'} className={twMerge(INPUT, 'font-mono')} />
        </label>
        <div className="sm:col-span-2 space-y-1.5">
          <span id="init-period-label" className={LABEL}>
            받을 기간
          </span>
          <div role="radiogroup" aria-labelledby="init-period-label" className="flex flex-wrap gap-1.5">
            {choices.map((c) => (
              <button
                key={c.key}
                type="button"
                role="radio"
                aria-checked={period === c.value}
                disabled={busyKey !== null}
                onClick={() => setPeriod(c.value)}
                className={twMerge(CHIP(period === c.value), 'num disabled:opacity-50 disabled:cursor-not-allowed')}
              >
                {c.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted num">
            {period === 'default'
              ? `날짜를 정하지 않고 처음 세팅 기본 기간${defaultYears === null ? '' : `(${defaultYears}년)`}만큼 받습니다. 기본 기간은 아래 '고급'에서 바꿉니다.`
              : period === 'custom'
                ? '시작일을 고르세요. 종료일을 비우면 오늘까지 받습니다.'
                : `${range ? rangeLabel(range) : ''} 구간을 받습니다 (이번 요청만).`}
          </p>
        </div>
        {period === 'custom' && <DateRangeFields value={rangeDraft} onChange={setRangeDraft} disabled={busyKey !== null} idPrefix="init" />}
        <button type="submit" disabled={!task || busyKey !== null || !!rangeError || customMissing} className={twMerge(BTN_PRIMARY, 'sm:col-span-2 sm:justify-self-end')}>
          <DownloadCloud className="w-4 h-4" />
          요청
        </button>
        <div className="sm:col-span-2">
          {rangeError && <p className="text-[11px] text-red-600 dark:text-red-400">{rangeError}</p>}
          <FeedbackLine feedback={feedback} />
        </div>
      </form>
    </SectionCard>
  );
};


// 탭 전체 배치: 요청한 작업·수집 결과를 위에(PC는 나란히), 과거 데이터 받기와 고급(처음 세팅 기본 기간 · advanced)은 아래
export const RunHistory: React.FC<{
  onUnauthorized: () => void;
  refreshKey: number;
  onAccepted: () => void;
  jobs: { job_id: string; job_name: string }[];
  jobFilter: string;
  onJobFilterChange: (v: string) => void;
  advanced?: React.ReactNode;
}> = ({ onUnauthorized, refreshKey, onAccepted, jobs, jobFilter, onJobFilterChange, advanced }) => {
  const [defaultYears, setDefaultYears] = useState<number | null>(null);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 items-start">
        <RunRequestsPanel onUnauthorized={onUnauthorized} refreshKey={refreshKey} />
        <div id="admin-job-runs" className="scroll-mt-20 min-w-0">
          <JobRunsPanel onUnauthorized={onUnauthorized} jobs={jobs} jobFilter={jobFilter} onJobFilterChange={onJobFilterChange} refreshKey={refreshKey} />
        </div>
      </div>
      <InitPanel onUnauthorized={onUnauthorized} onAccepted={onAccepted} defaultYears={defaultYears} />
      <SectionCard title="고급" description="자주 바꾸지 않는 설정입니다.">
        <div className="p-4 space-y-4">
          <InitPeriodSetting onUnauthorized={onUnauthorized} onChanged={setDefaultYears} />
          {advanced && <div className="pt-4 border-t border-hairline">{advanced}</div>}
        </div>
      </SectionCard>
    </div>
  );
};
