import React, { useState, useEffect } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
  ReferenceDot,
} from 'recharts';
import { getPolicyRates } from '../../api/client';
import type { PolicyRatesResponse, PolicyRateTimelineItem, ThemeMode } from '../../types';
import {
  POLICY_RATE_COUNTRIES,
  DEFAULT_SELECTED_RATE_COUNTRIES,
} from '../../constants/policyRates';
import { getSyncBadgeText } from '../../constants/menu';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { useIsMobile } from '../../hooks/useIsMobile';
import { EmptyState } from '../common/EmptyState';
import { PolicyRateBoard, LineSwatch, getLineColor } from './PolicyRateBoard';

type ChartMode = 'rates' | 'spreads';
type SpreadKey = 'spread_kr_us' | 'spread_us_jp' | 'spread_us_eu';

// 금리차 시리즈: 선 색은 비교 상대국 색을 따름
const SPREAD_SERIES: { key: SpreadKey; label: string; countryCode: string; subject: string }[] = [
  { key: 'spread_kr_us', label: '한·미', countryCode: 'RATE_KR', subject: '한국이' },
  { key: 'spread_us_jp', label: '미·일', countryCode: 'RATE_JP', subject: '미국이' },
  { key: 'spread_us_eu', label: '미·유럽', countryCode: 'RATE_EU', subject: '미국이' },
];

type SeriesKey = Exclude<keyof PolicyRateTimelineItem, 'date'>;

interface ChartSeries {
  key: SeriesKey;
  name: string;
  endLabel: string;
  color: string;
  dash?: string;
}

// 선 끝 라벨: 마지막 값이 가까운 시리즈는 하나의 라벨로 합쳐 겹침 방지
const buildEndLabels = (series: ChartSeries[], lastRow: PolicyRateTimelineItem | undefined, minGap: number) => {
  const labels: Record<string, string> = {};
  if (!lastRow) return labels;
  const withValue = series
    .map((s) => ({ s, v: lastRow[s.key] }))
    .filter((x): x is { s: ChartSeries; v: number } => typeof x.v === 'number')
    .sort((a, b) => b.v - a.v);
  let group: { s: ChartSeries; v: number }[] = [];
  const flush = () => {
    if (group.length) labels[group[0].s.key] = group.map((g) => g.s.endLabel).join(' · ');
    group = [];
  };
  for (const item of withValue) {
    if (group.length && group[group.length - 1].v - item.v >= minGap) flush();
    group.push(item);
  }
  flush();
  return labels;
};

interface PolicyRatesViewProps {
  // 조회 기간 (상단 제목 줄에서 선택)
  startDate: string;
  endDate: string;
  theme: ThemeMode;
  isMobileScreen?: boolean;
  refreshKey?: number;
}

