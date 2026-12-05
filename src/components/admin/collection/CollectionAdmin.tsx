// 관리자 '데이터 수집' (수집 현황판): 오늘의 수집 시간표 → 확인할 것 → 데이터 목록, 줄을 누르면 상세, '+ 데이터 추가'는 단계형 창
// 수집 일정(배치)은 데이터의 '모으는 곳'으로만 보이고, 실행 기록은 '수집 기록' 탭
import { twMerge } from 'tailwind-merge';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, RefreshCw, RotateCcw, Search, X } from 'lucide-react';
import {
  adminBackfillMacro,
  adminBackfillStock,
  adminDeleteIndex,
  adminDeleteMacroConfig,
  adminDeleteStock,
  adminGetDataCatalog,
  adminListIndices,
  adminListMacroConfigs,
  adminListSchedules,
  adminListStocks,
  adminListTargetSources,
  adminReloadSchedules,
  adminRunInit,
  adminRunJob,
  adminUpdateIndex,
  adminUpdateMacroConfig,
  adminUpdateSchedule,
  adminUpdateStock,
} from '../../../api/client';
import type { AdminMarketIndexConfig, CatalogDataset, InitDateRange } from '../../../types';
import { LoadingSpinner } from '../../common/LoadingSpinner';
import { EmptyState } from '../../common/EmptyState';
import { FeedbackLine, useAdminAction, useAdminList } from '../adminUi';
import { BTN_PRIMARY, BTN_SECONDARY, INPUT } from '../adminStyles';
import { PROVIDER_SHORT, focusHref } from '../catalogUi';
import { resolveAdminHash, type CollectionTab } from '../adminHash';
import { backfillTaskOf, buildCollectionGroups, collectionSummary, filterCollectionGroups, type AddTarget, type FilterMode } from './collectionModel';
import { buildDataList, groupProblems, timelineLanes, type ListEntry, type Problem } from './dashboardModel';
import { ScheduleTimeline } from './ScheduleTimeline';
import { ProblemList } from './ProblemList';
import { DataList } from './DataList';
import { DetailPanel, type DetailActions, type DetailTarget, type MacroInput, type RowConfig, type StockInput } from './DetailPanel';
import type { ScheduleInput } from './ScheduleEditor';
import { AddWizard, type AddFocus } from './AddWizard';
import { RunHistory } from './RunHistory';

interface CollectionAdminProps {
  onUnauthorized: () => void;
  // #collect/<key> (데이터 key, group:<분류>, job:<수집 일정>)로 들어오면 그 상세·분류로
  focusKey: string | null;
  // 탭은 주소(#collect/runs)와 함께 AdminApp 이 가짐
  tab: CollectionTab;
  onTabChange: (tab: CollectionTab) => void;
}

const TABS: { key: CollectionTab; label: string }[] = [
  { key: 'status', label: '수집 현황' },
  { key: 'runs', label: '수집 기록' },
];
const GUIDE_KEY = 'rs_admin_collect_guide_hidden';

const setHash = (hash: string) => {
  try {
    window.history.replaceState(null, '', hash);
  } catch (err) {
    console.error('주소 갱신 실패:', err);
  }
};
const readGuideHidden = () => {
  try {
    return window.localStorage.getItem(GUIDE_KEY) === '1';
  } catch (err) {
    console.error('안내 상태를 읽지 못했습니다:', err);
    return false;
  }
};
// 서버 메시지에는 '배치'·작업 id가 들어 있어 화면 말로 바꿈
const acceptedMessage = () => "과거 데이터 받기를 요청했습니다. 진행 상황은 '수집 기록' 탭에 보입니다.";

// 주소의 focus → 상세·분류
const targetOfFocus = (focus: string | null): { detail: DetailTarget | null; lane: string | null } => {
  if (!focus || focus === 'runs') return { detail: null, lane: null };
  if (focus.startsWith('group:')) return { detail: null, lane: focus.slice(6) };
  if (focus.startsWith('job:')) return { detail: { kind: 'job', jobId: focus.slice(4) }, lane: null };
  return { detail: { kind: 'data', key: focus }, lane: null };
};
const hrefOf = (t: DetailTarget) => focusHref('collect', t.kind === 'data' ? t.key : `job:${t.jobId}`);

