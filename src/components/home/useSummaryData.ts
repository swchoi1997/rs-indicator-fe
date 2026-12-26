// 전체 요약 데이터 (TODO 125): 영역별로 따로 불러오고 상태를 둔다. 시장·지수는 처음 보여 줄 때 불러와 계속 들고 있음
import { useCallback, useEffect, useState } from 'react';
import dayjs from 'dayjs';
import {
  getIndexCandles,
  getInvestorDailyNet,
  getInvestorNet,
  getInvestorNetCumulative,
  getMacroIndicators,
  getMacroSeriesGroup,
  getPolicyRates,
  getStockCandles,
  getTrackedStocks,
  getUsQuotes,
} from '../../api/client';
import type { MacroSeries, PolicyRatesResponse, TrackedStock } from '../../api/types';
import {
  MACRO_SYMBOLS,
  SAMPLE_DOMESTIC,
  SAMPLE_US,
  SUMMARY_INDEX_CODES,
  US_MARKETS,
  buildDayFlow,
  recentForeignNets,
  summarizeSeries,
  type DatedValue,
  type DayFlow,
  type KrIndex,
  type Market,
  type Quote,
} from './homeModel';

const DATE = 'YYYYMMDD';
const today = () => dayjs().format(DATE);
const daysAgo = (n: number) => dayjs().subtract(n, 'day').format(DATE);

export type SectionStatus = 'loading' | 'ok' | 'error';

export interface Section<T> {
  status: SectionStatus;
  data: T | null;
}

interface SectionState<T> extends Section<T> {
  /** 마지막으로 끝난 새로고침 번호 (-1: 아직 없음) */
  settledKey: number;
  settledAt: string;
}

/** load 는 모듈에 고정된 함수여야 함 (바뀌면 다시 불러옴). 실패하면 전에 받은 값은 남김 */
function useSection<T>(label: string, load: () => Promise<T | null>, enabled: boolean, reloadKey: number): SectionState<T> {
  const [state, setState] = useState<SectionState<T>>({ status: 'loading', data: null, settledKey: -1, settledAt: '' });
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const done = () => ({ settledKey: reloadKey, settledAt: dayjs().format('HH:mm:ss') });
    load()
      .then((data) => {
        if (!cancelled) setState({ status: 'ok', data, ...done() });
      })
      .catch((err: unknown) => {
        console.error(`전체 요약(${label})을 불러오지 못했습니다:`, err);
        if (!cancelled) setState((prev) => ({ status: 'error', data: prev.data, ...done() }));
      });
    return () => {
      cancelled = true;
    };
  }, [label, load, enabled, reloadKey]);
  return state;
}

/** 값 요약 + 그래프용 전체 기간 */
export interface Series {
  quote: Quote;
  points: DatedValue[];
}
export type SeriesMap = Record<string, Series>;

/** 여러 코드 중 하나라도 받으면 성공, 모두 실패하면 오류 */
async function loadSeriesMap<T extends { code: string; name: string; unit?: string }>(
  list: T[],
  fetchPoints: (code: string) => Promise<{ date: string; value: number | null | undefined }[]>
): Promise<SeriesMap> {
  const results = await Promise.allSettled(list.map((i) => fetchPoints(i.code)));
  const map: SeriesMap = {};
  results.forEach((r, i) => {
    const { code, name, unit } = list[i];
    if (r.status === 'rejected') {
      console.error(`전체 요약(${name})을 불러오지 못했습니다:`, r.reason);
      return;
    }
    const points = r.value.filter((p): p is DatedValue => typeof p.value === 'number' && Number.isFinite(p.value));
    const quote = summarizeSeries(points, { code, title: name, unit });
    if (quote) map[code] = { quote, points };
  });
  const firstFailure = results.find((r) => r.status === 'rejected');
  if (firstFailure && results.every((r) => r.status === 'rejected')) throw firstFailure.reason;
  return map;
}

const HISTORY_DAYS = 180;

