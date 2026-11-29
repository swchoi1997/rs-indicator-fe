// HOME·전체 요약 새 화면 데이터: 기존 HomeDashboard 와 같은 6종 API 를 병렬로 받고 영역별 상태를 둔다
import { useCallback, useEffect, useState } from 'react';
import dayjs from 'dayjs';
import {
  getIndexCandles,
  getInvestorDailyNet,
  getInvestorNetCumulative,
  getMacroIndicators,
  getPolicyRates,
  getTrackedStocks,
} from '../../api/client';
import type { PolicyRatesResponse, TrackedStock } from '../../api/types';
import { INDEX_CODES, MACRO_SYMBOLS, summarizeForeignCum, summarizeSeries, type ForeignCum, type Quote } from './homeModel';

export type SectionStatus = 'loading' | 'ok' | 'error';

export interface TodayFlow {
  dt: string;
  lastSync: string;
  foreigner: number;
  institution: number;
  individual: number;
  pension: number;
}

export interface HomeData {
  foreign: { status: SectionStatus; data: ForeignCum | null };
  flow: { status: SectionStatus; data: TodayFlow | null };
  indices: { status: SectionStatus; data: Record<string, Quote> };
  macro: { status: SectionStatus; data: Record<string, Quote> };
  stocks: { status: SectionStatus; data: TrackedStock[] };
  rates: { status: SectionStatus; data: PolicyRatesResponse | null };
}

const INITIAL: HomeData = {
  foreign: { status: 'loading', data: null },
  flow: { status: 'loading', data: null },
  indices: { status: 'loading', data: {} },
  macro: { status: 'loading', data: {} },
  stocks: { status: 'loading', data: [] },
  rates: { status: 'loading', data: null },
};

const settledOk = <T,>(r: PromiseSettledResult<T>, label: string): T | undefined => {
  if (r.status === 'fulfilled') return r.value;
  console.error(`홈 데이터(${label})를 불러오지 못했습니다:`, r.reason);
  return undefined;
};

/** 여러 코드 중 하나라도 받으면 ok, 모두 실패하면 error */
async function loadQuotes<T extends { code: string }>(
  list: T[],
  fetchOne: (item: T) => Promise<Quote | null>,
  label: string
): Promise<{ status: SectionStatus; data: Record<string, Quote> }> {
  const results = await Promise.allSettled(list.map(fetchOne));
  const data: Record<string, Quote> = {};
  let failed = 0;
  results.forEach((r, i) => {
    const q = settledOk(r, `${label} ${list[i].code}`);
    if (r.status === 'rejected') failed += 1;
    if (q) data[list[i].code] = q;
  });
  return { status: failed === list.length ? 'error' : 'ok', data };
}

export function useHomeData() {
  const [data, setData] = useState<HomeData>(INITIAL);
  const [reloadKey, setReloadKey] = useState(0);
  const [refreshing, setRefreshing] = useState(true);
  const [lastRefreshedAt, setLastRefreshedAt] = useState('');

  useEffect(() => {
    let cancelled = false;
    const today = dayjs().format('YYYYMMDD');
    const recentStart = dayjs().subtract(180, 'day').format('YYYYMMDD');
    const twoYearsStart = dayjs().subtract(2, 'year').format('YYYYMMDD');

    const run = async () => {
      const [cum, daily, indices, macro, stocks, rates] = await Promise.allSettled([
        getInvestorNetCumulative(twoYearsStart, today, 'KOSPI'),
        getInvestorDailyNet('KOSPI'),
        loadQuotes(
          INDEX_CODES.map((i) => ({ ...i })),
          async ({ code, name }) => {
            const candles = await getIndexCandles(recentStart, today, code, 'D');
            return summarizeSeries(candles.map((c) => ({ date: c.date, value: c.close })), { code, title: name });
          },
          '지수'
        ),
        loadQuotes(
          MACRO_SYMBOLS.map((m) => ({ ...m, code: m.symbol })),
          async ({ code, name, unit }) => {
            const items = await getMacroIndicators(recentStart, today, code, 'D');
            return summarizeSeries(items.map((i) => ({ date: i.date, value: i.close ?? i.value })), { code, title: name, unit });
          },
          '거시'
        ),
        getTrackedStocks(),
        getPolicyRates(recentStart, today),
      ]);
      if (cancelled) return;

      const cumData = settledOk(cum, '외국인 누적');
      const dailyData = settledOk(daily, '오늘 주체별');
      const stocksData = settledOk(stocks, '관심 종목');
      const ratesData = settledOk(rates, '기준금리');
      const latest = dailyData?.items?.[dailyData.items.length - 1];
      setData((prev) => ({
        foreign: cumData ? { status: 'ok', data: summarizeForeignCum(cumData) } : { status: 'error', data: prev.foreign.data },
        flow: dailyData
          ? {
              status: 'ok',
              data: latest
                ? {
                    dt: dailyData.dt || today,
                    lastSync: latest.sync_at || dailyData.last_sync_at || dailyData.dt || '',
                    foreigner: latest.foreigner_net || 0,
                    institution: latest.institution_net || 0,
                    individual: latest.individual_net || 0,
                    pension: latest.pension_fund_net || 0,
                  }
                : null,
            }
          : { status: 'error', data: prev.flow.data },
        indices: settledOk(indices, '지수') ?? { status: 'error', data: prev.indices.data },
        macro: settledOk(macro, '거시') ?? { status: 'error', data: prev.macro.data },
        stocks: stocksData ? { status: 'ok', data: stocksData } : { status: 'error', data: prev.stocks.data },
        rates: ratesData ? { status: 'ok', data: ratesData } : { status: 'error', data: prev.rates.data },
      }));
      setLastRefreshedAt(dayjs().format('HH:mm:ss'));
      setRefreshing(false);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const reload = useCallback(() => {
    setRefreshing(true);
    setReloadKey((k) => k + 1);
  }, []);

  return { data, refreshing, lastRefreshedAt, reload };
}