export const PolicyRatesView: React.FC<PolicyRatesViewProps> = ({
  startDate,
  endDate,
  theme,
  isMobileScreen = false,
  refreshKey,
}) => {
  const [data, setData] = useState<PolicyRatesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedCountries, setSelectedCountries] = useState<string[]>(
    DEFAULT_SELECTED_RATE_COUNTRIES
  );
  const [chartMode, setChartMode] = useState<ChartMode>('rates');
  const isMobile = useIsMobile();

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    getPolicyRates(startDate, endDate)
      .then((res) => {
        if (!cancelled) {
          setData(res || null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('Failed to load policy rates data:', err);
          setData(null);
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
  }, [startDate, endDate, refreshKey]);

  const toggleCountry = (code: string) => {
    if (selectedCountries.includes(code)) {
      if (selectedCountries.length > 1) {
        setSelectedCountries(selectedCountries.filter((c) => c !== code));
      }
    } else {
      setSelectedCountries([...selectedCountries, code]);
    }
  };

  // 처음에만 전체 로딩 화면, 기간 변경 중에는 기존 차트 유지
  if (loading && !data) {
    return <LoadingSpinner message="주요국 기준금리 데이터를 불러오는 중입니다..." />;
  }

  if (!data || !data.timeline || data.timeline.length === 0) {
    return <EmptyState title="조회된 기준금리 데이터가 없습니다." />;
  }

  const latestRates = data.latest_rates || {};
  const timeline = data.timeline || [];

  const usRate = latestRates['RATE_US']?.value;
  const krRate = latestRates['RATE_KR']?.value;
  const jpRate = latestRates['RATE_JP']?.value;
  const euRate = latestRates['RATE_EU']?.value;

  const spreadKrUs =
    krRate !== undefined && usRate !== undefined ? krRate - usRate : null;
  const spreadUsJp =
    usRate !== undefined && jpRate !== undefined ? usRate - jpRate : null;
  const spreadUsEu =
    usRate !== undefined && euRate !== undefined ? usRate - euRate : null;

  const allQuarterTicks: string[] = [];
  for (const item of timeline) {
    const dt = item.date;
    if (!dt || dt.length !== 8) continue;
    const md = dt.slice(4, 8);
    if (['0101', '0401', '0701', '1001'].includes(md)) {
      allQuarterTicks.push(dt);
    }
  }
  // 기간이 길면 분기 눈금을 건너뛰어 라벨 겹침 방지 (모바일 최대 4개, PC 최대 10개)
  const maxTicks = isMobile ? 4 : 10;
  const tickStep = Math.max(1, Math.ceil(allQuarterTicks.length / maxTicks));
  const quarterTicks = allQuarterTicks.filter((_, i) => i % tickStep === 0);

  const latestSpreads: Record<SpreadKey, number | null> = {
    spread_kr_us: spreadKrUs,
    spread_us_jp: spreadUsJp,
    spread_us_eu: spreadUsEu,
  };

  const countryByCode = (code: string) => POLICY_RATE_COUNTRIES.find((c) => c.code === code);

  const chartSeries: ChartSeries[] =
    chartMode === 'rates'
      ? POLICY_RATE_COUNTRIES.filter((c) => selectedCountries.includes(c.code)).map((c) => ({
          key: c.code as SeriesKey,
          name: `${c.isoCode} ${c.name}`,
          endLabel: c.isoCode,
          color: getLineColor(c, theme),
          dash: c.dash,
        }))
      : SPREAD_SERIES.map((sp) => {
          const country = countryByCode(sp.countryCode);
          return {
            key: sp.key,
            name: `${sp.label} 금리차`,
            endLabel: sp.label,
            color: country ? getLineColor(country, theme) : 'var(--text-muted)',
          };
        });

  const lastRow: PolicyRateTimelineItem | undefined = timeline[timeline.length - 1];
  const endLabels = buildEndLabels(chartSeries, lastRow, 0.12);
  const unit = chartMode === 'rates' ? '%' : '%p';
  const axisColor = theme === 'light' ? 'var(--text-muted)' : 'var(--text-subtle)';
  const tickStyle = {
    fill: theme === 'light' ? '#737373' : '#a3a3a3',
    fontSize: isMobileScreen ? 11 : 12,
    fontFamily: 'JetBrains Mono, monospace',
  };

  return (
    <div className="bg-surface rounded-panel p-3 sm:p-5 border border-hairline shadow-flat space-y-3 sm:space-y-4">
      {/* 상단: 수집 주기 + 국가 선택 단축 버튼 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-muted">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 shrink-0" />
          <span>{getSyncBadgeText('MACRO', 'POLICY_RATES')}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCountries(POLICY_RATE_COUNTRIES.map((c) => c.code))}
            className="h-7 px-2.5 text-[11px] sm:text-xs rounded-pill border border-hairline text-muted hover:text-ink hover:border-ink transition-colors cursor-pointer"
          >
            전체 선택
          </button>
          <button
            type="button"
            onClick={() => setSelectedCountries(['RATE_US', 'RATE_KR', 'RATE_JP'])}
            className="h-7 px-2.5 text-[11px] sm:text-xs rounded-pill border border-hairline text-muted hover:text-ink hover:border-ink transition-colors cursor-pointer"
          >
            한·미·일 기본
          </button>
        </div>
      </div>

      {/* 금리 보드 (국가별 현재 금리·최근 변경, 누르면 차트 표시/숨김) */}
      <PolicyRateBoard
        timeline={timeline}
        latestRates={latestRates}
        selectedCountries={selectedCountries}
        onToggle={toggleCountry}
        theme={theme}
      />

      {/* 금리차 요약 (부호로 방향 표시): 모바일은 한 줄 + 가로 스크롤, 괄호 설명은 PC만 */}
      <div className="flex items-center gap-x-3 sm:gap-x-4 sm:flex-wrap gap-y-1.5 text-xs whitespace-nowrap overflow-x-auto no-scrollbar">
        <span className="text-muted">금리차</span>
        {SPREAD_SERIES.map((sp) => {
          const v = latestSpreads[sp.key];
          return (
            <span key={sp.key} className="flex items-baseline gap-1.5">
              <span className="text-muted">{sp.label}</span>
              <span className="font-mono num font-bold text-ink">
                {v !== null ? `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}%p` : '-'}
              </span>
              {v !== null && v !== 0 && (
                <span className="hidden sm:inline text-[11px] text-muted">
                  ({sp.subject} {Math.abs(v).toFixed(2)}%p {v > 0 ? '높음' : '낮음'})
                </span>
              )}
            </span>
          );
        })}
      </div>

      {/* 차트 툴바: 기준금리 / 금리차 전환 */}
      <div className="flex items-center justify-between gap-2 pt-3 sm:pt-4 border-t border-hairline">
        <div className="flex items-center bg-surface-soft p-0.5 rounded-pill border border-hairline shrink-0">
          {([
            { value: 'rates', label: '기준금리' },
            { value: 'spreads', label: '금리차' },
          ] as const).map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setChartMode(opt.value)}
              className={`h-6 px-2.5 rounded-pill text-xs font-medium transition-colors cursor-pointer ${
                chartMode === opt.value ? 'bg-primary text-on-primary' : 'text-muted hover:text-ink'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3">
        {chartMode === 'spreads' && (
          <div className="hidden sm:flex items-center gap-3 text-[11px] text-muted">
            {SPREAD_SERIES.map((sp) => {
              const country = countryByCode(sp.countryCode);
              return (
                <span key={sp.key} className="flex items-center gap-1.5">
                  {country && <LineSwatch country={{ ...country, dash: undefined }} theme={theme} />}
                  {sp.label}
                </span>
              );
            })}
          </div>
        )}
        </div>
      </div>

      {/* 멀티라인 계단식 차트 */}
      <div className="h-[320px] sm:h-[540px] lg:h-[580px] xl:h-[620px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={timeline}
            margin={{ top: 10, right: chartMode === 'rates' ? 56 : 64, left: 0, bottom: 5 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              stroke={theme === 'light' ? 'var(--border-hairline-soft)' : '#222222'}
            />
            <XAxis
              dataKey="date"
              ticks={quarterTicks.length > 0 ? quarterTicks : undefined}
              interval={quarterTicks.length > 0 ? 0 : 'equidistantPreserveStart'}
              stroke={axisColor}
              fontSize={tickStyle.fontSize}
              tick={tickStyle}
              tickFormatter={(val) =>
                val && val.length === 8 ? `${val.slice(2, 4)}.${val.slice(4, 6)}` : val
              }
            />
            <YAxis
              width={isMobileScreen ? 44 : 55}
              stroke={axisColor}
              fontSize={tickStyle.fontSize}
              tick={tickStyle}
              tickFormatter={(v) => `${Number(v).toFixed(1)}${unit}`}
              domain={
                chartMode === 'rates'
                  ? [(dataMin: number) => (dataMin < 0 ? Math.floor(dataMin) : 0), 'auto']
                  : ['auto', 'auto']
              }
            />
            <ReferenceLine
              y={0}
              stroke={theme === 'light' ? 'var(--border-hairline)' : '#333333'}
              strokeDasharray="3 3"
              strokeWidth={1.5}
            />
            <Tooltip
              cursor={{ stroke: axisColor, strokeDasharray: '3 3' }}
              content={({ active, payload, label }) => {
                if (!active || !payload || !payload.length) return null;
                const order = chartSeries.map((cs) => cs.key as string);
                const sortedPayload = [...payload].sort(
                  (a, b) => order.indexOf(String(a.dataKey)) - order.indexOf(String(b.dataKey))
                );
                const dateStr =
                  typeof label === 'string' && label.length === 8
                    ? `${label.slice(0, 4)}-${label.slice(4, 6)}-${label.slice(6, 8)} ${chartMode === 'rates' ? '기준금리' : '금리차'}`
                    : String(label || '');

                return (
                  <div className="p-3 rounded-input border border-hairline bg-surface shadow-flat text-xs space-y-2">
                    <div className="font-mono font-bold text-[11px] pb-1.5 border-b border-hairline text-ink">
                      {dateStr}
                    </div>
                    <div className="space-y-1.5">
                      {sortedPayload.map((item) => (
                        <div
                          key={String(item.dataKey)}
                          className="flex items-center justify-between gap-4 font-mono text-xs"
                        >
                          <span className="flex items-center gap-1.5">
                            <span
                              className="w-2 h-2 rounded-full inline-block shrink-0"
                              style={{ backgroundColor: item.color }}
                            />
                            <span className="font-sans font-medium text-muted">{item.name}</span>
                          </span>
                          <span className="num font-mono font-bold text-ink">
                            {item.value !== null && item.value !== undefined
                              ? `${Number(item.value).toFixed(2)}${unit}`
                              : '-'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              }}
            />

            {chartSeries.map((cs) => (
              <Line
                key={cs.key}
                type="stepAfter"
                dataKey={cs.key}
                name={cs.name}
                stroke={cs.color}
                strokeWidth={2}
                strokeDasharray={cs.dash}
                dot={false}
                activeDot={{ r: isMobileScreen ? 3.5 : 5 }}
                isAnimationActive={false}
              />
            ))}

            {/* 선 끝 국가 코드 라벨: 시리즈별 마지막 점에만 하나씩 (점마다 그리지 않음) */}
            {lastRow &&
              chartSeries.map((cs) => {
                const text = endLabels[cs.key];
                const value = lastRow[cs.key];
                if (!text || value == null) return null;
                return (
                  <ReferenceDot
                    key={`end-${cs.key}`}
                    x={lastRow.date}
                    y={value}
                    r={0}
                    fill="none"
                    stroke="none"
                    ifOverflow="visible"
                    label={{
                      value: text,
                      position: 'right',
                      offset: 6,
                      fill: 'var(--text-ink)',
                      fontSize: 11,
                      fontFamily: 'JetBrains Mono, monospace',
                      fontWeight: 600,
                    }}
                  />
                );
              })}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
