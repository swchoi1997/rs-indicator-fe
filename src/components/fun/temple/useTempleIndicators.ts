// 지표 회랑 데이터 (TODO 101 C1): 메뉴 트리로 판 목록을 만들고, 판마다 첫 화면과 같은 API 를 한꺼번에(병렬) 받는다.
// 판마다 불러오는 중 / 오류 / 데이터 없음 / 값. 탭이 보이는 동안 10분마다 다시 받음 (실패하면 전에 받은 값을 그대로 둠).
import { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import {
  getIndexCandles,
  getInvestorDailyNet,
  getInvestorNet,
  getInvestorNetCumulative,
  getMacroIndicators,
  getMacroSeriesGroup,
  getPolicyRates,
} from '../../../api/client';
import { getMenuTree } from '../../../api/menu';
import { MACRO_SYMBOLS } from '../../home/homeModel';
import {
  GROUP_MONTHS,
  RECENT_DAYS,
  buildPanelList,
  flowCumView,
  flowHistoryView,
  flowTodayView,
  groupView,
  indexView,
  macroView,
  policyView,
  type PanelSpec,
  type PanelState,
} from './templeIndicators';

export const INDICATOR_REFRESH_MS = 10 * 60 * 1000;

export interface TempleIndicators {
  /** 'loading': 메뉴를 받는 중, 'error': 메뉴를 못 받음 (판 목록 없음) */
  list: 'loading' | 'ok' | 'error';
  panels: PanelSpec[];
  /** 판 key → 상태 (바뀐 판만 새 객체) */
  states: Record<string, PanelState>;
}

const UNIT_OF: Record<string, string> = Object.fromEntries(MACRO_SYMBOLS.map((m) => [m.symbol, m.unit === '%' ? '%p' : m.unit]));

/** 판 하나 받기 (API 는 첫 화면과 같은 함수) */
async function loadPanel(p: PanelSpec, today: string): Promise<PanelState> {
  const recent = dayjs().subtract(RECENT_DAYS, 'day').format('YYYYMMDD');
  switch (p.kind) {
    case 'macro':
      return macroView(await getMacroIndicators(recent, today, p.symbol, 'D'), p.symbol, UNIT_OF[p.symbol] ?? '');
    case 'index':
      return indexView(await getIndexCandles(recent, today, p.symbol, 'D'), p.symbol);
    case 'policy':
      return policyView(await getPolicyRates(recent, today));
    case 'group':
      return groupView(await getMacroSeriesGroup(p.symbol, dayjs().subtract(GROUP_MONTHS, 'month').format('YYYYMMDD'), today), p.symbol);
    case 'flowCum':
      // 첫 화면 '외국인 2년 누적' 과 같은 범위
      return flowCumView(await getInvestorNetCumulative(dayjs().subtract(2, 'year').format('YYYYMMDD'), today, 'KOSPI'));
    case 'flowToday':
      return flowTodayView(await getInvestorDailyNet('KOSPI'));
    case 'flowHistory':
      return flowHistoryView(await getInvestorNet(recent, today, 'KOSPI', 'ALL', 'D'));
  }
}

/** enabled: 사원 안에 들어와 있을 때만 받음 */
export function useTempleIndicators(enabled: boolean): TempleIndicators {
  const [list, setList] = useState<TempleIndicators['list']>('loading');
  const [panels, setPanels] = useState<PanelSpec[]>([]);
  const [states, setStates] = useState<Record<string, PanelState>>({});
  const [tick, setTick] = useState(0);

  // 판 목록 (메뉴 트리, 한 번)
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    getMenuTree()
      .then((tree) => {
        if (cancelled) return;
        const { panels: next, dropped } = buildPanelList(tree);
        if (dropped.length > 0) console.info(`지표 회랑: 판 자리(${next.length})보다 지표가 많아 ${dropped.map((d) => d.title).join(', ')} 은(는) 걸지 않았습니다.`);
        setPanels(next);
        setStates(Object.fromEntries(next.map((p) => [p.key, { status: 'loading' } as PanelState])));
        setList('ok');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        console.error('지표 회랑: 메뉴를 불러오지 못했습니다:', err);
        setList('error');
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  // 10분마다 (탭이 보일 때만). 숨어 있다가 돌아왔을 때 10분이 지났으면 바로
  useEffect(() => {
    if (!enabled) return;
    let last = Date.now();
    const bump = () => {
      last = Date.now();
      setTick((t) => t + 1);
    };
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') bump();
    }, INDICATOR_REFRESH_MS);
    const onVis = () => {
      if (document.visibilityState === 'visible' && Date.now() - last >= INDICATOR_REFRESH_MS) bump();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [enabled]);

  // 판 값: 모든 판을 한꺼번에, 판마다 따로 결과를 넣음
  useEffect(() => {
    if (!enabled || panels.length === 0) return;
    let cancelled = false;
    const today = dayjs().format('YYYYMMDD');
    void Promise.all(
      panels.map(async (p): Promise<[string, PanelState | null]> => {
        try {
          return [p.key, await loadPanel(p, today)];
        } catch (err) {
          console.error(`지표 회랑: ${p.title} 을(를) 불러오지 못했습니다:`, err);
          return [p.key, null];
        }
      }),
    ).then((results) => {
      if (cancelled) return;
      setStates((prev) => {
        const next = { ...prev };
        for (const [key, st] of results) {
          // 실패: 전에 받은 값이 있으면 그대로 (다음 갱신에서 다시), 없으면 오류
          // 내용이 같으면 전 객체를 그대로 (판을 다시 그리지 않게)
          if (st) {
            if (JSON.stringify(st) !== JSON.stringify(prev[key])) next[key] = st;
          } else if (prev[key]?.status !== 'ok') next[key] = { status: 'error' };
        }
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, panels, tick]);

  return { list, panels, states };
}