export const CollectionAdmin: React.FC<CollectionAdminProps> = ({ onUnauthorized, focusKey, tab, onTabChange }) => {
  const catalog = useAdminList(adminGetDataCatalog, onUnauthorized, '데이터 목록을 불러오지 못했습니다.');
  const schedules = useAdminList(adminListSchedules, onUnauthorized, '수집 일정을 불러오지 못했습니다.');
  const stocks = useAdminList(adminListStocks, onUnauthorized, '관심 종목을 불러오지 못했습니다.');
  const macros = useAdminList(adminListMacroConfigs, onUnauthorized, '지표 설정을 불러오지 못했습니다.');
  const indices = useAdminList(adminListIndices, onUnauthorized, '시장 지수 설정을 불러오지 못했습니다.');
  const forms = useAdminList(adminListTargetSources, onUnauthorized, '출처 목록을 불러오지 못했습니다.');
  const { feedback, setFeedback, busyKey, run } = useAdminAction(onUnauthorized);
  const busy = busyKey !== null;

  const [initial] = useState(() => targetOfFocus(focusKey));
  const [query, setQuery] = useState('');
  const [provider, setProvider] = useState('');
  const [mode, setMode] = useState<FilterMode>('all');
  const [lane, setLane] = useState<string | null>(initial.lane);
  const [problemFocus, setProblemFocus] = useState<Problem | null>(null);
  const [detail, setDetail] = useState<DetailTarget | null>(initial.detail);
  const [detailStack, setDetailStack] = useState<DetailTarget[]>([]);
  const [add, setAdd] = useState<AddFocus | null>(null);
  const [requestsKey, setRequestsKey] = useState(0);
  const [jobFilter, setJobFilter] = useState('');
  const [guideHidden, setGuideHidden] = useState(readGuideHidden);
  const [now, setNow] = useState(() => new Date());

  // 시간표의 '지금' 세로선을 1분마다
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(t);
  }, []);

  // 화면이 열린 채로 주소가 바뀌면(예전 링크·메뉴 편집에서 이동) 그 상세·분류로
  useEffect(() => {
    const onHash = () => {
      const loc = resolveAdminHash(window.location.hash);
      if (loc.section !== 'collect') return;
      const next = targetOfFocus(loc.focus);
      if (next.detail) {
        setAdd(null);
        setDetail(next.detail);
        setDetailStack([]);
      }
      if (next.lane) {
        setLane(next.lane);
        setQuery('');
        setProvider('');
        setMode('all');
        setProblemFocus(null);
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const ready = !!catalog.data && !!schedules.data;
  const datasets = useMemo(() => catalog.data?.datasets ?? [], [catalog.data]);
  const scheduleList = useMemo(() => schedules.data ?? [], [schedules.data]);
  const groups = useMemo(
    () => (catalog.data && schedules.data ? buildCollectionGroups(catalog.data, schedules.data, forms.data ?? []) : []),
    [catalog.data, schedules.data, forms.data]
  );
  const filtered = useMemo(() => {
    const f = filterCollectionGroups(groups, { query, provider, mode });
    return lane ? f.filter((g) => g.code === lane) : f;
  }, [groups, query, provider, mode, lane]);
  const list = useMemo(() => buildDataList(filtered, groups, problemFocus), [filtered, groups, problemFocus]);
  const problems = useMemo(() => groupProblems(datasets, scheduleList), [datasets, scheduleList]);
  const lanes = useMemo(() => timelineLanes(groups, now), [groups, now]);
  const summary = catalog.data && schedules.data ? collectionSummary(catalog.data, schedules.data) : null;
  const scheduleMap = useMemo(() => new Map(scheduleList.map((s) => [s.job_id, s])), [scheduleList]);
  const blocks = useMemo(() => groups.flatMap((g) => g.blocks), [groups]);

  // 상세 패널이 쓰는 조회
  const primaryJobOf = useCallback((key: string) => blocks.find((b) => b.rows.some((d) => d.key === key))?.jobId ?? null, [blocks]);
  const addTargetOf = useCallback((jobId: string): AddTarget | null => blocks.find((b) => b.jobId === jobId)?.addTarget ?? null, [blocks]);
  const groupLabel = useCallback((code: string) => catalog.data?.groups.find((g) => g.code === code)?.label ?? code, [catalog.data]);
  const labelOf = useCallback((key: string) => datasets.find((d) => d.key === key)?.label ?? key, [datasets]);
  const jobName = useCallback((id: string) => scheduleMap.get(id)?.job_name ?? id, [scheduleMap]);

  const configOf = (d: CatalogDataset): RowConfig => {
    const t = d.target;
    if (!t) {
      const task = backfillTaskOf(d.key);
      return task ? { kind: 'task', task } : null;
    }
    if (t.kind === 'stock') {
      const stock = stocks.data?.find((s) => s.stock_code === t.key);
      return stock ? { kind: 'stock', stock } : null;
    }
    if (t.kind === 'macro') {
      const cfg = macros.data?.find((c) => c.symbol === t.key);
      return cfg ? { kind: 'macro', cfg } : null;
    }
    if (t.kind === 'index') {
      const idx = indices.data?.find((c) => c.index_code === t.key);
      return idx ? { kind: 'index', idx } : null;
    }
    return null;
  };

  const bumpRequests = () => setRequestsKey((k) => k + 1);
  const reloadCatalog = catalog.reload;
  const reloadAll = () => {
    catalog.reload();
    schedules.reload();
    stocks.reload();
    macros.reload();
    indices.reload();
    forms.reload();
  };

  // ---------------- 화면 이동 ----------------
  const selectTab = (next: CollectionTab) => {
    onTabChange(next);
    setHash(next === 'runs' ? '#collect/runs' : '#collect');
  };
  const openDetail = (t: DetailTarget, keepBack = false) => {
    setDetailStack((prev) => (keepBack && detail ? [...prev, detail] : []));
    setDetail(t);
    setHash(hrefOf(t));
  };
  const closeDetail = () => {
    setDetail(null);
    setDetailStack([]);
    setHash('#collect');
  };
  const backDetail = () => {
    const prev = detailStack[detailStack.length - 1];
    if (!prev) return;
    setDetailStack((s) => s.slice(0, -1));
    setDetail(prev);
    setHash(hrefOf(prev));
  };
  const scrollToList = () => window.setTimeout(() => document.getElementById('collect-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  const openAdd = (focus: AddFocus) => {
    setDetail(null);
    setDetailStack([]);
    setAdd(focus);
  };

  // ---------------- 동작 ----------------
  const actions: DetailActions = {
    saveStock: async (code: string, input: StockInput) => {
      const res = await run(`save:${code}`, () => adminUpdateStock(code, input), '저장했습니다.', '저장하지 못했습니다.');
      if (res.ok) {
        stocks.setData((prev) => (prev ?? []).map((s) => (s.stock_code === code ? res.result : s)));
        reloadCatalog();
      }
      return res.ok;
    },
    saveMacro: async (symbol: string, input: MacroInput) => {
      const res = await run(`save:${symbol}`, () => adminUpdateMacroConfig(symbol, input), '저장했습니다. 다음 수집부터 반영됩니다.', '저장하지 못했습니다.');
      if (res.ok) {
        macros.setData((prev) => (prev ?? []).map((c) => (c.symbol === symbol ? res.result : c)));
        reloadCatalog();
      }
      return res.ok;
    },
    toggleIndex: async (idx: AdminMarketIndexConfig, next: boolean) => {
      const res = await run(`idx:${idx.index_code}`, () => adminUpdateIndex(idx.index_code, next), next ? '수집을 켰습니다.' : '수집을 껐습니다.', '저장하지 못했습니다.');
      if (res.ok) {
        indices.setData((prev) => (prev ?? []).map((c) => (c.index_code === idx.index_code ? res.result : c)));
        reloadCatalog();
      }
    },
    backfill: async (config, range?: InitDateRange) => {
      const call =
        config.kind === 'stock'
          ? () => adminBackfillStock(config.stock.stock_code, range)
          : config.kind === 'macro'
            ? () => adminBackfillMacro(config.cfg.symbol, range)
            : config.kind === 'task'
              ? () => adminRunInit(config.task, undefined, range)
              : () => adminRunInit('market_indices', undefined, range);
      const res = await run(`bf:${config.kind}`, call, acceptedMessage, '과거 데이터 받기를 요청하지 못했습니다.');
      if (res.ok) bumpRequests();
    },
    remove: async (config) => {
      if (config.kind === 'stock') {
        const code = config.stock.stock_code;
        const res = await run(`del:${code}`, () => adminDeleteStock(code), '삭제했습니다.', '삭제하지 못했습니다.');
        if (res.ok) {
          stocks.setData((prev) => (prev ?? []).filter((x) => x.stock_code !== code));
          reloadCatalog();
        }
        return res.ok;
      }
      if (config.kind === 'macro') {
        const symbol = config.cfg.symbol;
        const res = await run(`del:${symbol}`, () => adminDeleteMacroConfig(symbol), '삭제했습니다.', '삭제하지 못했습니다.');
        if (res.ok) {
          macros.setData((prev) => (prev ?? []).filter((x) => x.symbol !== symbol));
          reloadCatalog();
        }
        return res.ok;
      }
      if (config.kind === 'task') return false;
      const code = config.idx.index_code;
      const res = await run(`del:${code}`, () => adminDeleteIndex(code), '삭제했습니다.', '삭제하지 못했습니다.');
      if (res.ok) {
        indices.setData((prev) => (prev ?? []).filter((x) => x.index_code !== code));
        reloadCatalog();
      }
      return res.ok;
    },
    saveSchedule: async (jobId: string, input: ScheduleInput) => {
      const res = await run(
        `sched:${jobId}`,
        () => adminUpdateSchedule(jobId, input),
        (r) => (r.reload_request_id ? '일정을 저장했습니다. 몇 초 안에 수집 프로그램에 반영됩니다.' : '일정을 저장했습니다.'),
        '일정을 저장하지 못했습니다.'
      );
      if (res.ok) {
        schedules.setData((prev) => (prev ?? []).map((s) => (s.job_id === jobId ? res.result.schedule : s)));
        bumpRequests();
        reloadCatalog();
      }
      return res.ok;
    },
    runJob: async (jobId: string) => {
      const name = scheduleMap.get(jobId)?.job_name ?? '수집';
      const res = await run(`run:${jobId}`, () => adminRunJob(jobId), `'${name}'을 지금 수집하도록 요청했습니다. 결과는 잠시 뒤 '최근 수집'에 보입니다.`, '지금 수집을 요청하지 못했습니다.');
      if (res.ok) {
        bumpRequests();
        // 수집 프로그램이 처리할 시간을 두고 일정·최근 수집 다시 읽기
        window.setTimeout(() => {
          schedules.reload();
          reloadCatalog();
          bumpRequests();
        }, 6000);
      }
    },
  };

  // 확인할 것의 바로 고치기
  const fixProblem = async (p: Problem) => {
    if (p.action === 'run') {
      for (const id of p.jobIds) await actions.runJob(id);
    } else if (p.action === 'enable') {
      for (const id of p.jobIds) {
        const s = scheduleMap.get(id);
        if (s) await actions.saveSchedule(id, { day_of_week: s.day_of_week, hour: s.hour, minute: s.minute, is_enabled: true });
      }
    } else if (p.action === 'backfill') {
      for (const key of p.datasetKeys) {
        const d = datasets.find((x) => x.key === key);
        const config = d ? configOf(d) : null;
        if (config) await actions.backfill(config);
      }
    }
  };

  const reloadWorker = async () => {
    const res = await run('reload', adminReloadSchedules, (r) => r.message, '일정 다시 읽기를 요청하지 못했습니다.');
    if (res.ok) bumpRequests();
  };

  const hideGuide = () => {
    setGuideHidden(true);
    try {
      window.localStorage.setItem(GUIDE_KEY, '1');
    } catch (err) {
      console.error('안내 상태를 저장하지 못했습니다:', err);
    }
  };

  const clearFilters = () => {
    setQuery('');
    setProvider('');
    setMode('all');
    setLane(null);
    setProblemFocus(null);
  };
  const filtering = !!(query || provider || mode !== 'all' || lane || problemFocus);
  const loadError = catalog.error ?? schedules.error;
  const providers = catalog.data?.providers ?? [];
  const modeChip = (active: boolean) =>
    `h-10 sm:h-9 px-3.5 inline-flex items-center gap-1.5 rounded-pill border text-sm cursor-pointer whitespace-nowrap ${
      active ? 'border-ink bg-ink text-canvas' : 'border-hairline text-ink hover:border-ink'
    }`;

  return (
    <div className="space-y-5 min-w-0">
      {/* 머리 */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-semibold tracking-tight">데이터 수집</h1>
          <p className="text-sm text-muted mt-1">어떤 데이터를 언제 모으는지 보고, 문제를 고치고, 새 데이터를 추가합니다.</p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button type="button" onClick={() => openAdd({ kind: 'any' })} className={BTN_PRIMARY}>
            <Plus className="w-4 h-4" />
            데이터 추가
          </button>
          <button type="button" onClick={reloadAll} aria-label="새로고침" title="새로고침" className="w-10 h-10 inline-flex items-center justify-center rounded-pill text-muted hover:text-ink hover:bg-surface-soft cursor-pointer">
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 탭 */}
      <div role="tablist" aria-label="데이터 수집 보기" className="flex gap-6 border-b border-hairline">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => selectTab(t.key)}
            className={`h-11 -mb-px border-b-2 text-sm cursor-pointer ${tab === t.key ? 'border-ink text-ink font-semibold' : 'border-transparent text-muted hover:text-ink'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'runs' ? (
        <RunHistory
          onUnauthorized={onUnauthorized}
          refreshKey={requestsKey}
          onAccepted={bumpRequests}
          jobs={scheduleList}
          jobFilter={jobFilter}
          onJobFilterChange={setJobFilter}
          advanced={
            <div className="space-y-2">
              <p className="text-[11px] text-muted">일정은 저장할 때 자동으로 반영됩니다. DB에서 직접 일정을 바꿨을 때만 쓰세요.</p>
              <button type="button" disabled={busy} onClick={() => void reloadWorker()} className={BTN_SECONDARY}>
                <RotateCcw className="w-4 h-4" />
                수집 프로그램이 일정을 다시 읽게 하기
              </button>
            </div>
          }
        />
      ) : !ready && !loadError ? (
        <LoadingSpinner message="수집 현황을 불러오는 중입니다..." />
      ) : loadError ? (
        <EmptyState title={loadError} className="py-10" />
      ) : (
        <>
          {!guideHidden && (
            <div className="flex items-start gap-3 px-4 py-3 rounded-panel bg-surface-soft text-sm">
              <ul className="flex-1 min-w-0 space-y-1 text-ink">
                <li>목록의 줄을 누르면 그 데이터의 상태, 수집 일정, 설정이 열립니다.</li>
                <li>빨간 점은 수집이 실패한 것, 노란 점은 확인이 필요한 것입니다. 위의 '확인할 것'에서 한 번에 고칠 수 있습니다.</li>
                <li>새 지표나 종목은 맨 위 '데이터 추가' 버튼으로 모읍니다.</li>
              </ul>
              <button type="button" onClick={hideGuide} aria-label="안내 닫기" className="w-10 h-10 -my-2 -mr-2 inline-flex items-center justify-center rounded-pill text-muted hover:text-ink cursor-pointer shrink-0">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <ScheduleTimeline
            lanes={lanes}
            now={now}
            activeLane={lane}
            onLane={(code) => {
              setLane(code);
              setProblemFocus(null);
              if (code) scrollToList();
            }}
          />

          <ProblemList
            problems={problems}
            labelOf={labelOf}
            jobName={jobName}
            busy={busy}
            activeId={problemFocus?.id ?? null}
            onAction={(p) => void fixProblem(p)}
            onShow={(p) => {
              setProblemFocus(p);
              if (p) {
                setLane(null);
                setMode('all');
                scrollToList();
              }
            }}
          />

          {/* 목록 */}
          <section id="collect-list" aria-label="데이터 목록" className="space-y-4 scroll-mt-20">
            <div className="flex flex-wrap items-center gap-2">
              <label className="relative flex-1 min-w-[12rem] max-w-sm">
                <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="이름·코드 검색" aria-label="데이터 검색" className={twMerge(INPUT, 'pl-9')} />
              </label>
              {summary && (
                <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="보기">
                  <button type="button" role="radio" aria-checked={mode === 'all'} onClick={() => setMode('all')} className={modeChip(mode === 'all')}>
                    전체 <span className="num">{summary.targets}</span>
                  </button>
                  <button type="button" role="radio" aria-checked={mode === 'problems'} onClick={() => setMode('problems')} className={modeChip(mode === 'problems')}>
                    확인 필요 <span className="num">{summary.problems}</span>
                  </button>
                  <button type="button" role="radio" aria-checked={mode === 'off'} onClick={() => setMode('off')} className={modeChip(mode === 'off')}>
                    꺼짐 <span className="num">{summary.off}</span>
                  </button>
                </div>
              )}
              <select aria-label="출처" value={provider} onChange={(e) => setProvider(e.target.value)} className={twMerge(INPUT, 'w-auto pr-8 cursor-pointer')}>
                <option value="">모든 출처</option>
                {providers.map((p) => (
                  <option key={p.code} value={p.code}>
                    {PROVIDER_SHORT[p.code] ?? p.name}
                  </option>
                ))}
              </select>
            </div>
            {(lane || problemFocus) && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-muted">보는 중:</span>
                {lane && (
                  <button type="button" onClick={() => setLane(null)} className="h-10 sm:h-8 px-3 inline-flex items-center gap-1 rounded-pill bg-surface-soft text-ink cursor-pointer" aria-label={`분류 ${groupLabel(lane)} 해제`}>
                    {lanes.find((l) => l.code === lane)?.label ?? groupLabel(lane)}
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                {problemFocus && (
                  <button type="button" onClick={() => setProblemFocus(null)} className="h-10 sm:h-8 px-3 inline-flex items-center gap-1 rounded-pill bg-surface-soft text-ink cursor-pointer max-w-full" aria-label="확인할 것 보기 해제">
                    <span className="truncate">{problemFocus.title}</span>
                    <X className="w-3.5 h-3.5 shrink-0" />
                  </button>
                )}
              </div>
            )}
            {list.length === 0 ? (
              <EmptyState className="py-10" description={filtering ? '검색어나 필터를 바꿔 보세요' : '데이터 추가로 첫 데이터를 모아 보세요'} />
            ) : (
              <DataList
                categories={list}
                schedules={scheduleMap}
                today={now}
                onOpen={(e: ListEntry) => openDetail(e.kind === 'data' ? { kind: 'data', key: e.d.key } : { kind: 'job', jobId: e.jobId })}
              />
            )}
            {filtering && list.length > 0 && (
              <button type="button" onClick={clearFilters} className={BTN_SECONDARY}>
                <X className="w-4 h-4" />
                필터 모두 해제
              </button>
            )}
          </section>
        </>
      )}

      {detail && ready && (
        <DetailPanel
          target={detail}
          datasets={datasets}
          schedules={scheduleList}
          groupLabel={groupLabel}
          primaryJobOf={primaryJobOf}
          addTargetOf={addTargetOf}
          configOf={configOf}
          busy={busy}
          today={now}
          refreshKey={requestsKey}
          actions={actions}
          onUnauthorized={onUnauthorized}
          onOpen={(t) => openDetail(t, true)}
          onBack={detailStack.length ? backDetail : undefined}
          onClose={closeDetail}
          onAdd={(t) => openAdd(t.kind === 'stock' ? { kind: 'stock' } : { kind: 'source', provider: t.provider })}
        />
      )}

      {add && (
        <AddWizard
          onUnauthorized={onUnauthorized}
          initial={add}
          schedules={scheduleList}
          onAdded={() => {
            catalog.reload();
            stocks.reload();
            macros.reload();
            indices.reload();
          }}
          onOpenData={(key) => {
            setAdd(null);
            openDetail({ kind: 'data', key });
          }}
          onClose={() => setAdd(null)}
        />
      )}

      {/* 동작 결과: 겹창 위에도 보이게 화면 아래 */}
      {feedback && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-2rem)] max-w-xl px-4 py-3 rounded-md border border-hairline bg-surface shadow-lg flex items-start gap-2">
          <div className="flex-1 min-w-0">
            <FeedbackLine feedback={feedback} />
          </div>
          <button type="button" onClick={() => setFeedback(null)} aria-label="알림 닫기" className="w-8 h-8 -my-1 inline-flex items-center justify-center rounded-pill text-muted hover:text-ink cursor-pointer shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
