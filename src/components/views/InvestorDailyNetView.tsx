import React, { useState, useEffect, useRef } from 'react';
import dayjs from 'dayjs';
import { getInvestorDailyNet } from '../../api/client';
import type { InvestorDailyNetItem, InvestorDailyNetResponse, ThemeMode } from '../../types';
import { formatTooltipCurrency } from '../../utils/formatters';
import { isLivePollingWindow, LIVE_POLL_INTERVAL_MS } from '../../utils/intradayPolling';
import { INVESTOR_FLOW_SUBJECTS, type InvestorFlowSubject } from '../../constants/investor';
import {
  InvestorDailyNetChart,
  INDEX_KEY,
  formatIndexValue,
  indexLineColor,
  marketIndexLabel,
  signColorClass,
  sliceToLastSync,
  subjectColor,
  toHHmm,
  type SeriesKey,
} from './InvestorDailyNetChart';
import { useIsMobile } from '../../hooks/useIsMobile';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { EmptyState } from '../common/EmptyState';
import { SubjectToggleChips } from '../common/SubjectToggleChips';
import { MarketToggle, type MarketCode } from '../common/MarketToggle';

interface InvestorDailyNetViewProps {
  /** 처음 고를 시장 (주소의 symbol, TODO 125) */
  initialMarket: MarketCode;
  theme: ThemeMode;
  refreshKey?: number;
  // 조회 날짜 (YYYY-MM-DD) — 상단 제목 줄에서 선택
  intradayDate: string;
  onIntradayDateChange: (val: string) => void;
}

interface DailyNetMeta {
  dt: string;
  lastSyncAt?: string;
  indexPrevClose?: number | null;
}

// YYYYMMDD → YY.MM.DD
const formatDtLabel = (dt: string) =>
  dt.length === 8 ? `${dt.slice(2, 4)}.${dt.slice(4, 6)}.${dt.slice(6)}` : dt;

const toMeta = (res: InvestorDailyNetResponse): DailyNetMeta => ({
  dt: res.dt,
  lastSyncAt: res.last_sync_at,
  indexPrevClose: res.index_prev_close,
});

