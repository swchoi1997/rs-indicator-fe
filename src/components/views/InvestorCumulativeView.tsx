import React, { useState, useEffect, useMemo } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import type { TooltipContentProps } from 'recharts';
import { getInvestorNetCumulative } from '../../api/client';
import type { InvestorNetCumulativeItem, ThemeMode } from '../../types';
import { formatYAxisCurrency, formatTooltipCurrency } from '../../utils/formatters';
import {
  INVESTOR_FLOW_SUBJECTS,
  CUMULATIVE_MA_PERIOD,
  CHART_GRID,
  type InvestorFlowSubject,
  type InvestorFlowSubjectKey,
} from '../../constants/investor';
import { useIsMobile } from '../../hooks/useIsMobile';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { EmptyState } from '../common/EmptyState';
import { PillSwitch } from '../common/MarketToggle';
import { SubjectToggleChips } from '../common/SubjectToggleChips';
import { CUM_MARKETS, rowsOfMarket, type CumMarket } from './investorCumulativeModel';

interface InvestorCumulativeViewProps {
  initialMarket: CumMarket;
  startDate: string;
  endDate: string;
  theme: ThemeMode;
  refreshKey?: number;
}

type ChartRow = InvestorNetCumulativeItem & Partial<Record<`${InvestorFlowSubjectKey}_ma`, number | null>>;

const maKey = (s: InvestorFlowSubject) => `${s.key}_ma` as const;

// YYYYMMDD → YY.MM.DD
const formatWeekLabel = (dt: string) =>
  dt.length === 8 ? `${dt.slice(2, 4)}.${dt.slice(4, 6)}.${dt.slice(6)}` : dt;

const signColorClass = (val: number) =>
  val >= 0 ? 'text-red-600 dark:text-red-400' : 'text-blue-600 dark:text-blue-400';

const CHART_HEIGHT = 'h-[280px] sm:h-[360px] lg:h-[max(320px,calc(100dvh-500px))]';

/** 받은 값과 그 값의 시장: 버튼을 바꾼 직후에도 차트와 설명이 어긋나지 않게 함께 둠 */
interface Loaded {
  market: CumMarket;
  rows: InvestorNetCumulativeItem[];
}
const NO_ROWS: InvestorNetCumulativeItem[] = [];

