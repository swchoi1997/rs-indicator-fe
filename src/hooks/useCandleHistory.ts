import { useCallback, useEffect, useRef, useState } from 'react';
import dayjs from 'dayjs';
import type { PeriodType } from '../types';
import { toInputDate } from '../utils/formatters';

// 봉 주기별 조회 범위 (년)
// - INITIAL: 처음 받는 범위 (오늘 기준)
// - LOOKBACK: 보이는 시작일 이전에 지표(MA·일목) 계산용으로 더 받아 둘 범위
// - OLDER_CHUNK: 왼쪽 끝 도달 시 이어 받는 범위
const INITIAL_YEARS: Record<PeriodType, number> = { D: 3, W: 10, M: 20 };
const LOOKBACK_YEARS: Record<PeriodType, number> = { D: 1, W: 4, M: 10 };
const OLDER_CHUNK_YEARS: Record<PeriodType, number> = { D: 2, W: 5, M: 10 };
// 장중 자동 갱신(liveRefreshKey) 때 다시 받는 최근 범위 (일): 오늘·이번 주·이번 달 봉이 들어갈 만큼
const LIVE_REFRESH_DAYS: Record<PeriodType, number> = { D: 14, W: 35, M: 70 };

interface HistoryEntry<T> {
  rows: T[];
  loadedFrom: string; // 지금까지 요청한 가장 이른 시작일 (YYYYMMDD)
  hasMoreHistory: boolean;
}

// 화면 이동 후 돌아왔을 때 즉시 표시하기 위한 메모리 캐시 (새로고침 시 해당 키만 비움)
const historyCache = new Map<string, HistoryEntry<unknown>>();

const toYmd = (d: dayjs.Dayjs) => d.format('YYYYMMDD');
const parseYmd = (s: string) => dayjs(toInputDate(s));

interface UseCandleHistoryOptions<T> {
  cacheKey: string | null; // null이면 조회하지 않음 (예: 종목 코드 미정)
  fetcher: (start: string, end: string) => Promise<T[]>;
  periodType: PeriodType;
  windowStart: string; // 화면에 보일 시작일 (YYYYMMDD)
  refreshKey?: number;
  // 바뀔 때마다 최근 구간만 다시 받아 붙임 (캐시 유지, 로딩 표시 없음). 장중 자동 갱신용
  liveRefreshKey?: number;
}

interface UseCandleHistoryResult<T> {
  rows: T[];
  isInitialLoading: boolean;
  isFetching: boolean;
  error: string | null;
  hasMoreHistory: boolean;
  loadOlder: () => void;
}

