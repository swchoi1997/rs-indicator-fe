import { useEffect, useMemo, useState } from 'react';
import { ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine, ResponsiveContainer } from 'recharts';
import type { TooltipContentProps } from 'recharts';
import { getStockDailyTrends } from '../../api/client';
import type { StockDailyTrend, ThemeMode } from '../../types';
import { CHART_GRID } from '../../constants/investor';
import { formatDateShort, formatTableDate } from '../../utils/formatters';
import { useIsMobile } from '../../hooks/useIsMobile';
import { EmptyState } from '../common/EmptyState';
import { TREND_TABS, formatCompactKo, formatTrendValue, latestTrendRows, tabHasData, type TrendTabKey } from './stockTrends';

const TABLE_DAYS = 20;

interface StockDailyTrendsProps {
  stockCode: string;
  // 차트 상단 조회 구간 (YYYYMMDD)
  startDate: string;
  endDate: string;
  theme: ThemeMode;
  refreshKey?: number;
}

// 국내 관심 종목 차트 아래: 토스 투자자·프로그램·공매도·신용·대차 일별 데이터 (막대 차트 + 최근 20일 표)
export function StockDailyTrends({ stockCode, startDate, endDate, theme, refreshKey = 0 }: StockDailyTrendsProps) {
  const [tabKey, setTabKey] = useState<TrendTabKey>('investor');
  const [rows, setRows] = useState<StockDailyTrend[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const isMobile = useIsMobile();

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getStockDailyTrends(stockCode, startDate, endDate)
      .then((data) => {
        if (cancelled) return;
        setRows(data || []);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Failed to load stock daily trends:', err);
        setRows([]);
        setError('투자자·공매도 데이터를 불러오지 못했습니다.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [stockCode, startDate, endDate, refreshKey]);

  const tab = TREND_TABS.find((t) => t.key === tabKey) ?? TREND_TABS[0];
  const tableRows = useMemo(() => latestTrendRows(rows, TABLE_DAYS), [rows]);
  const hasData = tabHasData(rows, tab);
  const isLight = theme === 'light';
  const axisColor = isLight ? 'var(--text-muted)' : 'var(--text-subtle)';
  const colorOf = (c: { light: string; dark: string }) => (isLight ? c.light : c.dark);

  const renderTooltip = ({ active, payload }: TooltipContentProps) => {
    if (!active || !payload || payload.length === 0) return null;
    const row: StockDailyTrend = payload[0].payload;
    return (
      <div className="bg-surface border border-hairline rounded-input px-3 py-2 text-xs font-mono space-y-1 min-w-[170px]">
        <div className="font-bold text-ink">{formatTableDate(row.date)}</div>
        {tab.chart.map((s) => (
          <div key={s.key} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-muted">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: colorOf(s.color) }} />
              {s.label}
            </span>
            <span className="num font-bold text-ink">{formatTrendValue(row[s.key], s.kind)}</span>
          </div>
        ))}
      </div>
    );
  };

  return (
    <section className="pt-3 sm:pt-4 border-t border-hairline space-y-3" aria-label="투자자·공매도·신용 일별 데이터">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink">투자자 · 공매도 · 신용</h3>
        <div role="tablist" aria-label="데이터 종류" className="grid grid-cols-5 sm:flex items-center bg-surface-soft p-0.5 rounded-pill border border-hairline">
          {TREND_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={t.key === tab.key}
              onClick={() => setTabKey(t.key)}
              className={`h-10 sm:h-7 px-2 sm:px-3 rounded-pill text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                t.key === tab.key ? 'bg-primary text-on-primary' : 'text-muted hover:text-ink'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
        {tab.chart.map((s) => (
          <span key={s.key} className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: colorOf(s.color) }} />
            <span className="text-ink">{s.label}</span>
          </span>
        ))}
        <span>{tab.note}</span>
      </div>

      {loading && rows.length === 0 ? (
        <div className="h-[220px] sm:h-[260px] flex items-center justify-center text-xs text-muted">불러오는 중...</div>
      ) : error ? (
        <div className="rounded-input border border-hairline border-rose-500/20 p-4 text-center text-sm font-bold text-rose-500">{error}</div>
      ) : !hasData ? (
        <EmptyState className="py-10" description="토스에서 수집한 값이 아직 없습니다" />
      ) : (
        <>
          <div className="h-[220px] sm:h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="15%">
                <CartesianGrid strokeDasharray={CHART_GRID.dash} stroke={isLight ? CHART_GRID.light : CHART_GRID.dark} vertical={false} />
                <XAxis
                  dataKey="date"
                  tickFormatter={formatDateShort}
                  minTickGap={isMobile ? 24 : 40}
                  stroke={axisColor}
                  tick={{ fontSize: 11 }}
                  tickLine={false}
                />
                <YAxis
                  width={isMobile ? 48 : 60}
                  tickFormatter={formatCompactKo}
                  stroke={axisColor}
                  tick={{ fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  domain={tab.chartType === 'line' ? ['auto', 'auto'] : undefined}
                />
                <Tooltip
                  cursor={tab.chartType === 'line' ? { stroke: axisColor, strokeDasharray: '3 3' } : { fill: isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)' }}
                  content={renderTooltip}
                />
                {tab.chartType === 'bar' && <ReferenceLine y={0} stroke={axisColor} strokeOpacity={0.5} />}
                {tab.chart.map((s) =>
                  tab.chartType === 'line' ? (
                    <Line
                      key={s.key}
                      type="linear"
                      dataKey={s.key}
                      name={s.label}
                      stroke={colorOf(s.color)}
                      strokeWidth={2}
                      dot={false}
                      connectNulls
                      isAnimationActive={false}
                    />
                  ) : (
                    <Bar key={s.key} dataKey={s.key} name={s.label} fill={colorOf(s.color)} maxBarSize={18} isAnimationActive={false} />
                  )
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="overflow-x-auto -mx-3 sm:mx-0 px-3 sm:px-0">
            <table className="w-full text-xs font-mono num border-collapse min-w-max">
              <caption className="sr-only">최근 {TABLE_DAYS}일 {tab.label} 데이터</caption>
              <thead>
                <tr className="text-muted border-b border-hairline">
                  <th scope="col" className="text-left font-medium py-2 pr-3 sticky left-0 bg-surface">날짜</th>
                  {tab.columns.map((c) => (
                    <th key={c.key} scope="col" className="text-right font-medium py-2 px-2 whitespace-nowrap">
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tableRows.map((r) => (
                  <tr key={r.date} className="border-b border-hairline-soft">
                    <td className="text-left py-1.5 pr-3 text-muted sticky left-0 bg-surface">{formatTableDate(r.date)}</td>
                    {tab.columns.map((c) => {
                      const v = r[c.key];
                      const tone =
                        c.kind === 'net' && v != null && v !== 0
                          ? v > 0
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-blue-600 dark:text-blue-400'
                          : v == null
                          ? 'text-subtle'
                          : 'text-ink';
                      return (
                        <td key={c.key} className={`text-right py-1.5 px-2 whitespace-nowrap ${tone}`}>
                          {formatTrendValue(v, c.kind)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