const loadIndices = () =>
  loadSeriesMap(SUMMARY_INDEX_CODES, async (code) =>
    (await getIndexCandles(daysAgo(HISTORY_DAYS), today(), code, 'D')).map((c) => ({ date: c.date, value: c.close }))
  );

const MACRO_LIST = MACRO_SYMBOLS.map((m) => ({ code: m.symbol, name: m.name, unit: m.unit }));
const loadMacro = () =>
  loadSeriesMap(MACRO_LIST, async (code) =>
    (await getMacroIndicators(daysAgo(HISTORY_DAYS), today(), code, 'D')).map((i) => ({ date: i.date, value: i.close ?? i.value }))
  );

const loadRates = (): Promise<PolicyRatesResponse> => getPolicyRates(daysAgo(HISTORY_DAYS), today());

type ForeignRecent = NonNullable<ReturnType<typeof recentForeignNets>>;

const loadForeignRecent = async (market: KrIndex): Promise<ForeignRecent | null> => recentForeignNets(await getInvestorNet(daysAgo(45), today(), market));

const loadForeignTotal = async (market: KrIndex): Promise<DatedValue[] | null> => {
  const rows = await getInvestorNetCumulative(dayjs().subtract(2, 'year').format(DATE), today(), market);
  if (rows.length === 0) return null;
  return [...rows].sort((a, b) => a.dt.localeCompare(b.dt)).map((c) => ({ date: c.dt, value: c.foreigner_cum_net ?? 0 }));
};

const loadDay = async (market: KrIndex): Promise<DayFlow | null> => buildDayFlow(await getInvestorDailyNet(market));

const loadDayKospi = () => loadDay('KOSPI');
const loadDayKosdaq = () => loadDay('KOSDAQ');
const loadRecentKospi = () => loadForeignRecent('KOSPI');
const loadRecentKosdaq = () => loadForeignRecent('KOSDAQ');
const loadTotalKospi = () => loadForeignTotal('KOSPI');
const loadTotalKosdaq = () => loadForeignTotal('KOSDAQ');

export interface StockRow {
  code: string;
  name: string;
  /** 값이 아직 없으면 null (이름만 보여 줌) */
  price: number | null;
  changePct: number | null;
  sparkline: number[];
}
export interface StockList {
  rows: StockRow[];
  /** 관심 종목이 없어 예시를 보여 주는 중 */
  isSample: boolean;
}

const isUs = (s: TrackedStock) => US_MARKETS.includes((s.market || '').toUpperCase());

const pickStocks = (tracked: TrackedStock[], us: boolean) => {
  const own = tracked.filter((s) => isUs(s) === us).map((s) => ({ code: s.stock_code, name: s.stock_name }));
  return own.length > 0 ? { list: own, isSample: false } : { list: us ? SAMPLE_US : SAMPLE_DOMESTIC, isSample: true };
};

// 시세를 못 받아도 종목 이름과 이동은 되도록 목록은 보여 줌
const priceFailed = (err: unknown) => {
  console.error('전체 요약(종목 시세)을 불러오지 못했습니다:', err);
  return [];
};

const loadKrStocks = async (): Promise<StockList> => {
  const { list, isSample } = pickStocks(await getTrackedStocks(), false);
  const candles = await getStockCandles(daysAgo(60), today(), list.map((s) => s.code).join(','), 'D').catch(priceFailed);
  const rows = list.map(({ code, name }) => {
    const points = candles
      .filter((c) => c.stock_code === code)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((c) => ({ date: c.date, value: c.close }));
    const q = summarizeSeries(points, { code, title: name });
    return { code, name, price: q?.value ?? null, changePct: q?.changePct ?? null, sparkline: q?.sparkline ?? [] };
  });
  return { rows, isSample };
};

const US_QUOTES_MAX = 40;

