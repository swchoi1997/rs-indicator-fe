// 주체별 순매수 (1일) 차트 본체 (TODO 069 에서 InvestorDailyNetView 에서 떼어 냄).
// 수급 화면과 주식 기도원 제단 화면(3D 안, 고정 크기로 그려 사진처럼 붙임)이 같은 차트를 쓴다.
import React, { useMemo } from 'react';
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
import dayjs from 'dayjs';
import type { InvestorDailyNetItem, InvestorDailyNetResponse, ThemeMode } from '../../types';
import { formatYAxisCurrency, formatTooltipCurrency } from '../../utils/formatters';
import {
  INVESTOR_FLOW_SUBJECTS,
  INDEX_LINE_COLOR,
  CHART_GRID,
  type InvestorFlowSubject,
  type InvestorFlowSubjectKey,
} from '../../constants/investor';
import type { MarketCode } from '../common/MarketToggle';

export type SeriesKey = InvestorFlowSubjectKey | 'index';

export const INDEX_KEY = 'index' as const;

// "YYYY-MM-DD HH:MM:SS" / ISO → "HH:MM"
export const toHHmm = (raw?: string) => {
  if (!raw) return '';
  const t = raw.includes(' ') ? raw.split(' ')[1] : raw.includes('T') ? raw.split('T')[1] : raw;
  return t.slice(0, 5);
};

export const formatIndexValue = (val: number) =>
  val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const formatIndexAxis = (val: number) =>
  Math.abs(val) >= 1000 ? Math.round(val).toLocaleString() : val.toFixed(1);

export const signColorClass = (val: number) =>
  val >= 0 ? 'text-red-600 dark:text-red-400' : 'text-blue-600 dark:text-blue-400';

export const subjectColor = (s: InvestorFlowSubject, theme: ThemeMode) =>
  theme === 'light' ? s.color.light : s.color.dark;

export const indexLineColor = (theme: ThemeMode) =>
  theme === 'light' ? INDEX_LINE_COLOR.light : INDEX_LINE_COLOR.dark;

// 오늘 조회 시 실제 수집된 마지막 시각(last_sync_at) 이후의 빈 슬롯 제거
export const sliceToLastSync = (res: InvestorDailyNetResponse): InvestorDailyNetItem[] => {
  const items = res.items || [];
  if (res.dt !== dayjs().format('YYYYMMDD') || !res.last_sync_at) return items;
  const lastSync = res.last_sync_at.trim();
  return items.filter((item) => (item.sync_at || '').trim() <= lastSync);
};

export const marketIndexLabel = (market: MarketCode) => (market === 'KOSPI' ? '코스피' : '코스닥');

interface InvestorDailyNetChartProps {
  data: InvestorDailyNetItem[];
  theme: ThemeMode;
  market: MarketCode;
  visibleKeys: ReadonlySet<SeriesKey>;
  isMobile: boolean;
  /** 고정 크기 (기도원 제단 화면용): 주면 반응형 상자·툴팁·애니메이션 없이 이 크기 그대로 그린다 */
  fixedSize?: { width: number; height: number };
}

