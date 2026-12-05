// 데이터·수집 일정 상세 (겹창 안): 상태 문장, 최근 수집, 켜기/지금 수집/과거 데이터, 모으는 곳(일정 바꾸기), 메뉴, 설정, 기술 정보
import { twMerge } from 'tailwind-merge';
import React, { useCallback, useEffect, useState } from 'react';
import { CalendarClock, ChevronRight, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { adminListJobRuns } from '../../../api/client';
import type {
  AdminBatchJobRun,
  AdminBatchSchedule,
  AdminMacroConfig,
  AdminMarketIndexConfig,
  AdminTrackedStock,
  CatalogDataset,
  InitDateRange,
} from '../../../types';
import { Toggle, useAdminList } from '../adminUi';
import { BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY, INPUT, LABEL } from '../adminStyles';
import { BackfillButton } from '../DateRangeFields';
import { PROVIDER_SHORT, WARNING_META, focusHref, formatYmd, isExternalView } from '../catalogUi';
import { noBackfillNoteOf, type AddTarget } from './collectionModel';
import { freshness, normalizeError, rowStatus } from './dashboardModel';
import { FreshnessMeter, TONE_DOT, TONE_TEXT, scheduleLabel } from './DataList';
import { formatElapsed, shortTime } from './RunHistory';
import { ScheduleEditor, type ScheduleInput } from './ScheduleEditor';
import { ConfirmButton, Sheet } from './Sheet';

export const MARKETS = ['KOSPI', 'KOSDAQ', 'KONEX', 'NASDAQ', 'NYSE', 'AMEX'];

export type StockInput = { stock_name: string; market: string; is_active: boolean };
export type MacroInput = { series_id: string; name: string; unit: string; is_active: boolean };
export type RowConfig =
  | { kind: 'stock'; stock: AdminTrackedStock }
  | { kind: 'macro'; cfg: AdminMacroConfig }
  | { kind: 'index'; idx: AdminMarketIndexConfig }
  // 설정 대상은 없고 과거 데이터 받기 작업만 있는 데이터 (수급, TODO 039)
  | { kind: 'task'; task: string }
  | null;

export interface DetailActions {
  // 성공하면 true (편집 칸은 성공했을 때만 정리)
  saveStock: (code: string, input: StockInput) => Promise<boolean>;
  saveMacro: (symbol: string, input: MacroInput) => Promise<boolean>;
  toggleIndex: (idx: AdminMarketIndexConfig, next: boolean) => Promise<void>;
  backfill: (config: NonNullable<RowConfig>, range?: InitDateRange) => Promise<void>;
  remove: (config: NonNullable<RowConfig>) => Promise<boolean>;
  saveSchedule: (jobId: string, input: ScheduleInput) => Promise<boolean>;
  runJob: (jobId: string) => Promise<void>;
}

export type DetailTarget = { kind: 'data'; key: string } | { kind: 'job'; jobId: string };

const H3 = 'text-sm font-semibold text-ink';
const SELECT = twMerge(INPUT, 'pr-8 cursor-pointer');

// ---------------- 최근 수집 ----------------
const RecentRuns: React.FC<{ jobId: string; jobName?: string; onUnauthorized: () => void; refreshKey: number }> = ({ jobId, jobName, onUnauthorized, refreshKey }) => {
  const fetcher = useCallback(() => adminListJobRuns({ job_id: jobId, limit: 20 }), [jobId]);
  const { data, error, loading, reload } = useAdminList<AdminBatchJobRun[]>(fetcher, onUnauthorized, '최근 수집 기록을 불러오지 못했습니다.');
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => {
    if (refreshKey > 0) reload();
  }, [refreshKey, reload]);

  const runs = [...(data ?? [])].reverse(); // 오래된 것 → 최근
  const sel = runs.find((r) => r.id === picked) ?? runs[runs.length - 1];
  const failed = runs.filter((r) => r.status === 'FAILED').length;
  return (
    <section className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className={H3}>
          최근 수집 {runs.length > 0 && <span className="num font-normal text-muted">{runs.length}회</span>}
          {jobName && <span className="block text-xs font-normal text-muted">{jobName}</span>}
        </h3>
        {runs.length > 0 && (
          <span className="text-xs text-muted">
            성공 <span className="num text-ink">{runs.length - failed}</span> · 실패 <span className={`num ${failed ? 'text-red-600 dark:text-red-400' : 'text-ink'}`}>{failed}</span>
          </span>
        )}
      </div>
      {loading && !data ? (
        <p className="text-xs text-muted">불러오는 중...</p>
      ) : error ? (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">{error}</p>
      ) : runs.length === 0 ? (
        <p className="text-xs text-muted">아직 수집 기록이 없습니다. 지금 수집을 누르거나 다음 일정을 기다리세요.</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-1" role="list" aria-label="최근 수집 (왼쪽이 오래된 것)">
            {runs.map((r) => (
              <button
                key={r.id}
                type="button"
                role="listitem"
                aria-label={`${shortTime(r.started_at)} ${r.status === 'FAILED' ? '실패' : '성공'}`}
                aria-current={sel?.id === r.id}
                onClick={() => setPicked(r.id)}
                className={`w-6 h-10 sm:h-7 inline-flex items-center justify-center rounded cursor-pointer ${sel?.id === r.id ? 'bg-surface-soft ring-1 ring-ink' : 'hover:bg-surface-soft'}`}
              >
                <span aria-hidden className={`w-2.5 h-2.5 rounded-full ${r.status === 'FAILED' ? 'bg-red-600 dark:bg-red-500' : 'bg-emerald-600 dark:bg-emerald-500'}`} />
              </button>
            ))}
          </div>
          {sel && (
            <p className="text-xs text-muted break-words">
              <span className="num text-ink">{shortTime(sel.started_at)}</span> · {sel.status === 'FAILED' ? <span className="text-red-600 dark:text-red-400">실패</span> : '성공'} ·{' '}
              <span className="num">{sel.affected_rows ?? '-'}</span>건 · {formatElapsed(sel.elapsed_ms)}
              {sel.error_message && <span className="block mt-0.5 text-red-600 dark:text-red-400">{normalizeError(sel.error_message)}</span>}
            </p>
          )}
        </>
      )}
    </section>
  );
};