export const InvestorCumulativeView: React.FC<InvestorCumulativeViewProps> = ({
  initialMarket,
  startDate,
  endDate,
  theme,
  refreshKey,
}) => {
  const isMobile = useIsMobile();
  const [market, setMarket] = useState<CumMarket>(initialMarket);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showMA, setShowMA] = useState(true);
  const [visibleKeys, setVisibleKeys] = useState<Set<InvestorFlowSubjectKey>>(
    () => new Set(INVESTOR_FLOW_SUBJECTS.map((s) => s.key))
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    getInvestorNetCumulative(startDate, endDate, market, 'W')
      .then((res) => {
        if (!cancelled) {
          setLoaded({ market, rows: rowsOfMarket(res || [], market) });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('Failed to load cumulative investor data:', err);
          setLoaded(null);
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
  }, [startDate, endDate, refreshKey, market]);

  const data = loaded?.rows ?? NO_ROWS;

  // 주체별 누적값의 4주 이동평균
  const chartData = useMemo<ChartRow[]>(
    () =>
      data.map((row, idx) => {
        const next: ChartRow = { ...row };
        INVESTOR_FLOW_SUBJECTS.forEach((s) => {
          if (idx < CUMULATIVE_MA_PERIOD - 1) {
            next[maKey(s)] = null;
            return;
          }
          const span = data.slice(idx - CUMULATIVE_MA_PERIOD + 1, idx + 1);
          const sum = span.reduce((acc, cur) => acc + (cur[s.cumKey] ?? 0), 0);
          next[maKey(s)] = Math.round(sum / CUMULATIVE_MA_PERIOD);
        });
        return next;
      }),
    [data]
  );

  const toggleSubject = (key: InvestorFlowSubjectKey) => {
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

  const latest = chartData.length > 0 ? chartData[chartData.length - 1] : null;
  const marketName = CUM_MARKETS.find(([code]) => code === loaded?.market)?.[1];
  const colorOf = (s: InvestorFlowSubject) => (theme === 'light' ? s.color.light : s.color.dark);
  const visibleSubjects = INVESTOR_FLOW_SUBJECTS.filter((s) => visibleKeys.has(s.key));
  const axisTick = {
    fill: theme === 'light' ? '#737373' : '#a3a3a3',
    fontSize: isMobile ? 10 : 12,
    fontFamily: 'JetBrains Mono, monospace',
  };

  const renderTooltip = ({ active, payload, label }: TooltipContentProps) => {
    if (!active || !payload || payload.length === 0) return null;
    const row: ChartRow = payload[0].payload;
    return (
      <div className="bg-surface border border-hairline rounded-input px-3 py-2 text-xs font-mono space-y-1 min-w-[180px]">
        <div className="font-bold text-ink">{formatWeekLabel(String(label ?? row.dt))} 주</div>
        {visibleSubjects.map((s) => (
          <div key={s.key} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-muted">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: colorOf(s) }} />
              {s.label}
            </span>
            <span className={`num font-bold ${signColorClass(row[s.cumKey])}`}>
              {formatTooltipCurrency(row[s.cumKey])}
            </span>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="bg-surface rounded-panel p-3 sm:p-5 border border-hairline space-y-3">
        {/* 주체 토글 칩 (클릭 시 표시/숨김) + 이평선 토글 + 시장 (모바일은 시장이 위) */}
        <div className="flex flex-col-reverse lg:flex-row lg:items-center gap-2">
          <div className="flex flex-1 min-w-0 items-center justify-between lg:justify-start gap-2">
            <SubjectToggleChips
              items={INVESTOR_FLOW_SUBJECTS.map((s) => ({
                key: s.key,
                label: s.label,
                color: colorOf(s),
                isOn: visibleKeys.has(s.key),
              }))}
              onToggle={(key) => toggleSubject(key as InvestorFlowSubjectKey)}
            />
            <button
              type="button"
              onClick={() => setShowMA((v) => !v)}
              aria-pressed={showMA}
              className={`h-9 sm:h-7 px-2 sm:px-2.5 shrink-0 flex items-center gap-1 sm:gap-1.5 rounded-pill border text-[11px] sm:text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                showMA
                  ? 'border-ink text-ink bg-surface-soft'
                  : 'border-hairline text-muted hover:text-ink'
              }`}
            >
              <span className="w-3 border-t-2 border-dashed border-current" />
              4주 이평
            </button>
          </div>
          <div className="flex shrink-0">
            <PillSwitch label="시장" options={CUM_MARKETS} value={market} onChange={setMarket} className="w-full h-[50px] sm:w-auto sm:h-8 [&>button]:flex-1 sm:[&>button]:flex-none" />
          </div>
        </div>

        {/* 차트: 하단 데이터 박스까지 한 화면 안에 들어오도록 뷰포트 높이 기준.
            다시 불러오는 동안에는 전에 받은 차트를 흐리게 두어 화면이 튀지 않게 함 */}
        {latest ? (
          <div aria-busy={loading} className={`${CHART_HEIGHT} transition-opacity ${loading ? 'opacity-40' : ''}`}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 8, right: 28, left: 0, bottom: 0 }}>
                <CartesianGrid
                  strokeDasharray={CHART_GRID.dash}
                  stroke={theme === 'light' ? CHART_GRID.light : CHART_GRID.dark}
                />
                <XAxis
                  dataKey="dt"
                  tickFormatter={formatWeekLabel}
                  minTickGap={isMobile ? 16 : 32}
                  stroke={theme === 'light' ? 'var(--text-muted)' : 'var(--text-subtle)'}
                  tick={axisTick}
                />
                <YAxis
                  width={isMobile ? 60 : 68}
                  tickMargin={6}
                  stroke={theme === 'light' ? 'var(--text-muted)' : 'var(--text-subtle)'}
                  tick={axisTick}
                  tickFormatter={formatYAxisCurrency}
                />
                <Tooltip cursor={false} content={renderTooltip} />
                <ReferenceLine
                  y={0}
                  stroke={theme === 'light' ? 'var(--border-hairline)' : '#333333'}
                  strokeDasharray="3 3"
                />
                {visibleSubjects.map((s) => (
                  <Line
                    key={s.cumKey}
                    type="linear"
                    dataKey={s.cumKey}
                    name={s.label}
                    stroke={colorOf(s)}
                    strokeWidth={isMobile ? 1.6 : 2.2}
                    dot={false}
                  />
                ))}
                {showMA &&
                  visibleSubjects.map((s) => (
                    <Line
                      key={maKey(s)}
                      type="linear"
                      dataKey={maKey(s)}
                      name={`${s.label} 4주 이평`}
                      stroke={colorOf(s)}
                      strokeWidth={isMobile ? 1 : 1.4}
                      strokeDasharray="4 4"
                      strokeOpacity={0.75}
                      dot={false}
                      activeDot={false}
                    />
                  ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className={`${CHART_HEIGHT} flex items-center justify-center`}>
            {loading ? (
              <LoadingSpinner message="누적 수급 데이터를 불러오는 중입니다..." />
            ) : error ? (
              <EmptyState title="누적 수급 데이터를 불러오지 못했습니다." description={error} />
            ) : (
              <EmptyState title="조회된 누적 수급 데이터가 없습니다." />
            )}
          </div>
        )}
      </div>

      {/* 최근주 기준 주체별 데이터 */}
      {latest && (
        <div className={`bg-surface rounded-panel px-3 py-3 sm:px-5 sm:py-4 border border-hairline space-y-2 transition-opacity ${loading ? 'opacity-40' : ''}`}>
          <p className="text-[11px] sm:text-xs font-mono text-muted truncate">
            {marketName} · 주봉 · {formatWeekLabel(chartData[0].dt)} ~ {formatWeekLabel(latest.dt)} 누적
          </p>
          <table className="w-full text-xs font-mono">
            <thead>
              <tr className="text-muted border-b border-hairline">
                <th className="py-1.5 text-left font-medium">주체</th>
                <th className="py-1.5 text-right font-medium">기간 누적</th>
                <th className="py-1.5 text-right font-medium">최근주 순매수</th>
                <th className="py-1.5 text-right font-medium hidden sm:table-cell">4주 이평</th>
              </tr>
            </thead>
            <tbody>
              {INVESTOR_FLOW_SUBJECTS.map((s) => {
                const cum = latest[s.cumKey];
                const net = latest[s.netKey];
                const ma = latest[maKey(s)];
                return (
                  <tr
                    key={s.key}
                    className={`border-b border-hairline-soft last:border-b-0 ${visibleKeys.has(s.key) ? '' : 'opacity-45'}`}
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
                    <td className={`py-1.5 text-right num whitespace-nowrap ${signColorClass(net)}`}>
                      {net >= 0 ? '+' : ''}
                      {formatTooltipCurrency(net)}
                    </td>
                    <td className="py-1.5 text-right num text-muted whitespace-nowrap hidden sm:table-cell">
                      {ma == null ? '-' : formatTooltipCurrency(ma)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
