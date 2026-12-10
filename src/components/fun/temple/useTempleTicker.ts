// 주식 기도원 시세 전광판 데이터 (TODO 077): 입장할 때 한 번, 홈 화면과 같은 API·계산(summarizeSeries)으로 최근 14일을 받는다.
// 10개를 함께 받고, 하나씩 실패한 것은 빼고, 모두 실패하면 error.
import { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import { getIndexCandles, getMacroIndicators } from '../../../api/client';
import { INDEX_CODES, MACRO_SYMBOLS, summarizeSeries, type Quote } from '../../home/homeModel';
import { tickerItems, type TickerState } from './templeTicker';

const DAYS = 14;
/** 같은 값을 돌려줘야 그림을 쓸데없이 다시 그리지 않음 */
const LOADING: TickerState = { status: 'loading' };

/** entryKey: 입장마다 바뀌는 값 (null 이면 로비: 받지 않음) */
export function useTempleTicker(entryKey: number | null): TickerState {
  const [state, setState] = useState<{ key: number | null; value: TickerState }>({ key: null, value: LOADING });

  useEffect(() => {
    if (entryKey === null) return;
    let cancelled = false;
    const end = dayjs().format('YYYYMMDD');
    const start = dayjs().subtract(DAYS, 'day').format('YYYYMMDD');
    const jobs: { code: string; load: () => Promise<Quote | null> }[] = [
      ...INDEX_CODES.map(({ code, name }) => ({
        code,
        load: async () => {
          const candles = await getIndexCandles(start, end, code, 'D');
          return summarizeSeries(candles.map((c) => ({ date: c.date, value: c.close })), { code, title: name });
        },
      })),
      ...MACRO_SYMBOLS.map(({ symbol, name, unit }) => ({
        code: symbol,
        load: async () => {
          const items = await getMacroIndicators(start, end, symbol, 'D');
          return summarizeSeries(items.map((i) => ({ date: i.date, value: i.close ?? i.value })), { code: symbol, title: name, unit });
        },
      })),
    ];
    void Promise.allSettled(jobs.map((j) => j.load())).then((results) => {
      if (cancelled) return;
      const quotes: Record<string, Quote> = {};
      let failed = 0;
      results.forEach((r, i) => {
        if (r.status === 'rejected') {
          failed += 1;
          console.error(`전광판 시세(${jobs[i].code})를 불러오지 못했습니다:`, r.reason);
        } else if (r.value) quotes[jobs[i].code] = r.value;
      });
      setState({ key: entryKey, value: failed === jobs.length ? { status: 'error' } : { status: 'ready', items: tickerItems(quotes) } });
    });
    return () => {
      cancelled = true;
    };
  }, [entryKey]);

  // 새로 입장했는데 아직 이번 입장의 결과가 없으면 불러오는 중
  return state.key === entryKey ? state.value : LOADING;
}