// ---------------- 모으는 곳 한 줄 (일정 바꾸기) ----------------
const JobLine: React.FC<{
  jobId: string;
  provider?: string;
  code?: string | null;
  schedule: AdminBatchSchedule | null;
  sharedNames: string[];
  busy: boolean;
  actions: DetailActions;
  onOpenJob?: () => void;
}> = ({ jobId, provider, code, schedule, sharedNames, busy, actions, onOpenJob }) => {
  const [editing, setEditing] = useState(false);
  const last = schedule?.last_run;
  return (
    <li className="py-3 space-y-2">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          {onOpenJob ? (
            <button type="button" onClick={onOpenJob} className="min-h-10 sm:min-h-0 text-sm font-medium text-ink text-left hover:underline underline-offset-2 cursor-pointer inline-flex items-center gap-0.5">
              {schedule?.job_name ?? jobId}
              <ChevronRight aria-hidden className="w-4 h-4 text-subtle" />
            </button>
          ) : (
            <p className="text-sm font-medium text-ink">{schedule?.job_name ?? jobId}</p>
          )}
          <p className="text-xs text-muted">
            {provider && `${PROVIDER_SHORT[provider] ?? provider}${code ? ` · ${code}` : ''} · `}
            <span className={schedule && !schedule.is_enabled ? 'text-amber-700 dark:text-amber-400' : 'text-ink'}>{scheduleLabel(schedule)}</span>
          </p>
          <p className="text-xs text-muted">
            마지막{' '}
            {last ? (
              <>
                <span className="num text-ink">{shortTime(last.started_at)}</span>{' '}
                <span className={last.status === 'FAILED' ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}>{last.status === 'FAILED' ? '실패' : '성공'}</span>
              </>
            ) : (
              '기록 없음'
            )}
            {schedule?.is_enabled && schedule.next_update_at && (
              <>
                {' '}
                · 다음 <span className="num text-ink">{shortTime(schedule.next_update_at)}</span>
              </>
            )}
          </p>
        </div>
        {schedule && (
          <Toggle
            checked={schedule.is_enabled}
            label={`${schedule.job_name} 일정 ${schedule.is_enabled ? '켜짐' : '꺼짐'}`}
            disabled={busy}
            onChange={(v) => void actions.saveSchedule(jobId, { day_of_week: schedule.day_of_week, hour: schedule.hour, minute: schedule.minute, is_enabled: v })}
          />
        )}
      </div>
      {schedule && !editing && (
        <button type="button" onClick={() => setEditing(true)} className={BTN_SECONDARY}>
          <CalendarClock className="w-4 h-4" />
          일정 바꾸기
        </button>
      )}
      {schedule && editing && (
        <ScheduleEditor
          key={`${schedule.day_of_week}|${schedule.hour}|${schedule.minute}`}
          s={schedule}
          sharedNames={sharedNames}
          busy={busy}
          onSave={async (input) => {
            if (await actions.saveSchedule(jobId, input)) setEditing(false);
          }}
          onClose={() => setEditing(false)}
        />
      )}
    </li>
  );
};