export const InvestorDailyNetChart: React.FC<InvestorDailyNetChartProps> = ({
  data,
  theme,
  market,
  visibleKeys,
  isMobile,
  fixedSize,
}) => {
  // X축 눈금: 정시 (모바일은 2시간 간격)
  const hourTicks = useMemo(
    () =>
      data
        .map((item) => item.sync_at)
        .filter((raw) => {
          const t = toHHmm(raw);
          if (t.length < 5 || t.slice(3, 5) !== '00') return false;
          return isMobile ? parseInt(t.slice(0, 2), 10) % 2 === 0 : true;
        }),
    [data, isMobile]
  );

  const colorOf = (s: InvestorFlowSubject) => subjectColor(s, theme);
  const indexColor = indexLineColor(theme);
  const indexLabel = marketIndexLabel(market);
  const visibleSubjects = INVESTOR_FLOW_SUBJECTS.filter((s) => visibleKeys.has(s.key));
  const hasIndex = data.some((item) => item.index_close != null);
  const showIndex = hasIndex && visibleKeys.has(INDEX_KEY);
  const still = fixedSize !== undefined;

  const axisTick = {
    fill: theme === 'light' ? '#737373' : '#a3a3a3',
    fontSize: isMobile ? 10 : 12,
    fontFamily: 'JetBrains Mono, monospace',
  };

  const renderTooltip = ({ active, payload }: TooltipContentProps) => {
    if (!active || !payload || payload.length === 0) return null;
    const row: InvestorDailyNetItem = payload[0].payload;
    return (
      <div className="bg-surface border border-hairline rounded-input px-3 py-2 text-xs font-mono space-y-1 min-w-[180px]">
        <div className="font-bold text-ink">{toHHmm(row.sync_at)}</div>
        {visibleSubjects.map((s) => (
          <div key={s.key} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-muted">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: colorOf(s) }} />
              {s.label}
            </span>
            <span className={`num font-bold ${signColorClass(row[s.netKey])}`}>
              {formatTooltipCurrency(row[s.netKey])}
            </span>
          </div>
        ))}
        {showIndex && row.index_close != null && (
          <div className="flex items-center justify-between gap-3 pt-1 border-t border-hairline">
            <span className="flex items-center gap-1.5 text-muted">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: indexColor }} />
              {indexLabel}
            </span>
            <span className="num font-bold text-ink">{formatIndexValue(row.index_close)}</span>
          </div>
        )}
      </div>
    );
  };

  const chart = (
    <LineChart
      data={data}
      margin={{ top: 8, right: showIndex ? 0 : 28, left: 0, bottom: 0 }}
      {...(fixedSize ? { width: fixedSize.width, height: fixedSize.height } : {})}
    >
      <CartesianGrid
        strokeDasharray={CHART_GRID.dash}
        stroke={theme === 'light' ? CHART_GRID.light : CHART_GRID.dark}
      />
      <XAxis
        dataKey="sync_at"
        ticks={hourTicks}
        tickFormatter={toHHmm}
        stroke={theme === 'light' ? 'var(--text-muted)' : 'var(--text-subtle)'}
        tick={axisTick}
      />
      <YAxis
        yAxisId="flow"
        width={isMobile ? 60 : 68}
        tickMargin={6}
        stroke={theme === 'light' ? 'var(--text-muted)' : 'var(--text-subtle)'}
        tick={axisTick}
        tickFormatter={formatYAxisCurrency}
      />
      <YAxis
        yAxisId="index"
        orientation="right"
        hide={!showIndex}
        domain={['auto', 'auto']}
        width={isMobile ? 48 : 60}
        tickMargin={6}
        stroke={theme === 'light' ? 'var(--text-muted)' : 'var(--text-subtle)'}
        tick={axisTick}
        tickFormatter={formatIndexAxis}
      />
      {!still && <Tooltip cursor={false} content={renderTooltip} />}
      <ReferenceLine
        yAxisId="flow"
        y={0}
        stroke={theme === 'light' ? 'var(--border-hairline)' : '#333333'}
        strokeDasharray="3 3"
      />
      {visibleSubjects.map((s) => (
        <Line
          key={s.netKey}
          yAxisId="flow"
          type="linear"
          dataKey={s.netKey}
          name={s.label}
          stroke={colorOf(s)}
          strokeWidth={isMobile ? 1.6 : 2.2}
          dot={false}
          {...(still ? { isAnimationActive: false } : {})}
        />
      ))}
      {showIndex && (
        <Line
          yAxisId="index"
          type="linear"
          dataKey="index_close"
          name={indexLabel}
          stroke={indexColor}
          strokeWidth={isMobile ? 1.2 : 1.5}
          strokeOpacity={0.85}
          connectNulls={false}
          dot={false}
          {...(still ? { isAnimationActive: false } : {})}
        />
      )}
    </LineChart>
  );

  if (fixedSize) return chart;
  return (
    <div className="h-[280px] sm:h-[360px] lg:h-[max(320px,calc(100dvh-540px))]">
      <ResponsiveContainer width="100%" height="100%">
        {chart}
      </ResponsiveContainer>
    </div>
  );
};