// 날짜 기준 병합 (같은 날짜는 나중에 받은 행 우선), 오름차순 정렬
const mergeRows = <T extends { date: string }>(base: T[], incoming: T[]): T[] => {
  const map = new Map<string, T>();
  base.forEach((r) => map.set(r.date, r));
  incoming.forEach((r) => map.set(r.date, r));
  return [...map.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
};

// 첫 행이 요청 시작일보다 두 달 넘게 늦으면 그 이전 데이터는 없는 것으로 판단
const detectMoreHistory = <T extends { date: string }>(rows: T[], requestedFrom: string) => {
  if (rows.length === 0) return false;
  return !parseYmd(rows[0].date).isAfter(parseYmd(requestedFrom).add(60, 'day'));
};

export function useCandleHistory<T extends { date: string }>({
  cacheKey,
  fetcher,
  periodType,
  windowStart,
  refreshKey = 0,
  liveRefreshKey = 0,
}: UseCandleHistoryOptions<T>): UseCandleHistoryResult<T> {
  // 상태는 어느 키의 데이터인지 함께 저장해, 키가 바뀐 직후 이전 종목 데이터가 잠깐 보이지 않게 함
  const [state, setState] = useState<{ key: string | null; data: HistoryEntry<T> | null }>({
    key: null,
    data: null,
  });
  const entry: HistoryEntry<T> | null =
    state.key === cacheKey && cacheKey
      ? state.data
      : cacheKey
      ? ((historyCache.get(cacheKey) as HistoryEntry<T> | undefined) ?? null)
      : null;
  const [isFetching, setIsFetching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentKeyRef = useRef(cacheKey);
  const inFlightRef = useRef(false);
  const lastRefreshRef = useRef(refreshKey);
  const lastLiveRefreshRef = useRef(liveRefreshKey);
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  }, [fetcher]);

  const commit = useCallback((key: string, next: HistoryEntry<T>) => {
    historyCache.set(key, next);
    if (currentKeyRef.current === key) setState({ key, data: next });
  }, []);

  // 가진 데이터보다 과거 구간 [from, 기존 시작 전날]을 받아 앞에 붙임
  const fetchOlder = useCallback(
    async (key: string, base: HistoryEntry<T>, from: string) => {
      if (inFlightRef.current || !base.hasMoreHistory || from >= base.loadedFrom) return;
      inFlightRef.current = true;
      setIsFetching(true);
      try {
        const end = toYmd(parseYmd(base.loadedFrom).subtract(1, 'day'));
        const older = (await fetcherRef.current(from, end)) || [];
        const latest = (historyCache.get(key) as HistoryEntry<T> | undefined) ?? base;
        commit(key, {
          rows: mergeRows(older, latest.rows),
          loadedFrom: from,
          hasMoreHistory: detectMoreHistory(older, from),
        });
      } catch (err) {
        console.error('Failed to load older candle history:', err);
        if (currentKeyRef.current === key) setError('과거 데이터를 불러오지 못했습니다.');
      } finally {
        inFlightRef.current = false;
        if (currentKeyRef.current === key) setIsFetching(false);
      }
    },
    [commit]
  );

  // 키 변경·새로고침: 캐시가 있으면 즉시 표시, 없으면 처음 범위 조회
  useEffect(() => {
    currentKeyRef.current = cacheKey;
    setError(null);
    if (!cacheKey) return;

    if (refreshKey !== lastRefreshRef.current) {
      lastRefreshRef.current = refreshKey;
      historyCache.delete(cacheKey);
    }

    const cached = historyCache.get(cacheKey) as HistoryEntry<T> | undefined;
    if (cached) {
      setState({ key: cacheKey, data: cached });
      setIsFetching(false);
      return;
    }

    setState({ key: cacheKey, data: null });
    let cancelled = false;
    const today = dayjs();
    const initialFrom = toYmd(today.subtract(INITIAL_YEARS[periodType], 'year'));
    const neededFrom = toYmd(parseYmd(windowStart).subtract(LOOKBACK_YEARS[periodType], 'year'));
    const from = neededFrom < initialFrom ? neededFrom : initialFrom;

    setIsFetching(true);
    fetcherRef.current(from, toYmd(today))
      .then((res) => {
        if (cancelled) return;
        const rows = mergeRows<T>([], res || []);
        commit(cacheKey, { rows, loadedFrom: from, hasMoreHistory: detectMoreHistory(rows, from) });
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Failed to load candle history:', err);
        setError('데이터를 불러오지 못했습니다.');
        setState({ key: cacheKey, data: { rows: [], loadedFrom: from, hasMoreHistory: false } });
      })
      .finally(() => {
        if (!cancelled) setIsFetching(false);
      });

    return () => {
      cancelled = true;
    };
    // windowStart는 최초 조회 범위 계산에만 쓰고(의존성 제외), 이후 변경은 아래 효과에서 과거분만 추가 조회
  }, [cacheKey, periodType, refreshKey, commit]);

  // 장중 자동 갱신: 최근 구간만 받아 기존 행에 덮어 붙임 (실패하면 이전 그림 유지, 다음 주기에 다시)
  useEffect(() => {
    if (liveRefreshKey === lastLiveRefreshRef.current) return;
    lastLiveRefreshRef.current = liveRefreshKey;
    if (!cacheKey) return;
    const base = historyCache.get(cacheKey) as HistoryEntry<T> | undefined;
    if (!base) return; // 처음 조회가 아직 안 끝났으면 그 결과를 기다림
    let cancelled = false;
    const today = dayjs();
    fetcherRef
      .current(toYmd(today.subtract(LIVE_REFRESH_DAYS[periodType], 'day')), toYmd(today))
      .then((res) => {
        if (cancelled) return;
        const latest = (historyCache.get(cacheKey) as HistoryEntry<T> | undefined) ?? base;
        commit(cacheKey, { ...latest, rows: mergeRows(latest.rows, res || []) });
      })
      .catch((err) => {
        if (!cancelled) console.error('Failed to refresh recent candles:', err);
      });
    return () => {
      cancelled = true;
    };
  }, [cacheKey, periodType, liveRefreshKey, commit]);

  // 보이는 시작일이 받아 둔 범위보다 과거로 가면 부족한 만큼만 추가 조회
  useEffect(() => {
    if (!cacheKey || !entry) return;
    const neededFrom = toYmd(parseYmd(windowStart).subtract(LOOKBACK_YEARS[periodType], 'year'));
    if (neededFrom < entry.loadedFrom) {
      fetchOlder(cacheKey, entry, neededFrom);
    }
  }, [cacheKey, entry, windowStart, periodType, fetchOlder]);

  const loadOlder = useCallback(() => {
    if (!cacheKey || !entry) return;
    const from = toYmd(parseYmd(entry.loadedFrom).subtract(OLDER_CHUNK_YEARS[periodType], 'year'));
    fetchOlder(cacheKey, entry, from);
  }, [cacheKey, entry, periodType, fetchOlder]);

  return {
    rows: entry?.rows ?? [],
    isInitialLoading: !!cacheKey && entry === null && !error,
    isFetching,
    error,
    hasMoreHistory: entry?.hasMoreHistory ?? false,
    loadOlder,
  };
}