// ---------------- 이름·시장·코드 수정 + 삭제 ----------------
const TargetSettings: React.FC<{ d: CatalogDataset; config: RowConfig; busy: boolean; actions: DetailActions; onDeleted: () => void }> = ({ d, config, busy, actions, onDeleted }) => {
  const stock = config?.kind === 'stock' ? config.stock : null;
  const cfg = config?.kind === 'macro' ? config.cfg : null;
  const [name, setName] = useState(stock?.stock_name ?? cfg?.name ?? '');
  const [market, setMarket] = useState(stock?.market ?? 'KOSPI');
  const [seriesId, setSeriesId] = useState(cfg?.series_id ?? '');
  const [unit, setUnit] = useState(cfg?.unit ?? '');
  const canDelete = config?.kind === 'stock' || (config?.kind === 'macro' && config.cfg.deletable) || (config?.kind === 'index' && config.idx.deletable);

  if (d.target?.kind === 'custom') {
    return (
      <p className="text-sm text-muted">
        사용자 지표는{' '}
        <a href="#custom" className="text-ink underline underline-offset-2">
          사용자 지표 화면
        </a>
        에서 SQL과 이름을 고칩니다.
      </p>
    );
  }
  if (!config || config.kind === 'task') return <p className="text-sm text-muted">여기서 바꿀 수 있는 설정이 없습니다.</p>;

  const dirty = stock
    ? name.trim() !== stock.stock_name || market !== (stock.market ?? 'KOSPI')
    : !!cfg && (seriesId.trim() !== cfg.series_id || name.trim() !== cfg.name || unit.trim() !== (cfg.unit ?? ''));
  const save = async () => {
    if (stock) await actions.saveStock(stock.stock_code, { stock_name: name.trim(), market, is_active: stock.is_active });
    else if (cfg) await actions.saveMacro(cfg.symbol, { series_id: seriesId.trim(), name: name.trim(), unit: unit.trim(), is_active: cfg.is_active });
  };
  const deleteText =
    config.kind === 'stock'
      ? `${config.stock.stock_name}을 관심 종목에서 삭제할까요? 이미 모은 데이터는 남습니다. 잠시 멈추려면 삭제 대신 수집을 끄세요.`
      : `${d.label}을 수집 대상에서 삭제할까요? 이미 모은 데이터는 남습니다.`;

  return (
    <div className="space-y-3">
      {config.kind === 'index' ? (
        <p className="text-sm text-muted">지수 이름은 수집할 때 쓰는 조회 키라 바꿀 수 없습니다.</p>
      ) : cfg && !cfg.editable ? (
        <p className="text-sm text-muted">기준금리는 수집 코드에 대상이 고정돼 있어 여기서 바꿀 수 없습니다.</p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {cfg && (
            <label className="block space-y-1">
              <span className={LABEL}>외부 코드</span>
              <input aria-label={`${cfg.symbol} 외부 코드`} value={seriesId} onChange={(e) => setSeriesId(e.target.value)} maxLength={50} spellCheck={false} className={twMerge(INPUT, 'font-mono')} />
            </label>
          )}
          <label className={`block space-y-1 ${stock ? '' : ''}`}>
            <span className={LABEL}>{stock ? '종목명' : '이름'}</span>
            <input aria-label={stock ? `${stock.stock_code} 종목명` : `${cfg?.symbol} 이름`} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} className={INPUT} />
          </label>
          {cfg && (
            <label className="block space-y-1">
              <span className={LABEL}>단위</span>
              <input aria-label={`${cfg.symbol} 단위`} value={unit} onChange={(e) => setUnit(e.target.value)} maxLength={20} className={INPUT} />
            </label>
          )}
          {stock && (
            <label className="block space-y-1">
              <span className={LABEL}>시장</span>
              <select aria-label={`${stock.stock_code} 시장`} value={market} onChange={(e) => setMarket(e.target.value)} className={SELECT}>
                {MARKETS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="sm:col-span-2 flex flex-wrap items-center gap-2">
            <button type="button" disabled={busy || !dirty || !name.trim() || (!!cfg && !seriesId.trim())} onClick={() => void save()} className={BTN_PRIMARY}>
              <Pencil className="w-4 h-4" />
              저장
            </button>
            {cfg && <span className="text-xs text-muted">외부 코드를 바꾸면 다음 수집부터 다른 데이터를 받아 옵니다.</span>}
          </div>
        </div>
      )}
      {canDelete && (
        <div className="flex flex-wrap gap-2 pt-1">
          <ConfirmButton
            label={
              <>
                <Trash2 className="w-4 h-4" />
                삭제
              </>
            }
            question={deleteText}
            confirmLabel="삭제"
            disabled={busy}
            className={BTN_DANGER}
            confirmClassName={twMerge(BTN_DANGER, 'border-red-500')}
            onConfirm={async () => {
              if (await actions.remove(config)) onDeleted();
            }}
          />
        </div>
      )}
    </div>
  );
};

// ---------------- 상세 본문 ----------------
interface DetailPanelProps {
  target: DetailTarget;
  datasets: CatalogDataset[];
  schedules: AdminBatchSchedule[];
  groupLabel: (code: string) => string;
  primaryJobOf: (datasetKey: string) => string | null;
  addTargetOf: (jobId: string) => AddTarget | null;
  configOf: (d: CatalogDataset) => RowConfig;
  busy: boolean;
  today: Date;
  refreshKey: number;
  actions: DetailActions;
  onUnauthorized: () => void;
  onOpen: (t: DetailTarget) => void;
  onBack?: () => void;
  onClose: () => void;
  onAdd: (t: AddTarget) => void;
}

export const DetailPanel: React.FC<DetailPanelProps> = (p) => {
  const { target, datasets, schedules, busy, actions } = p;
  const schedOf = (id: string) => schedules.find((s) => s.job_id === id) ?? null;
  const usersOf = (jobId: string) => datasets.filter((d) => d.sources.some((s) => s.job.job_id === jobId));

  // ---- 수집 일정 상세 ----
  if (target.kind === 'job') {
    const s = schedOf(target.jobId);
    const users = usersOf(target.jobId);
    const add = p.addTargetOf(target.jobId);
    const last = s?.last_run;
    return (
      <Sheet title={s?.job_name ?? target.jobId} subtitle="수집 일정" onClose={p.onClose} onBack={p.onBack}>
        <div className="space-y-6">
          <section className="space-y-1.5">
            <p className="text-base text-ink">{s ? scheduleLabel(s) : '이 수집은 일정이 등록되지 않아 정기적으로 돌지 않습니다.'}</p>
            {last?.status === 'FAILED' && <p className="text-sm text-red-600 dark:text-red-400 break-words">마지막 수집 실패: {normalizeError(last.error_message)}</p>}
          </section>
          {s && (
            <div className="flex flex-wrap items-center gap-2">
              <ConfirmButton
                label={
                  <>
                    <Play className="w-4 h-4" />
                    지금 수집
                  </>
                }
                question={`'${s.job_name}'을 지금 한 번 돌립니다.${users.length > 1 ? ` 이 일정의 데이터 ${users.length}개를 함께 모읍니다.` : ''}`}
                confirmLabel="지금 수집"
                disabled={busy}
                className={BTN_PRIMARY}
                confirmClassName={BTN_PRIMARY}
                onConfirm={() => void actions.runJob(s.job_id)}
              />
            </div>
          )}
          <RecentRuns key={target.jobId} jobId={target.jobId} onUnauthorized={p.onUnauthorized} refreshKey={p.refreshKey} />
          {s && (
            <section className="space-y-1">
              <h3 className={H3}>일정</h3>
              <ul>
                <JobLine jobId={target.jobId} schedule={s} sharedNames={users.map((d) => d.label)} busy={busy} actions={actions} />
              </ul>
            </section>
          )}
          <section className="space-y-2">
            <h3 className={H3}>
              이 일정이 모으는 데이터 <span className="num font-normal text-muted">{users.length}</span>
            </h3>
            {users.length === 0 ? (
              <p className="text-sm text-muted">아직 이 일정이 모으는 데이터가 없습니다.</p>
            ) : (
              <ul className="divide-y divide-hairline-soft border-y border-hairline-soft">
                {users.map((d) => {
                  const st = rowStatus(d);
                  return (
                    <li key={d.key}>
                      <button type="button" onClick={() => p.onOpen({ kind: 'data', key: d.key })} className="w-full flex items-center gap-3 px-1 py-2.5 text-left hover:bg-surface-soft cursor-pointer">
                        <span aria-hidden className={`w-2 h-2 rounded-full shrink-0 ${TONE_DOT[st.tone]}`} />
                        <span className="text-sm text-ink flex-1 min-w-0 truncate">{d.label}</span>
                        {st.tone !== 'ok' && <span className={`text-xs ${TONE_TEXT[st.tone]}`}>{st.text}</span>}
                        <ChevronRight aria-hidden className="w-4 h-4 text-subtle" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {add && (
              <button type="button" onClick={() => p.onAdd(add)} className={BTN_SECONDARY}>
                <Plus className="w-4 h-4" />
                {add.kind === 'stock' ? '관심 종목 추가' : `${add.label}에서 데이터 추가`}
              </button>
            )}
          </section>
          <details className="text-xs text-muted">
            <summary className="cursor-pointer select-none h-10 inline-flex items-center hover:text-ink">기술 정보</summary>
            <div className="space-y-0.5 pb-2">
              <p>
                수집 id <span className="font-mono text-ink">{target.jobId}</span>
              </p>
              {s && (
                <p>
                  cron <span className="font-mono text-ink">{s.day_of_week} · {s.hour}시 · {s.minute}분</span>
                </p>
              )}
              {s?.description && <p className="break-words">{s.description}</p>}
            </div>
          </details>
        </div>
      </Sheet>
    );
  }

  // ---- 데이터 상세 ----
  const d = datasets.find((x) => x.key === target.key);
  if (!d) {
    return (
      <Sheet title="데이터를 찾을 수 없습니다" onClose={p.onClose} onBack={p.onBack}>
        <p className="text-sm text-muted">삭제됐거나 주소가 잘못됐습니다. 목록에서 다시 골라 주세요.</p>
      </Sheet>
    );
  }
  const config = p.configOf(d);
  const st = rowStatus(d);
  const f = freshness(d.latest_date, d.warnings, p.today);
  const primaryJob = p.primaryJobOf(d.key) ?? d.sources[0]?.job.job_id ?? null;
  const primary = d.sources.find((s) => s.job.job_id === primaryJob) ?? d.sources[0];
  const primarySched = primaryJob ? schedOf(primaryJob) : null;
  const active =
    config?.kind === 'stock' ? config.stock.is_active : config?.kind === 'macro' ? config.cfg.is_active : config?.kind === 'index' ? config.idx.is_active : true;
  const canToggle = config?.kind === 'stock' || config?.kind === 'index' || (config?.kind === 'macro' && config.cfg.editable);
  // 미국 관심 종목은 TradingView 로 보여 주고 수집하지 않아 과거 데이터를 받지 않음 (TODO 025)
  const canBackfill =
    (config?.kind === 'stock' && !isExternalView(d)) || config?.kind === 'index' || config?.kind === 'task' || (config?.kind === 'macro' && !!config.cfg.backfill_task);
  const noBackfillNote = canBackfill ? null : noBackfillNoteOf(d.key);
  const onToggle = (next: boolean) => {
    if (config?.kind === 'stock') void actions.saveStock(config.stock.stock_code, { stock_name: config.stock.stock_name, market: config.stock.market ?? 'KOSPI', is_active: next });
    else if (config?.kind === 'macro') void actions.saveMacro(config.cfg.symbol, { series_id: config.cfg.series_id, name: config.cfg.name, unit: config.cfg.unit ?? '', is_active: next });
    else if (config?.kind === 'index') void actions.toggleIndex(config.idx, next);
  };
  const problems = d.warnings.filter((w) => WARNING_META[w]?.tone !== 'info');
  const providerText = primary ? `${PROVIDER_SHORT[primary.provider] ?? primary.provider}에서` : '';
  const users = primaryJob ? usersOf(primaryJob) : [];
  // 실패한 출처가 있으면 최근 수집·오류는 그 일정 기준 (여러 출처 데이터에서 성공한 일정만 보이지 않게)
  const failedSched = d.sources.map((src) => schedOf(src.job.job_id)).find((x) => x?.last_run?.status === 'FAILED') ?? null;
  const runsJob = failedSched?.job_id ?? primaryJob;
  const runsSched = runsJob ? schedOf(runsJob) : null;

  return (
    <Sheet
      title={d.label}
      subtitle={
        <>
          {p.groupLabel(d.group)}
          {primary?.external_code && <span className="font-mono"> · {primary.external_code}</span>}
        </>
      }
      onClose={p.onClose}
      onBack={p.onBack}
    >
      <div className="space-y-6">
        {/* 상태 */}
        <section className="space-y-2">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className={`inline-flex items-center gap-1.5 font-medium ${TONE_TEXT[st.tone]}`}>
              <span aria-hidden className={`w-2.5 h-2.5 rounded-full ${TONE_DOT[st.tone]}`} />
              {st.text}
            </span>
            <span className="text-muted">
              최신 데이터 <FreshnessMeter f={f} /> <span className="num text-muted">({formatYmd(d.latest_date)})</span>
            </span>
          </p>
          <p className="text-base text-ink">
            {!active
              ? '수집이 꺼져 있어 새 데이터를 모으지 않습니다.'
              : primarySched
                ? `${scheduleLabel(primarySched)} ${providerText} 받습니다.`
                : isExternalView(d)
                  ? '대시보드에서 TradingView 차트로 보여 주며, 따로 모으지 않습니다.'
                  : '이 데이터를 정기적으로 모으는 일정이 없습니다.'}
          </p>
          {problems.length > 0 && (
            <ul className="space-y-1">
              {problems.map((w) => (
                <li key={w} className="text-sm text-muted break-words line-clamp-3" title={w === 'LAST_RUN_FAILED' ? failedSched?.last_run?.error_message ?? undefined : undefined}>
                  <span className={WARNING_META[w].tone === 'error' ? 'text-red-600 dark:text-red-400' : 'text-amber-700 dark:text-amber-400'}>{WARNING_META[w].label}</span>
                  {' · '}
                  {w === 'LAST_RUN_FAILED' && failedSched ? `'${failedSched.job_name}': ${normalizeError(failedSched.last_run?.error_message ?? null)}` : WARNING_META[w].help}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* 동작 */}
        <section className="flex flex-wrap items-center gap-2">
          {canToggle && (
            <span className="inline-flex items-center gap-1 pr-2 rounded-pill border border-hairline">
              <Toggle checked={active} label={`${d.label} 수집`} disabled={busy} onChange={onToggle} />
              <span className="text-sm text-ink">{active ? '수집 켜짐' : '수집 꺼짐'}</span>
            </span>
          )}
          {primarySched && (
            <ConfirmButton
              label={
                <>
                  <Play className="w-4 h-4" />
                  지금 수집
                </>
              }
              question={`'${primarySched.job_name}'을 지금 한 번 돌립니다.${users.length > 1 ? ` 이 일정의 데이터 ${users.length}개를 함께 모읍니다.` : ''}`}
              confirmLabel="지금 수집"
              disabled={busy}
              className={BTN_SECONDARY}
              confirmClassName={BTN_PRIMARY}
              onConfirm={() => void actions.runJob(primarySched.job_id)}
            />
          )}
          {canBackfill && config && (
            <BackfillButton
              label={d.key}
              disabled={busy}
              title={config.kind === 'index' ? '켜진 시장 지수 전체의 과거 데이터를 받습니다' : '비워 두면 기본 기간(일봉 약 5년)을 받습니다'}
              onRequest={(range) => void actions.backfill(config, range)}
            />
          )}
          {noBackfillNote && <p className="w-full text-sm text-muted">{noBackfillNote}</p>}
        </section>

        {runsJob && (
          <RecentRuns key={runsJob} jobId={runsJob} jobName={d.sources.length > 1 ? runsSched?.job_name : undefined} onUnauthorized={p.onUnauthorized} refreshKey={p.refreshKey} />
        )}

        {/* 모으는 곳 */}
        <section>
          <h3 className={H3}>
            모으는 곳 <span className="num font-normal text-muted">{d.sources.length}</span>
          </h3>
          {isExternalView(d) ? (
            <p className="text-sm text-muted mt-1">대시보드에서 TradingView 차트(지연 시세)로 바로 보여 줍니다. 우리 서버는 이 종목 시세를 모으지 않습니다.</p>
          ) : d.sources.length === 0 ? (
            <p className="text-sm text-muted mt-1">이 데이터를 모으는 수집 일정이 없습니다.</p>
          ) : (
            <ul className="divide-y divide-hairline-soft">
              {d.sources.map((src) => (
                <JobLine
                  key={`${src.provider}:${src.job.job_id}`}
                  jobId={src.job.job_id}
                  provider={src.provider}
                  code={src.external_code}
                  schedule={schedOf(src.job.job_id)}
                  sharedNames={usersOf(src.job.job_id).map((x) => x.label)}
                  busy={busy}
                  actions={actions}
                  onOpenJob={() => p.onOpen({ kind: 'job', jobId: src.job.job_id })}
                />
              ))}
            </ul>
          )}
        </section>

        {/* 대시보드 메뉴 */}
        <section className="space-y-2">
          <h3 className={H3}>대시보드 메뉴</h3>
          {d.menu_items.length === 0 ? (
            <p className="text-sm text-muted">
              대시보드 메뉴에 연결되지 않았습니다.{' '}
              <a href="#menu" className="text-ink underline underline-offset-2">
                메뉴 편집에서 추가
              </a>
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {d.menu_items.map((m) => {
                const visible = m.is_active && m.category_is_active;
                return (
                  <a
                    key={m.item_code}
                    href={focusHref('menu', m.item_code)}
                    className={`h-10 sm:h-8 px-3 inline-flex items-center rounded-pill border text-sm ${visible ? 'border-hairline text-ink hover:border-ink' : 'border-dashed border-hairline text-muted hover:text-ink'}`}
                  >
                    {m.category_name ?? m.category_code} › {m.item_name}
                    {!visible && ' (숨김)'}
                  </a>
                );
              })}
            </div>
          )}
        </section>

        {/* 설정 */}
        <section className="space-y-2">
          <h3 className={H3}>설정</h3>
          <TargetSettings key={d.key} d={d} config={config} busy={busy} actions={actions} onDeleted={p.onClose} />
        </section>

        <details className="text-xs text-muted">
          <summary className="cursor-pointer select-none h-10 inline-flex items-center hover:text-ink">기술 정보</summary>
          <div className="space-y-0.5 pb-2">
            <p>
              데이터 key <span className="font-mono text-ink">{d.key}</span>
            </p>
            {d.sources.map((s) => (
              <p key={s.job.job_id}>
                수집 id <span className="font-mono text-ink">{s.job.job_id}</span>
                {s.job.day_of_week && (
                  <span className="font-mono">
                    {' '}
                    ({s.job.day_of_week} · {s.job.hour}시 · {s.job.minute}분)
                  </span>
                )}
              </p>
            ))}
          </div>
        </details>
      </div>
    </Sheet>
  );
};