const loadUsStocks = async (): Promise<StockList> => {
  const { list, isSample } = pickStocks(await getTrackedStocks(), true);
  const quotes = await getUsQuotes(list.slice(0, US_QUOTES_MAX).map((s) => s.code)).catch(priceFailed);
  const rows = list.map(({ code, name }) => {
    const q = quotes.find((x) => x.symbol === code.toUpperCase());
    return { code, name, price: q?.price ?? null, changePct: q?.change_pct ?? null, sparkline: [] };
  });
  return { rows, isSample };
};

// 직전 달 상승률과 비교하려면 두 달치 이상 필요 (미발표 달이 있어 넉넉히)
const GROUP_START = () => dayjs().subtract(13, 'month').format(DATE);
const loadGroup = async (group: string): Promise<MacroSeries[]> => (await getMacroSeriesGroup(group, GROUP_START(), today())).series;
const loadInflation = () => loadGroup('INFLATION');
const loadEmployment = () => loadGroup('EMPLOYMENT');

export interface SummaryData {
  indices: Section<SeriesMap>;
  macro: Section<SeriesMap>;
  rates: Section<PolicyRatesResponse>;
  day: Section<DayFlow>;
  foreignRecent: Section<ForeignRecent>;
  foreignTotal: Section<DatedValue[]>;
  krStocks: Section<StockList>;
  usStocks: Section<StockList>;
  inflation: Section<MacroSeries[]>;
  employment: Section<MacroSeries[]>;
}

export function useSummaryData(market: Market, krIndex: KrIndex) {
  const [reloadKey, setReloadKey] = useState(0);
  // 한 번 보여 준 영역은 다른 시장으로 옮겨도 들고 있음
  const [seen, setSeen] = useState<string[]>([]);
  const wanted = market === 'KR' ? ['KR', krIndex] : ['US'];
  const missing = wanted.filter((w) => !seen.includes(w));
  if (missing.length > 0) setSeen([...seen, ...missing]);
  const on = (key: string) => seen.includes(key);

  const indices = useSection('지수', loadIndices, true, reloadKey);
  const macro = useSection('거시', loadMacro, true, reloadKey);
  const rates = useSection('기준금리', loadRates, true, reloadKey);
  const dayKospi = useSection('코스피 수급', loadDayKospi, on('KOSPI'), reloadKey);
  const dayKosdaq = useSection('코스닥 수급', loadDayKosdaq, on('KOSDAQ'), reloadKey);
  const recentKospi = useSection('코스피 외국인 20일', loadRecentKospi, on('KOSPI'), reloadKey);
  const recentKosdaq = useSection('코스닥 외국인 20일', loadRecentKosdaq, on('KOSDAQ'), reloadKey);
  const totalKospi = useSection('코스피 외국인 누적', loadTotalKospi, on('KOSPI'), reloadKey);
  const totalKosdaq = useSection('코스닥 외국인 누적', loadTotalKosdaq, on('KOSDAQ'), reloadKey);
  const krStocks = useSection('국내 관심 종목', loadKrStocks, on('KR'), reloadKey);
  const usStocks = useSection('미국 관심 종목', loadUsStocks, on('US'), reloadKey);
  const inflation = useSection('물가', loadInflation, on('US'), reloadKey);
  const employment = useSection('고용', loadEmployment, on('US'), reloadKey);

  const isKospi = krIndex === 'KOSPI';
  const day = isKospi ? dayKospi : dayKosdaq;
  const foreignRecent = isKospi ? recentKospi : recentKosdaq;
  const foreignTotal = isKospi ? totalKospi : totalKosdaq;
  const shown = market === 'KR' ? [indices, macro, rates, day, foreignRecent, foreignTotal, krStocks] : [indices, macro, rates, usStocks, inflation, employment];

  const data: SummaryData = { indices, macro, rates, day, foreignRecent, foreignTotal, krStocks, usStocks, inflation, employment };
  return {
    data,
    refreshing: shown.some((s) => s.settledKey !== reloadKey),
    lastRefreshedAt: shown.map((s) => s.settledAt).sort()[shown.length - 1],
    reload: useCallback(() => setReloadKey((k) => k + 1), []),
  };
}