export const InvestorDailyNetView: React.FC<InvestorDailyNetViewProps> = ({
  initialMarket,
  theme,
  refreshKey,
  intradayDate,
  onIntradayDateChange: setIntradayDate,
}) => {
  const isMobile = useIsMobile();
  const [data, setData] = useState<InvestorDailyNetItem[]>([]);
  const [meta, setMeta] = useState<DailyNetMeta | null>(null);
  const [market, setMarket] = useState<MarketCode>(initialMarket);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [visibleKeys, setVisibleKeys] = useState<Set<SeriesKey>>(
    () => new Set<SeriesKey>([...INVESTOR_FLOW_SUBJECTS.map((s) => s.key), INDEX_KEY])
  );
  const isInternalDateSyncRef = useRef(false);

  // 안내 알림 배너 5초 후 자동 소멸 타이머
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => {
      setNotice(null);
    }, 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  // 데이터 패칭 (시장/날짜/수동 새로고침 시, 취소 토큰 포함)
  useEffect(() => {
    if (isInternalDateSyncRef.current) {
      isInternalDateSyncRef.current = false;
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setRefreshFailed(false);

    const apiDt = intradayDate ? intradayDate.replace(/-/g, '') : undefined;
    getInvestorDailyNet(market, apiDt)
      .then((res) => {
        if (cancelled) return;
        setData(sliceToLastSync(res));
        setMeta(toMeta(res));

        // 백엔드가 직전 거래일로 이동한 경우 날짜 입력값만 동기화 (재조회 없음)
        if (res.dt) {
          const formatted = `${res.dt.slice(0, 4)}-${res.dt.slice(4, 6)}-${res.dt.slice(6, 8)}`;
          if (formatted !== intradayDate) {
            isInternalDateSyncRef.current = true;
            setIntradayDate(formatted);
          }
        }

        setNotice(res.message || null);
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('Failed to load intraday investor net data:', err);
          setData([]);
          setMeta(null);
          setError(err instanceof Error ? err.message : String(err));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [market, intradayDate, refreshKey]);

  // 실시간 자동 갱신: 평일 장중(08:00~20:10)에 오늘 데이터를 볼 때만 1분 간격 조용히 재조회
  const liveDt = meta?.dt;
  useEffect(() => {
    if (!isLivePollingWindow(dayjs(), liveDt)) return;

    let cancelled = false;
    const tick = () => {
      if (document.hidden || !isLivePollingWindow(dayjs(), liveDt)) return;
      getInvestorDailyNet(market, liveDt)
        .then((res) => {
          if (cancelled) return;
          setData(sliceToLastSync(res));
          setMeta(toMeta(res));
          setRefreshFailed(false);
        })
        .catch((err) => {
          if (cancelled) return;
          console.error('Failed to refresh intraday investor net data:', err);
          setRefreshFailed(true);
        });
    };

    const timer = setInterval(tick, LIVE_POLL_INTERVAL_MS);
    const handleVisibility = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [market, liveDt]);

  const toggleSeries = (key: SeriesKey) => {
    setVisibleKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        // 마지막 하나는 끄지 않음 (빈 차트 방지)
        if (next.size > 1) next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const colorOf = (s: InvestorFlowSubject) => subjectColor(s, theme);
  const indexColor = indexLineColor(theme);
  const indexLabel = marketIndexLabel(market);
  const hasIndex = data.some((item) => item.index_close != null);
  const showIndex = hasIndex && visibleKeys.has(INDEX_KEY);
  const isLive = isLivePollingWindow(dayjs(), meta?.dt);

  const latest = data.length > 0 ? data[data.length - 1] : null;
  const prev = data.length > 1 ? data[data.length - 2] : null;
  const latestIndex = [...data].reverse().find((item) => item.index_close != null)?.index_close ?? null;
  const indexPrevClose = meta?.indexPrevClose ?? null;

  const chipItems = [
    ...INVESTOR_FLOW_SUBJECTS.map((s) => ({
      key: s.key,
      label: s.label,
      color: colorOf(s),
      isOn: visibleKeys.has(s.key),
    })),
    ...(hasIndex
      ? [{ key: INDEX_KEY, label: indexLabel, color: indexColor, isOn: visibleKeys.has(INDEX_KEY) }]
      : []),
  ];

  const renderChartBody = () => {
    if (loading) {
      return <LoadingSpinner message="1일 장중 수급 데이터를 불러오는 중입니다..." />;
    }
    if (error) {
      return <EmptyState title="장중 수급 데이터를 불러오지 못했습니다." description={error} />;
    }
    if (data.length === 0) {
      return (
        <EmptyState
          title="조회된 1일 누적 수급 데이터가 없습니다."
          description="평일 (08:00~20:00) 장중 5분 간격 자동 집계"
        />
      );
    }
    return (
      <InvestorDailyNetChart
        data={data}
        theme={theme}
        market={market}
        visibleKeys={visibleKeys}
        isMobile={isMobile}
      />
    );
  };

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="bg-surface rounded-panel p-3 sm:p-5 border border-hairline space-y-3">
        {/* 토글 칩 + 시장 선택 (모바일은 선택 컨트롤이 위) */}
        <div className="flex flex-col-reverse lg:flex-row lg:items-center lg:justify-between gap-2">
          <SubjectToggleChips items={chipItems} onToggle={(key) => toggleSeries(key as SeriesKey)} />

          {/* 날짜는 상단 제목 줄에서 선택 */}
          <div className="flex items-center gap-2 shrink-0">
            <MarketToggle value={market} onChange={setMarket} />
          </div>
        </div>

        {/* 안내 알림 배너 */}
        {notice && (
          <div className="flex items-center justify-between gap-2 py-1.5 px-3 block-cream border border-hairline rounded-input text-xs font-medium text-ink">
            <span className="min-w-0">{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="hover:opacity-70 text-xs font-bold px-1.5 py-0.5 rounded cursor-pointer shrink-0"
              aria-label="알림 닫기"
            >
              ✕
            </button>
          </div>
        )}

        {renderChartBody()}
      </div>

      {/* 최신 슬롯 기준 주체별 데이터 + 지수 */}
      {!loading && !error && latest && meta && (
        <div className="bg-surface rounded-panel px-3 py-3 sm:px-5 sm:py-4 border border-hairline space-y-2">
          <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs font-mono text-muted">
            <p className="truncate">
              {market} · {formatDtLabel(meta.dt)} · 마지막 수집 {toHHmm(meta.lastSyncAt) || '-'}
            </p>
            {refreshFailed ? (
              <span className="shrink-0 text-red-600 dark:text-red-400">갱신 실패 · 재시도 중</span>
            ) : isLive ? (
              <span className="shrink-0 flex items-center gap-1.5 text-ink">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                1분마다 자동 갱신
              </span>
            ) : null}
          </div>
          <table className="w-full text-xs font-mono">
            <thead>
              <tr className="text-muted border-b border-hairline">
                <th className="py-1.5 text-left font-medium">구분</th>
                <th className="py-1.5 text-right font-medium">장중 누적</th>
                <th className="py-1.5 text-right font-medium">직전 5분 대비</th>
              </tr>
            </thead>
            <tbody>
              {INVESTOR_FLOW_SUBJECTS.map((s) => {
                const cum = latest[s.netKey];
                const diff = prev ? cum - prev[s.netKey] : 0;
                return (
                  <tr
                    key={s.key}
                    className={`border-b border-hairline-soft ${visibleKeys.has(s.key) ? '' : 'opacity-45'}`}
                  >
                    <td className="py-1.5">
                      <span className="flex items-center gap-1.5 font-sans font-medium text-ink whitespace-nowrap">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: colorOf(s) }} />
                        {s.label}
                      </span>
                    </td>
                    <td className={`py-1.5 text-right num font-bold whitespace-nowrap ${signColorClass(cum)}`}>
                      {formatTooltipCurrency(cum)}
                    </td>
                    <td className={`py-1.5 text-right num whitespace-nowrap ${signColorClass(diff)}`}>
                      {diff >= 0 ? '+' : ''}
                      {formatTooltipCurrency(diff)}
                    </td>
                  </tr>
                );
              })}
              <tr className={showIndex || !hasIndex ? '' : 'opacity-45'}>
                <td className="py-1.5">
                  <span className="flex items-center gap-1.5 font-sans font-medium text-ink whitespace-nowrap">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: indexColor }} />
                    {indexLabel} 지수
                  </span>
                </td>
                {latestIndex == null ? (
                  <td colSpan={2} className="py-1.5 text-right text-muted font-sans">
                    이 날짜의 장중 지수 기록이 없습니다
                  </td>
                ) : (
                  <>
                    <td className="py-1.5 text-right num font-bold text-ink whitespace-nowrap">
                      {formatIndexValue(latestIndex)}
                    </td>
                    {indexPrevClose ? (
                      <td
                        className={`py-1.5 text-right num whitespace-nowrap ${signColorClass(latestIndex - indexPrevClose)}`}
                        title="전일 종가 대비"
                      >
                        <span className="text-muted mr-1 font-sans">전일비</span>
                        {latestIndex - indexPrevClose >= 0 ? '+' : ''}
                        {formatIndexValue(latestIndex - indexPrevClose)} (
                        {(((latestIndex - indexPrevClose) / indexPrevClose) * 100).toFixed(2)}%)
                      </td>
                    ) : (
                      <td className="py-1.5 text-right text-muted">-</td>
                    )}
                  </>
                )}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
