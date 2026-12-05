// 관심 종목 추가 (016): 입력한 이름·코드 일부로 종목 목록을 찾아 후보를 보여 줌. 고르면 onPick(코드)
import React, { useEffect, useState } from 'react';
import { adminSearchStocks, getApiErrorMessage, isUnauthorizedError } from '../../../api/client';
import type { StockSearchItem } from '../../../types';
import { searchNote, type StockSearchState } from './stockAdd';

const DEBOUNCE_MS = 250;

/** query 가 바뀌면 잠깐 기다렸다 찾음. 이전 요청은 취소하고 늦게 온 응답은 버림 (enabled=false 면 null) */
export function useStockSearch(query: string, enabled: boolean, onUnauthorized: () => void): StockSearchState | null {
  const [result, setResult] = useState<StockSearchState | null>(null);
  const q = query.trim();

  useEffect(() => {
    if (!enabled) {
      setResult(null);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    setResult((prev) => ({ state: 'loading', items: prev?.items ?? [], listingCount: prev?.listingCount ?? 0 }));
    const timer = window.setTimeout(() => {
      adminSearchStocks(q, controller.signal)
        .then((data) => {
          if (!cancelled) setResult({ state: 'done', items: data.items, listingCount: data.listing_count });
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          if (isUnauthorizedError(err)) {
            onUnauthorized();
            return;
          }
          console.error('종목 찾기 실패:', getApiErrorMessage(err, '종목 찾기 실패'), err);
          setResult({ state: 'error', items: [], listingCount: 0 });
        });
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [q, enabled, onUnauthorized]);

  return enabled ? result : null;
}

export const StockSearchList: React.FC<{ search: StockSearchState | null; onPick: (item: StockSearchItem) => void }> = ({ search, onPick }) => {
  if (!search) return null;
  const note = searchNote(search);
  if (search.items.length === 0) {
    return note ? <p className="text-xs text-muted">{note}</p> : null;
  }
  return (
    <div className="rounded-md border border-hairline overflow-hidden">
      <p className="px-3 pt-2 pb-1 text-[11px] text-muted">
        {search.state === 'loading' ? '찾는 중...' : `후보 ${search.items.length}개 · 시가총액 큰 순 · 눌러서 고르세요`}
      </p>
      <ul aria-label="종목 후보" className="max-h-72 overflow-y-auto divide-y divide-hairline-soft">
        {search.items.map((item) => (
          <li key={item.stock_code}>
            <button
              type="button"
              disabled={item.tracked}
              onClick={() => onPick(item)}
              className="w-full min-h-11 sm:min-h-9 px-3 py-1.5 flex items-center gap-2 text-left cursor-pointer hover:bg-surface-soft disabled:cursor-not-allowed disabled:hover:bg-transparent outline-none focus-visible:bg-surface-soft"
            >
              <span className={`min-w-0 flex-1 truncate text-sm ${item.tracked ? 'text-muted' : 'text-ink'}`}>{item.stock_name}</span>
              <span className="shrink-0 font-mono text-xs text-muted">{item.stock_code}</span>
              <span className="shrink-0 w-16 text-right text-[11px] text-muted">{item.tracked ? '추가됨' : item.market}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};
