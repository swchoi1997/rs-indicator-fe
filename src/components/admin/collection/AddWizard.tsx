// 데이터 추가 (단계형): 무엇을 → 고르기(모든 출처를 한 번에 검색) → 미리보기·이름 → 추가 (과거 데이터·메뉴는 체크박스)
import { twMerge } from 'tailwind-merge';
import React, { useMemo, useState } from 'react';
import { CheckCircle2, ChevronRight, CircleAlert, KeyRound, LineChart, Plus, RotateCw, Search, Star } from 'lucide-react';
import {
  adminBackfillMacro,
  adminBackfillStock,
  adminCreateIndex,
  adminCreateMacroConfig,
  adminCreateMenuItem,
  adminCreateStock,
  adminListSourceCatalog,
  adminListTargetSources,
  adminPreviewStock,
  adminRunInit,
} from '../../../api/client';
import type { AdminBatchSchedule, SourceCatalogItem, StockPreviewResult, StockSearchItem } from '../../../types';
import { Sparkline } from '../../Sparkline';
import { FeedbackLine, useAdminAction, useAdminList } from '../adminUi';
import { BTN_PRIMARY, BTN_SECONDARY, CHIP, INPUT, LABEL } from '../adminStyles';
import { MENU_PLACEMENT_LABEL, effectivePlacement, menuAddedMessage, menuPlacements, type MenuPlacement } from './collectionModel';
import { PROVIDER_SHORT, formatYmd } from '../catalogUi';
import { SourceCatalogAdmin } from '../SourceCatalogAdmin';
import { SYMBOL_PATTERN, formFromCatalogItem } from '../sourceCatalog';
import { previewKeyOf, usePreviewRequest, useWorkerRequest } from '../usePreviewRequest';
import { searchCatalog } from './dashboardModel';
import { scheduleLabel } from './DataList';
import { Sheet } from './Sheet';
import { DOMESTIC_MARKETS, US_MARKETS, collectSources, decideStockAdd, firstPickable, isDomesticCode, isStockCodeFormat, isUsMarket, normalizeStockCode, shouldSearchStocks, sourceLine } from './stockAdd';
import { StockSearchList, useStockSearch } from './StockSearchList';

export type AddFocus = { kind: 'any' } | { kind: 'stock' } | { kind: 'source'; provider: string };
type Step = 'kind' | 'pick' | 'direct' | 'finish' | 'stock' | 'done';

const SELECT = twMerge(INPUT, 'pr-8 cursor-pointer');
const MAX_SHOWN = 80;
// 종목 확인: 미국 종목 목록을 처음 받으면 10초 넘게 걸릴 수 있어 '오래 걸림' 표시를 늦춤
const STOCK_SLOW_MS = 25_000;
const WARN = 'text-amber-700 dark:text-amber-400';
const CADENCE_KO: Record<string, string> = { D: '일간', W: '주간', M: '월간', Q: '분기', Y: '연간', '?': '주기 모름' };

const Check: React.FC<{ checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }> = ({ checked, onChange, children }) => (
  <label className="flex items-start gap-3 py-2 cursor-pointer">
    <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 w-5 h-5 accent-current cursor-pointer shrink-0" />
    <span className="text-sm text-ink">{children}</span>
  </label>
);

