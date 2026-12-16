// 팻말 아래 가격 받기 (TODO 104): 탭이 보이고 카메라 40 m 안에 팻말이 있을 때만, 1분마다 (새 팻말은 바로).
// 받은 값은 장면의 팻말 그림에 넣고, 실패하면 마지막 값을 그대로 둠.
import { useEffect, type RefObject } from 'react';
import { getUsQuotes } from '../../../api/client';
import type { PicketPrice } from './templeAnt';
import type { TempleScene } from './TempleScene';
import {
  QUOTE_FETCH_START,
  QUOTE_TICK_MS,
  countMissing,
  mergeQuotes,
  quoteFetchDue,
  quoteFetchStarted,
  quoteSymbols,
  type QuoteFetchState,
} from './templeSignPrices';

/** entryKey: 입장마다 바뀌는 값 (null 이면 로비: 받지 않음) */
export function useTempleSignPrices(sceneRef: RefObject<TempleScene | null>, entryKey: number | null) {
  useEffect(() => {
    if (entryKey === null) return;
    let cancelled = false;
    let inflight: AbortController | null = null;
    let state: QuoteFetchState = QUOTE_FETCH_START;
    let prices: ReadonlyMap<string, PicketPrice> = new Map();
    let shownOn: TempleScene | null = null;

    const tick = () => {
      const scene = sceneRef.current;
      if (!scene) return;
      // 장면이 새로 만들어졌으면 갖고 있는 값부터 넣음
      if (shownOn !== scene) {
        shownOn = scene;
        scene.setSignPrices(prices);
      }
      if (document.hidden || inflight) return;
      const wanted = quoteSymbols(scene.signsInRange());
      const now = Date.now();
      const reason = quoteFetchDue(state, wanted, now);
      if (!reason) return;
      state = quoteFetchStarted(state, wanted, now, reason);
      const ctrl = new AbortController();
      inflight = ctrl;
      getUsQuotes(wanted, ctrl.signal)
        .then((quotes) => {
          if (cancelled) return;
          state = { ...state, missing: countMissing(wanted, quotes) };
          const next = mergeQuotes(prices, quotes);
          if (next !== prices) {
            prices = next;
            sceneRef.current?.setSignPrices(prices);
          }
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          // 팻말에는 마지막 값이 그대로 남음 (1분 뒤 다시 받음)
          console.error('팻말 가격을 불러오지 못했습니다:', err);
        })
        .finally(() => {
          if (inflight === ctrl) inflight = null;
        });
    };

    tick();
    const id = window.setInterval(tick, QUOTE_TICK_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
      inflight?.abort();
    };
  }, [sceneRef, entryKey]);
}