export const AddWizard: React.FC<{
  onUnauthorized: () => void;
  initial: AddFocus;
  schedules: AdminBatchSchedule[];
  onAdded: () => void;
  onOpenData: (key: string) => void;
  onClose: () => void;
}> = ({ onUnauthorized, initial, schedules, onAdded, onOpenData, onClose }) => {
  const forms = useAdminList(adminListTargetSources, onUnauthorized, '출처 목록을 불러오지 못했습니다.');
  const items = useAdminList(adminListSourceCatalog, onUnauthorized, '수집 가능 목록을 불러오지 못했습니다.');
  const { feedback, setFeedback, busyKey, run } = useAdminAction(onUnauthorized);
  const { preview, runPreview, reset: resetPreview } = usePreviewRequest(onUnauthorized);
  const { state: stockCheck, run: runStockCheck, reset: resetStockCheck } = useWorkerRequest<StockPreviewResult>(onUnauthorized, STOCK_SLOW_MS);

  const [step, setStep] = useState<Step>(initial.kind === 'stock' ? 'stock' : initial.kind === 'source' ? 'pick' : 'kind');
  const [provider, setProvider] = useState(initial.kind === 'source' ? initial.provider : '');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<SourceCatalogItem | null>(null);
  const [form, setForm] = useState({ symbol: '', name: '', unit: '' });
  const [withBackfill, setWithBackfill] = useState(true);
  // 대시보드 메뉴 자리 (null = 출처 기본값)·바로 공개 (TODO 031)
  const [placementChoice, setPlacementChoice] = useState<MenuPlacement | null>(null);
  const [publish, setPublish] = useState(true);
  // name·market 이 null 이면 종목 확인 결과(자동 채움)를 씀
  const [stock, setStock] = useState<{ code: string; name: string | null; market: string | null }>({ code: '', name: null, market: null });
  // 마지막으로 확인을 보낸 코드 (입력이 이 코드 그대로면 후보 목록을 다시 띄우지 않음)
  const [stockChecking, setStockChecking] = useState<string | null>(null);
  const [done, setDone] = useState<{ messages: string[]; key: string } | null>(null);
  const busy = busyKey !== null;

  const formList = useMemo(() => forms.data ?? [], [forms.data]);
  const addable = useMemo(() => (items.data ?? []).filter((it) => formList.some((f) => f.provider === it.provider)), [items.data, formList]);
  const results = useMemo(() => searchCatalog(provider ? addable.filter((it) => it.provider === provider) : addable, query), [addable, provider, query]);
  const source = picked ? formList.find((f) => f.provider === picked.provider) ?? null : null;
  const isIndex = source?.storage === 'index';
  const placements = source ? menuPlacements(source) : [];
  const placement: MenuPlacement = source ? effectivePlacement(source, placementChoice) : 'NONE';
  const job = source ? schedules.find((s) => s.job_id === source.collect_job) ?? null : null;
  const previewOk = !!picked && preview.state === 'done' && preview.key === previewKeyOf(picked.provider, picked.code) && preview.result.count > 0;
  const symbolOk = isIndex || SYMBOL_PATTERN.test(form.symbol.trim());
  const canAdd = previewOk && symbolOk && form.name.trim().length > 0 && !busy;

  const pick = (it: SourceCatalogItem) => {
    setPicked(it);
    setForm(formFromCatalogItem(it));
    setPlacementChoice(null);
    setFeedback(null);
    setStep('finish');
    void runPreview(it.provider, it.code);
  };

  const restart = () => {
    setStep('kind');
    setPicked(null);
    setQuery('');
    setDone(null);
    setFeedback(null);
    resetPreview();
    setStock({ code: '', name: null, market: null });
    setStockChecking(null);
    resetStockCheck();
  };

  const back =
    step === 'pick' && initial.kind !== 'source'
      ? () => setStep('kind')
      : step === 'finish'
        ? () => {
            resetPreview();
            setStep('pick');
          }
        : step === 'direct'
          ? () => setStep('pick')
          : step === 'stock' && initial.kind !== 'stock'
            ? () => setStep('kind')
            : undefined;

  // ---- 지표·지수 추가 ----
  const addIndicator = async () => {
    if (!picked || !source || !canAdd) return;
    const name = form.name.trim();
    const messages: string[] = [];
    let key: string;
    if (isIndex) {
      const res = await run('add', () => adminCreateIndex(picked.code), null, '지수를 추가하지 못했습니다.');
      if (!res.ok) return;
      const indexCode = res.result.index_code;
      key = `index:${indexCode}`;
      messages.push(`${name}(${picked.code})을 추가했습니다.`);
      if (withBackfill) {
        const bf = await run('bf', () => adminRunInit('market_indices'), null, '과거 데이터 받기를 요청하지 못했습니다.');
        if (bf.ok) messages.push('과거 데이터 받기를 요청했습니다. 진행 상황은 수집 기록 탭에 보입니다.');
      }
      if (placement !== 'NONE') {
        const mi = await run('menu', () => adminCreateMenuItem({ category_code: placement, index_code: indexCode, item_name: name, is_active: publish }), null, '메뉴에 추가하지 못했습니다.');
        if (mi.ok) messages.push(menuAddedMessage(placement, publish));
      }
    } else {
      const symbol = form.symbol.trim();
      const res = await run(
        'add',
        () => adminCreateMacroConfig({ provider: source.provider, symbol, series_id: picked.code, name, unit: form.unit.trim() }),
        null,
        '추가하지 못했습니다.'
      );
      if (!res.ok) return;
      key = `macro:${symbol}`;
      messages.push(`${name}(${PROVIDER_SHORT[source.provider] ?? source.name} ${picked.code})을 추가했습니다.`);
      if (withBackfill) {
        const bf = await run('bf', () => adminBackfillMacro(symbol), null, '과거 데이터 받기를 요청하지 못했습니다.');
        if (bf.ok) messages.push('과거 데이터 받기를 요청했습니다. 진행 상황은 수집 기록 탭에 보입니다.');
      }
      if (placement !== 'NONE') {
        const mi = await run('menu', () => adminCreateMenuItem({ category_code: placement, macro_symbol: symbol, item_name: name, is_active: publish }), null, '메뉴에 추가하지 못했습니다.');
        if (mi.ok) messages.push(menuAddedMessage(placement, publish));
      }
    }
    if (job?.next_update_at) messages.push(`다음 정기 수집: ${job.next_update_at.slice(5, 16)}`);
    setDone({ messages, key });
    setStep('done');
    items.reload();
    onAdded();
  };

  // ---- 관심 종목 추가 ----
  const stockCode = normalizeStockCode(stock.code);
  const stockDomestic = isDomesticCode(stockCode);
  const checked = stockCheck.state === 'done' && stockCheck.key === stockCode ? stockCheck.result : null;
  const stockName = stock.name ?? checked?.name ?? '';
  const stockMarket = stock.market ?? checked?.market ?? (stockDomestic ? 'KOSPI' : 'NASDAQ');
  const stockDecision = decideStockAdd({ code: stockCode, result: checked, name: stockName, market: stockMarket });
  const stockCollect = collectSources(stockMarket);
  const canCheck = isStockCodeFormat(stockCode) && stockCheck.state !== 'waiting';

  // 이름·코드 일부로 찾은 후보 (016). 고르면 그 코드로 바로 확인
  const stockSearch = useStockSearch(stock.code, step === 'stock' && shouldSearchStocks(stock.code, stockChecking), onUnauthorized);

  const checkStock = (code: string = stockCode) => {
    if (!isStockCodeFormat(code) || stockCheck.state === 'waiting') return;
    setStock({ code, name: null, market: null });
    setStockChecking(code);
    setFeedback(null);
    void runStockCheck(code, () => adminPreviewStock(code));
  };
  const pickStock = (item: StockSearchItem) => checkStock(item.stock_code);

  const addStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!stockDecision.canAdd) {
      // 엔터: 아직 확인하지 않았으면 확인부터. 이름을 입력했으면 첫 후보(이미 추가한 종목 제외)로 확인
      if (!checked) {
        const items = stockSearch?.items ?? [];
        const pick = items.some((i) => i.stock_code === stockCode) ? null : firstPickable(items);
        checkStock(pick ? pick.stock_code : stockCode);
      }
      return;
    }
    const res = await run('add', () => adminCreateStock({ stock_code: stockCode, stock_name: stockName.trim(), market: stockMarket }), null, '종목을 추가하지 못했습니다.');
    if (!res.ok) return;
    const added = collectSources(res.result.market ?? stockMarket);
    const messages = [`${res.result.stock_name}(${res.result.stock_code})을 관심 종목에 추가했습니다. 대시보드의 관심 종목 목록에 바로 보입니다.`];
    if (added.length === 0) messages.push('대시보드에서 TradingView 차트(지연 시세)로 보여 줍니다. 우리 서버는 시세를 모으지 않습니다.');
    else messages.push(`${added.length === 1 ? '한 곳' : `${added.length}곳`}에서 모읍니다: ${added.map((c) => `${c.label}(${c.what})`).join(', ')}`);
    for (const c of added) {
      const next = schedules.find((j) => j.job_id === c.jobId)?.next_update_at;
      if (next) messages.push(`${c.label} 다음 정기 수집: ${next.slice(5, 16)}`);
    }
    if (withBackfill && added.length > 0) {
      const bf = await run('bf', () => adminBackfillStock(res.result.stock_code), null, '과거 데이터 받기를 요청하지 못했습니다.');
      if (bf.ok) messages.push(`과거 데이터 받기를 요청했습니다${added.length > 1 ? ' (위 모든 곳)' : ''}. 진행 상황은 수집 기록 탭에 보입니다.`);
    }
    setDone({ messages, key: `stock:${res.result.stock_code}` });
    setStep('done');
    onAdded();
  };

  const title = step === 'stock' ? '관심 종목 추가' : step === 'direct' ? '코드로 직접 등록' : step === 'done' ? '추가했습니다' : '데이터 추가';
  const stepNote = step === 'pick' ? '1/2 · 모을 데이터 고르기' : step === 'finish' ? '2/2 · 확인하고 추가' : undefined;

  return (
    <Sheet title={title} subtitle={stepNote} onClose={onClose} onBack={back}>
      {/* 무엇을 */}
      {step === 'kind' && (
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              ['pick', <LineChart key="i" className="w-6 h-6" />, '지표·지수', '금리, 물가, 환율, 원자재, 해외 지수처럼 날짜별 값 하나인 데이터. Yahoo·FRED·토스 목록에서 고릅니다.'],
              ['stock', <Star key="s" className="w-6 h-6" />, '관심 종목', '국내·미국 주식. 시세를 모으고, 국내 종목은 투자자·공매도·신용 데이터도 모읍니다.'],
            ] as const
          ).map(([next, icon, label, desc]) => (
            <button key={next} type="button" onClick={() => setStep(next)} className="text-left p-4 rounded-panel border border-hairline hover:border-ink hover:bg-surface-soft cursor-pointer space-y-2">
              <span className="text-ink">{icon}</span>
              <span className="block text-base font-semibold text-ink">{label}</span>
              <span className="block text-sm text-muted">{desc}</span>
            </button>
          ))}
        </div>
      )}

      {/* 고르기 */}
      {step === 'pick' && (
        <div className="space-y-3">
          <label className="relative block">
            <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="예: 실업률, CPI, 금, 원달러, VIX"
              aria-label="모을 데이터 검색"
              spellCheck={false}
              autoCapitalize="none"
              className={twMerge(INPUT, 'pl-9')}
            />
          </label>
          <div role="radiogroup" aria-label="출처" className="flex flex-wrap gap-1.5">
            {[{ provider: '', name: '모든 출처' }, ...formList].map((f) => (
              <button
                key={f.provider || 'all'}
                type="button"
                role="radio"
                aria-checked={provider === f.provider}
                onClick={() => setProvider(f.provider)}
                className={`h-10 sm:h-8 px-3 rounded-pill border text-sm cursor-pointer ${provider === f.provider ? 'border-ink bg-ink text-canvas' : 'border-hairline text-ink hover:border-ink'}`}
              >
                {f.provider ? PROVIDER_SHORT[f.provider] ?? f.name : f.name}
                {f.provider && f.provider === 'TOSS_INDEX' ? ' 지수' : f.provider === 'TOSS' ? ' 국고채' : ''}
              </button>
            ))}
          </div>
          {items.loading && !items.data ? (
            <p className="text-sm text-muted py-6 text-center">목록을 불러오는 중...</p>
          ) : items.error || forms.error ? (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">{items.error ?? forms.error}</p>
          ) : results.length === 0 ? (
            <p className="text-sm text-muted py-6 text-center">찾는 데이터가 목록에 없습니다. 아래 '코드로 직접 등록'을 쓰세요.</p>
          ) : (
            <>
              <p className="text-xs text-muted">
                <span className="num">{results.length}</span>개{results.length > MAX_SHOWN && ` 중 ${MAX_SHOWN}개만 보입니다. 검색어로 좁혀 보세요`}
              </p>
              <ul className="divide-y divide-hairline-soft border-y border-hairline-soft">
                {results.slice(0, MAX_SHOWN).map((it) => (
                  <li key={`${it.provider}:${it.code}`}>
                    <button
                      type="button"
                      disabled={it.collected}
                      onClick={() => pick(it)}
                      className="w-full flex items-center gap-3 px-1 py-2.5 text-left hover:bg-surface-soft disabled:hover:bg-transparent cursor-pointer disabled:cursor-default"
                    >
                      <span className="min-w-0 flex-1">
                        <span className={`block text-sm truncate ${it.collected ? 'text-muted' : 'text-ink font-medium'}`}>{it.name}</span>
                        <span className="block text-xs text-muted truncate">
                          <span className="font-mono">{it.code}</span> · {PROVIDER_SHORT[it.provider] ?? it.provider} · {it.category} · {CADENCE_KO[it.cadence] ?? it.cadence}
                        </span>
                      </span>
                      {it.collected ? <span className="text-xs text-muted shrink-0">이미 모으는 중</span> : <ChevronRight aria-hidden className="w-4 h-4 text-subtle shrink-0" />}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          <button type="button" onClick={() => setStep('direct')} className="text-sm text-muted underline underline-offset-2 hover:text-ink cursor-pointer min-h-10">
            목록에 없나요? 코드로 직접 등록
          </button>
        </div>
      )}

      {/* 직접 등록 (수집 가능 목록에 추가 → 목록으로 돌아가 고르기) */}
      {step === 'direct' && (
        <div className="space-y-3">
          <p className="text-sm text-muted">출처의 코드를 입력해 미리보기로 확인한 뒤 목록에 등록하세요. 등록하면 앞 단계 목록에서 고를 수 있습니다.</p>
          <SourceCatalogAdmin onUnauthorized={onUnauthorized} onChanged={() => items.reload()} />
          <button type="button" onClick={() => setStep('pick')} className={BTN_SECONDARY}>
            목록으로 돌아가기
          </button>
        </div>
      )}

      {/* 확인하고 추가 */}
      {step === 'finish' && picked && (
        <div className="space-y-5">
          <div className="space-y-0.5">
            <p className="text-base font-semibold text-ink">{picked.name}</p>
            <p className="text-xs text-muted">
              <span className="font-mono">{picked.code}</span> · {PROVIDER_SHORT[picked.provider] ?? picked.provider} · {picked.category}
            </p>
            {source?.key_configured === false && (
              <p className="text-xs text-red-600 dark:text-red-400 inline-flex items-center gap-1">
                <KeyRound className="w-3.5 h-3.5" />이 출처의 API 키가 설정되지 않아 수집되지 않습니다.
              </p>
            )}
          </div>

          <section className="rounded-md border border-hairline p-3 space-y-2" aria-live="polite">
            <h3 className="text-sm font-semibold text-ink">미리보기</h3>
            {preview.state === 'waiting' && (
              <p className="text-sm text-muted">{preview.slow ? '아직 받아 오는 중입니다. 수집 프로그램(배치 워커)이 켜져 있는지 확인하세요.' : '최근 값을 받아 오는 중입니다. 보통 몇 초 걸립니다.'}</p>
            )}
            {preview.state === 'error' && (
              <div className="flex flex-wrap items-center gap-2">
                <p role="alert" className="text-sm text-red-600 dark:text-red-400 flex-1 min-w-0 break-words">{preview.message}</p>
                <button type="button" onClick={() => void runPreview(picked.provider, picked.code)} className={BTN_SECONDARY}>
                  <RotateCw className="w-4 h-4" />
                  다시 받기
                </button>
              </div>
            )}
            {preview.state === 'done' && preview.result.count === 0 && <p className="text-sm text-red-600 dark:text-red-400">받아 온 값이 없습니다. 코드가 맞는지 확인하세요.</p>}
            {previewOk && preview.state === 'done' && (
              <div className="flex flex-wrap items-center gap-4">
                <span className="text-ink">
                  <Sparkline data={preview.result.points.map((pt) => pt.value)} width={160} height={40} color="currentColor" />
                </span>
                <div className="text-xs text-muted space-y-0.5">
                  <p>
                    최근 값 <span className="num text-ink text-sm">{preview.result.points[preview.result.points.length - 1]?.value.toLocaleString()}</span>
                    {form.unit && ` ${form.unit}`}
                  </p>
                  <p>
                    {CADENCE_KO[preview.result.cadence]} · <span className="num">{preview.result.count}</span>개 · <span className="num">{formatYmd(preview.result.first_date)}</span> ~{' '}
                    <span className="num">{formatYmd(preview.result.latest_date)}</span>
                  </p>
                </div>
              </div>
            )}
          </section>

          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_7rem]">
            <label className="block space-y-1">
              <span className={LABEL}>{isIndex ? '메뉴에 보일 이름' : '이름'}</span>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={100} className={INPUT} />
            </label>
            {!isIndex && (
              <label className="block space-y-1">
                <span className={LABEL}>단위</span>
                <input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder={source?.unit_example} maxLength={20} className={INPUT} />
              </label>
            )}
            {!isIndex && (
              <label className="block space-y-1 sm:col-span-2">
                <span className={LABEL}>대시보드에서 쓸 영문 이름 (심볼)</span>
                <input
                  value={form.symbol}
                  onChange={(e) => setForm({ ...form, symbol: e.target.value.toUpperCase() })}
                  placeholder={source?.symbol_example}
                  maxLength={20}
                  autoCapitalize="characters"
                  spellCheck={false}
                  className={twMerge(INPUT, 'font-mono')}
                />
                <span className={`block text-xs ${form.symbol && !symbolOk ? 'text-red-600 dark:text-red-400' : 'text-muted'}`}>
                  영문 대문자로 시작하는 대문자·숫자·_ 2~20자. 이미 쓰는 이름이면 추가할 때 알려 드립니다.
                </span>
              </label>
            )}
          </div>

          <div className="border-y border-hairline-soft py-1">
            <Check checked={withBackfill} onChange={setWithBackfill}>
              과거 데이터도 함께 받기 <span className="text-muted">{isIndex ? '(켜진 시장 지수 전체를 다시 받습니다)' : '(기본 기간, 몇 분 걸릴 수 있음)'}</span>
            </Check>
            {/* 대시보드 메뉴 자리·공개 (TODO 031) */}
            <div className="py-2 space-y-2">
              <span id="add-menu-placement" className="block text-sm text-ink">
                대시보드 메뉴
              </span>
              <div role="radiogroup" aria-labelledby="add-menu-placement" className="flex flex-wrap gap-2">
                {placements.map((p) => (
                  <button key={p} type="button" role="radio" aria-checked={placement === p} onClick={() => setPlacementChoice(p)} className={CHIP(placement === p)}>
                    {MENU_PLACEMENT_LABEL[p]}
                  </button>
                ))}
              </div>
              {!placements.includes('MARKET') && <p className="text-xs text-muted">시장 지수에는 봉(시가·고가·저가·종가)이 있는 Yahoo 지표만 넣을 수 있습니다.</p>}
            </div>
            {placement !== 'NONE' && (
              <Check checked={publish} onChange={setPublish}>
                바로 공개 <span className="text-muted">{publish ? '(추가하자마자 대시보드에 보입니다)' : '(숨겨 두었다가 메뉴 편집에서 켭니다)'}</span>
              </Check>
            )}
          </div>
          {job && (
            <p className="text-sm text-muted">
              추가하면 '<span className="text-ink">{job.job_name}</span>' 일정({scheduleLabel(job)})으로 모읍니다.
            </p>
          )}
          <FeedbackLine feedback={feedback} />
          <button type="button" disabled={!canAdd} onClick={() => void addIndicator()} className={twMerge(BTN_PRIMARY, 'w-full sm:w-auto')}>
            <Plus className="w-4 h-4" />
            {busy ? '추가하는 중...' : '추가하기'}
          </button>
        </div>
      )}

      {/* 관심 종목 */}
      {step === 'stock' && (
        <form onSubmit={addStock} className="space-y-5">
          <div className="space-y-1">
            <label htmlFor="stock-code" className={LABEL}>
              종목명 또는 코드
            </label>
            <div className="flex gap-2">
              <input
                id="stock-code"
                autoFocus
                value={stock.code}
                onChange={(e) => {
                  setStock({ code: e.target.value, name: null, market: null });
                  setFeedback(null);
                }}
                placeholder="삼성전자 · 005930 · AAPL"
                maxLength={50}
                autoCapitalize="none"
                autoComplete="off"
                spellCheck={false}
                className={twMerge(INPUT, 'flex-1 min-w-0')}
              />
              <button type="button" onClick={() => checkStock()} disabled={!canCheck} className={twMerge(BTN_SECONDARY, 'shrink-0')}>
                <Search className="w-4 h-4" />
                확인
              </button>
            </div>
            <p className="text-xs text-muted">
              이름 일부(예: 삼성, apple)나 코드(국내 6자리, 미국 영문 티커)를 입력하고 후보를 고르세요. 코드를 다 입력했으면 확인을 눌러도 됩니다.
            </p>
            <StockSearchList search={stockSearch} onPick={pickStock} />
          </div>

          <div aria-live="polite" className="space-y-4">
            {stockCheck.state === 'waiting' && (
              <p role="status" className="text-sm text-muted">
                {stockCheck.slow
                  ? '아직 확인하는 중입니다. 수집 프로그램(배치 워커)이 켜져 있는지 확인하세요.'
                  : '종목 목록과 시세를 확인하는 중입니다. 보통 몇 초, 미국 종목은 처음 한 번 15초쯤 걸립니다.'}
              </p>
            )}
            {stockCheck.state === 'error' && (
              <div className="flex flex-wrap items-center gap-2">
                <p role="alert" className="text-sm text-red-600 dark:text-red-400 flex-1 min-w-0 break-words">{stockCheck.message}</p>
                <button type="button" onClick={() => checkStock()} disabled={!canCheck} className={BTN_SECONDARY}>
                  <RotateCw className="w-4 h-4" />
                  다시 확인
                </button>
              </div>
            )}
            {checked && !checked.found && !stockDecision.manual && (
              <p role="alert" className="flex items-start gap-2 text-sm text-red-600 dark:text-red-400">
                <CircleAlert className="w-4 h-4 shrink-0 mt-0.5" />
                {stockDecision.blocker}
              </p>
            )}

            {checked && (checked.found || stockDecision.manual) && (
              <>
                {checked.found && (
                  <div className="space-y-0.5">
                    <p className="text-lg font-semibold text-ink break-words">{checked.name}</p>
                    <p className="text-xs text-muted">
                      <span className="font-mono">{checked.code}</span> · {checked.market} · 종목 목록에서 찾았습니다
                    </p>
                  </div>
                )}

                <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_8rem]">
                  <label className="block space-y-1">
                    <span className={LABEL}>종목명</span>
                    <input value={stockName} onChange={(e) => setStock({ ...stock, name: e.target.value })} placeholder="삼성전자" maxLength={100} className={INPUT} />
                  </label>
                  <label className="block space-y-1">
                    <span className={LABEL}>시장</span>
                    <select value={stockMarket} onChange={(e) => setStock({ ...stock, market: e.target.value })} className={SELECT}>
                      {(stockDomestic ? DOMESTIC_MARKETS : US_MARKETS).map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {isUsMarket(stockMarket) ? (
                  <section aria-labelledby="stock-sources-title" className="rounded-md border border-hairline px-3 py-2.5 space-y-0.5">
                    <h3 id="stock-sources-title" className="text-sm font-semibold text-ink">
                      보여 주는 곳
                    </h3>
                    <p className="text-sm text-ink">TradingView 차트 (지연 시세)</p>
                    <p className="text-xs text-muted">미국 종목은 대시보드에서 TradingView 차트로 바로 보여 주고, 우리 서버는 시세를 모으지 않습니다.</p>
                  </section>
                ) : (
                <section aria-labelledby="stock-sources-title" className="rounded-md border border-hairline">
                  <h3 id="stock-sources-title" className="px-3 pt-3 text-sm font-semibold text-ink">
                    모으는 곳 <span className="num text-muted font-normal">{stockCollect.length}</span>
                  </h3>
                  <ul className="divide-y divide-hairline-soft">
                    {stockCollect.map((c) => {
                      const live = checked.sources.find((src) => (src.key === 'krx' ? c.jobId === 'sync_tracked_stock_candles_krw' : c.jobId === 'sync_tracked_stock_candles' || c.jobId === 'sync_tracked_us_stock_candles'));
                      const line = live ? sourceLine(live) : null;
                      return (
                        <li key={c.jobId} className="flex items-center gap-3 px-3 py-2.5 min-w-0">
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm text-ink">{c.label}</span>
                            <span className="block text-xs text-muted">
                              {c.what}
                              {' · '}
                              {line ? <span className={line.tone === 'ok' ? 'num' : WARN}>{line.text}</span> : '정기 수집 때 함께 모읍니다'}
                            </span>
                            {live?.error && (
                              <details className="text-xs text-muted">
                                <summary className="cursor-pointer min-h-10 sm:min-h-8 inline-flex items-center">오류 내용 보기</summary>
                                <span className="block break-words">{live.error}</span>
                              </details>
                            )}
                          </span>
                          {live && line?.tone === 'ok' && (
                            <span className="text-ink shrink-0" aria-hidden>
                              <Sparkline data={live.points.map((pt) => pt.value)} width={88} height={28} color="currentColor" />
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
                )}

                {stockDecision.warnings.map((w) => (
                  <p key={w} className={`flex items-start gap-2 text-sm ${WARN}`}>
                    <CircleAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    {w}
                  </p>
                ))}

                {stockCollect.length > 0 && (
                <div className="border-y border-hairline-soft py-1">
                  <Check checked={withBackfill} onChange={setWithBackfill}>
                    과거 데이터도 함께 받기{' '}
                    <span className="text-muted">{stockCollect.length > 1 ? `(위 ${stockCollect.length}곳 모두, 시세 약 5년, 몇 분 걸릴 수 있음)` : '(시세 약 5년, 몇 분 걸릴 수 있음)'}</span>
                  </Check>
                </div>
                )}
              </>
            )}
          </div>

          <FeedbackLine feedback={feedback} />
          {checked && stockDecision.blocker && (checked.found || stockDecision.manual) && <p className="text-sm text-red-600 dark:text-red-400">{stockDecision.blocker}</p>}
          <button type="submit" disabled={busy || !stockDecision.canAdd} className={twMerge(BTN_PRIMARY, 'w-full sm:w-auto')}>
            <Plus className="w-4 h-4" />
            {busy ? '추가하는 중...' : '추가하기'}
          </button>
        </form>
      )}

      {/* 완료 */}
      {step === 'done' && done && (
        <div className="space-y-4">
          <p className="flex items-center gap-2 text-base text-ink">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0" />
            {done.messages[0]}
          </p>
          {done.messages.length > 1 && (
            <ul className="space-y-1 text-sm text-muted list-disc pl-9">
              {done.messages.slice(1).map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}
          <FeedbackLine feedback={feedback} />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => onOpenData(done.key)} className={BTN_PRIMARY}>
              이 데이터 보기
            </button>
            <button type="button" onClick={restart} className={BTN_SECONDARY}>
              하나 더 추가
            </button>
            <button type="button" onClick={onClose} className={BTN_SECONDARY}>
              닫기
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
};
