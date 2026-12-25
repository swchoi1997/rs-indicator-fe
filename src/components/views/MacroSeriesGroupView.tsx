// 거시 경제 묶음 화면 (TODO 022, 024에서 다듬음)
// - 물가 지표: 전년 대비 % 선 6개. 버튼은 일반·근원 묶음 3개(CPI·PCE·PPI)로, 누르면 두 선을 함께 켜고 끔 (TODO 034)
// - 고용 지표: 숫자 카드 3개(누르면 그래프 전환) + 큰 그래프 1개 (비농업 고용 증감 막대 / 실업률 선 / 신규 실업수당 청구 선)
// 데이터: GET /market/macro-series-group (변화량은 백엔드 계산). 기간은 이 화면의 버튼으로 고름 (기본 5년)
import React, { useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getMacroSeriesGroup } from '../../api/client';
import type { MacroSeries, MacroSeriesGroupResponse, ThemeMode } from '../../types';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { EmptyState } from '../common/EmptyState';
import { useIsMobile } from '../../hooks/useIsMobile';
import {
  DEFAULT_GROUP_YEARS,
  GROUP_PERIODS,
  changeNote,
  chartRows,
  diffFromPrevious,
  displayPoint,
  formatCardChange,
  formatChange,
  formatPointDiff,
  formatSeriesValue,
  inflationPairs,
  latestRef,
  monthLabel,
  pairSymbols,
  periodStart,
  refLabel,
  type ChartRow,
} from './macroSeriesModel';

// 계열 색 (기준금리 비교 화면과 같은 팔레트). 근원 지표는 같은 색 점선
const SERIES_COLOR: Record<string, { light: string; dark: string }> = {
  US_CPI: { light: '#2a78d6', dark: '#3987e5' },
  US_CORE_CPI: { light: '#2a78d6', dark: '#3987e5' },
  US_PCE: { light: '#1baf7a', dark: '#199e70' },
  US_CORE_PCE: { light: '#1baf7a', dark: '#199e70' },
  US_PPI: { light: '#eda100', dark: '#c98500' },
  US_CORE_PPI: { light: '#eda100', dark: '#c98500' },
  US_UNRATE: { light: '#2a78d6', dark: '#3987e5' },
  US_ICSA: { light: '#eda100', dark: '#c98500' },
};
// 증감 색: 한국 관례 (증가 빨강, 감소 파랑)
const UP = { light: '#dc2626', dark: '#f87171' };
const DOWN = { light: '#2563eb', dark: '#60a5fa' };
const TONE_UP = 'text-red-600 dark:text-red-400';
const TONE_DOWN = 'text-blue-600 dark:text-blue-400';

const colorOf = (symbol: string, theme: ThemeMode) => (SERIES_COLOR[symbol] ?? { light: '#737373', dark: '#a3a3a3' })[theme === 'light' ? 'light' : 'dark'];
const cadenceOf = (s: MacroSeries): 'M' | 'W' => (s.symbol === 'US_ICSA' ? 'W' : 'M');
const xTick = (d: string) => `${d.slice(2, 4)}.${d.slice(4, 6)}`;
const toneOf = (v: number | null | undefined) => (v == null || v === 0 ? 'text-muted' : v > 0 ? TONE_UP : TONE_DOWN);
const sourceLine = (series: MacroSeries[]) => `출처: FRED (${series.map((s) => s.source.replace('FRED · ', '')).join(' · ')})`;

const Swatch: React.FC<{ color: string; dashed: boolean }> = ({ color, dashed }) => (
  <svg width="18" height="8" aria-hidden className="shrink-0">
    <line x1="1" y1="4" x2="17" y2="4" stroke={color} strokeWidth="2.5" strokeDasharray={dashed ? '4 3' : undefined} />
  </svg>
);

interface Props {
  group: 'INFLATION' | 'EMPLOYMENT';
  theme: ThemeMode;
  refreshKey?: number;
}

export const MacroSeriesGroupView: React.FC<Props> = ({ group, theme, refreshKey }) => {
  const [years, setYears] = useState<number | null>(DEFAULT_GROUP_YEARS);
  const [data, setData] = useState<MacroSeriesGroupResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hidden, setHidden] = useState<string[]>([]); // 물가: 끈 묶음 키 ('CPI' 등)
  const [picked, setPicked] = useState<string>('US_NFP'); // 고용: 큰 그래프에 보일 지표
  const isMobile = useIsMobile();

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const today = dayjs().format('YYYY-MM-DD');
    getMacroSeriesGroup(group, periodStart(years, today), dayjs().format('YYYYMMDD'))
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        console.error('묶음 지표 조회 실패:', err);
        setError('지표를 불러오지 못했습니다.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [group, years, refreshKey]);

  const series = useMemo(() => data?.series ?? [], [data]);
  const hasData = series.some((s) => s.points.length > 0);

  const axisColor = theme === 'light' ? 'var(--text-muted)' : 'var(--text-subtle)';
  const gridColor = theme === 'light' ? 'var(--border-hairline-soft)' : '#222222';
  const zeroColor = theme === 'light' ? 'var(--border-hairline)' : '#333333';
  const tickStyle = { fill: theme === 'light' ? '#737373' : '#a3a3a3', fontSize: isMobile ? 10 : 11 };
  const chartMargin = { top: 8, right: 8, bottom: 0, left: isMobile ? -12 : 0 };
  const themeKey = theme === 'light' ? 'light' : 'dark';

  if (loading && !data) return <LoadingSpinner message="지표를 불러오는 중입니다..." />;
  if (error && !data) return <EmptyState title={error} />;

  const periodButtons = (
    <div role="radiogroup" aria-label="조회 기간" className="flex flex-wrap gap-1">
      {GROUP_PERIODS.map((p) => {
        const on = p.years === years;
        return (
          <button
            key={p.label}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => setYears(p.years)}
            className={`h-11 sm:h-7 px-3 rounded-pill border text-xs cursor-pointer transition-colors ${on ? 'border-ink bg-ink text-canvas' : 'border-hairline text-muted hover:text-ink hover:border-ink'}`}
          >
            {p.label}
          </button>
        );
      })}
    </div>
  );

  const tooltipBox = (label: string, lines: { key: string; name: string; color: string; dashed: boolean; text: string }[]) => (
    <div className="p-2.5 rounded-input border border-hairline bg-surface shadow-flat text-xs space-y-1.5 min-w-[150px]">
      <div className="font-mono font-bold text-[11px] pb-1 border-b border-hairline text-ink">{label}</div>
      {lines.map((l) => (
        <div key={l.key} className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-muted">
            <Swatch color={l.color} dashed={l.dashed} />
            {l.name}
          </span>
          <span className="num font-mono font-bold text-ink">{l.text}</span>
        </div>
      ))}
    </div>
  );

  const ref = latestRef(series);
  const header = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-xs text-muted">
        미국 · {group === 'INFLATION' ? '전년 같은 달 대비 상승률(%)' : '월간 발표 (신규 실업수당 청구는 주간)'}
        {/* 고용은 월간·주간이 섞여 카드마다 날짜를 적음 */}
        {group === 'INFLATION' && ref && <span className="num"> · 최근 값 {ref}월분</span>}
        {loading && <span className="ml-2">불러오는 중...</span>}
      </p>
      {periodButtons}
    </div>
  );

  // ---------------- 물가: 묶음 버튼 3개(일반 값 + 근원 값) + 선 6개 ----------------
  // 값 하나: '+3.72%' 와, 최근 달 대신 이전 달 값이면 '9월' 표시 + 이유(title)
  const pairValue = (s: MacroSeries) => {
    const d = displayPoint(s);
    const diff = diffFromPrevious(s);
    const why = d.fallback && d.skipped && d.point ? `${s.name}: ${refLabel(d.skipped.date, 'M')} 발표 ${formatSeriesValue(s, d.skipped.value)} · 1년 전 같은 달 값이 없어 ${monthLabel(d.point.date)} 값` : null;
    return {
      why,
      node: (
        <>
          <span className="font-semibold num text-ink shrink-0">{d.point ? formatChange(s, d.point.change) : '-'}</span>
          {d.fallback && d.point && <span className="text-[10px] text-muted shrink-0">{monthLabel(d.point.date)}</span>}
          {diff && (
            <span className={`text-[11px] num whitespace-nowrap shrink-0 ${toneOf(diff.diff)}`}>
              {formatPointDiff(diff.diff)}
              {diff.gap && <span className="text-[10px] text-muted"> {monthLabel(diff.prevDate)} 대비</span>}
            </span>
          )}
        </>
      ),
    };
  };

  const inflation = () => {
    const rows = chartRows(series, 'change');
    const pairs = inflationPairs(series);
    const shownPairs = pairs.filter((p) => !hidden.includes(p.key));
    const hiddenSymbols = pairs.filter((p) => hidden.includes(p.key)).flatMap(pairSymbols);
    const visible = series.filter((s) => !hiddenSymbols.includes(s.symbol));
    const muted = theme === 'light' ? '#737373' : '#a3a3a3';
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap" aria-label="지표 (눌러서 일반·근원 선 함께 켜고 끄기)">
          {pairs.map((p) => {
            const off = hidden.includes(p.key);
            const main = p.main ? pairValue(p.main) : null;
            const core = p.core ? pairValue(p.core) : null;
            const why = [main?.why, core?.why].filter(Boolean).join('\n') || undefined;
            const color = colorOf((p.main ?? p.core)?.symbol ?? '', theme);
            return (
              <button
                key={p.key}
                type="button"
                aria-pressed={!off}
                title={why}
                onClick={() => setHidden(off ? hidden.filter((h) => h !== p.key) : shownPairs.length > 1 ? [...hidden, p.key] : hidden)}
                className={`min-h-11 sm:min-h-0 sm:h-8 px-2 sm:px-2.5 py-1.5 sm:py-0 rounded-input sm:rounded-pill border border-hairline text-xs flex flex-col items-start justify-start gap-0.5 sm:justify-center sm:flex-row sm:items-center sm:gap-1.5 cursor-pointer transition-opacity min-w-0 ${off ? 'opacity-40' : 'hover:border-ink'}`}
              >
                {/* 모바일: 이름 / 값 / 근원 값 세 줄, PC: 'CPI +3.72% (근원 +2.57%)' 한 줄 */}
                <span className="flex items-center gap-1.5">
                  <Swatch color={color} dashed={!p.main} />
                  <span className="text-ink font-medium">{p.key}</span>
                </span>
                {main && <span className="flex flex-wrap items-center gap-x-1">{main.node}</span>}
                {core && (
                  <span className="flex flex-wrap items-center gap-x-1 text-muted">
                    <span className="whitespace-nowrap shrink-0">
                      <span className="hidden sm:inline">(</span>근원
                    </span>
                    {core.node}
                    <span className="hidden sm:inline -ml-1">)</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-3 text-[11px] text-muted" aria-hidden>
          <span className="inline-flex items-center gap-1.5"><Swatch color={muted} dashed={false} />일반</span>
          <span className="inline-flex items-center gap-1.5"><Swatch color={muted} dashed />근원</span>
          <span>▲▼ 이전 달 상승률과의 차이</span>
        </div>
        <div className="h-[300px] sm:h-[420px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows} margin={chartMargin}>
              <CartesianGrid stroke={gridColor} vertical={false} />
              <XAxis dataKey="date" stroke={axisColor} tick={tickStyle} tickFormatter={xTick} minTickGap={28} />
              <YAxis stroke={axisColor} tick={tickStyle} tickFormatter={(v: number) => `${v}%`} width={44} />
              <ReferenceLine y={0} stroke={zeroColor} />
              <ReferenceLine y={2} stroke={axisColor} strokeDasharray="2 4" label={{ value: '목표 2%', position: 'insideTopLeft', fill: tickStyle.fill, fontSize: 10 }} />
              <Tooltip
                content={({ active, payload, label }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const row = payload[0].payload as ChartRow;
                  return tooltipBox(
                    refLabel(String(label), 'M'),
                    visible.map((s) => ({ key: s.symbol, name: s.name, color: colorOf(s.symbol, theme), dashed: s.core, text: formatChange(s, typeof row[s.symbol] === 'number' ? (row[s.symbol] as number) : null) }))
                  );
                }}
              />
              {visible.map((s) => (
                <Line
                  key={s.symbol}
                  type="linear"
                  dataKey={s.symbol}
                  name={s.name}
                  stroke={colorOf(s.symbol, theme)}
                  strokeWidth={s.core ? 1.75 : 2}
                  strokeDasharray={s.core ? '5 4' : undefined}
                  dot={false}
                  connectNulls
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    );
  };

  // ---------------- 고용: 숫자 카드 3개(탭) + 큰 그래프 1개 ----------------
  const employment = () => {
    const current = series.find((s) => s.symbol === picked) ?? series[0];
    return (
      <div className="space-y-3">
        <div role="tablist" aria-label="고용 지표" className="grid grid-cols-3 gap-1.5 sm:gap-3">
          {series.map((s) => {
            const on = current?.symbol === s.symbol;
            const l = s.latest;
            const isNfp = s.transform === 'mom_diff';
            const big = l ? (isNfp ? formatChange(s, l.change) : formatSeriesValue(s, l.value)) : '-';
            return (
              <button
                key={s.symbol}
                type="button"
                role="tab"
                aria-selected={on}
                aria-controls="employment-chart"
                onClick={() => setPicked(s.symbol)}
                className={`min-w-0 text-left p-2.5 sm:p-3.5 rounded-input border cursor-pointer transition-colors ${on ? 'border-ink bg-surface-soft' : 'border-hairline hover:border-ink/50'}`}
              >
                <span className="block text-[11px] sm:text-xs text-muted truncate">{s.name}</span>
                <span className={`block mt-0.5 text-base sm:text-2xl font-bold num truncate ${isNfp ? toneOf(l?.change) : 'text-ink'}`}>{big}</span>
                <span className="block mt-0.5 text-[10px] sm:text-xs text-muted num truncate">
                  {l && !isNfp && <span className={toneOf(l.change)}>{formatCardChange(s, l.change)} </span>}
                  {/* 주간(신규 청구)은 카드가 좁아 'MM.DD' 로 */}
                  {l ? (isNfp ? '전월 대비 · ' : '') + (cadenceOf(s) === 'W' ? `${l.date.slice(4, 6)}.${l.date.slice(6, 8)}` : refLabel(l.date, 'M')) : ''}
                  {l && isNfp && <span className="hidden sm:inline"> · 전체 {formatSeriesValue(s, l.value)}</span>}
                </span>
              </button>
            );
          })}
        </div>
        {current && (
          <section id="employment-chart" role="tabpanel" aria-label={current.name} className="space-y-1.5">
            <h3 className="text-sm font-semibold text-ink">
              {current.name}{' '}
              <span className="text-xs font-normal text-muted">
                {current.transform === 'mom_diff' ? '전월 대비 증감 · 월간' : cadenceOf(current) === 'W' ? '주간' : '월간'}
              </span>
            </h3>
            <div className="h-[300px] sm:h-[420px]">
              <ResponsiveContainer width="100%" height="100%">
                {current.transform === 'mom_diff' ? (
                  <BarChart data={current.points} margin={chartMargin}>
                    <CartesianGrid stroke={gridColor} vertical={false} />
                    <XAxis dataKey="date" stroke={axisColor} tick={tickStyle} tickFormatter={xTick} minTickGap={28} />
                    <YAxis stroke={axisColor} tick={tickStyle} width={44} tickFormatter={(v: number) => `${Math.round(v / 10)}만`} />
                    <ReferenceLine y={0} stroke={zeroColor} />
                    <Tooltip
                      cursor={{ fill: theme === 'light' ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.05)' }}
                      content={({ active, payload, label }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const p = payload[0].payload as { change: number | null; value: number };
                        return tooltipBox(refLabel(String(label), 'M'), [
                          { key: 'chg', name: '전월 대비', color: ((p.change ?? 0) >= 0 ? UP : DOWN)[themeKey], dashed: false, text: formatChange(current, p.change) },
                          { key: 'val', name: '고용자 수', color: 'transparent', dashed: false, text: formatSeriesValue(current, p.value) },
                        ]);
                      }}
                    />
                    <Bar dataKey="change" isAnimationActive={false}>
                      {current.points.map((p) => (
                        <Cell key={p.date} fill={((p.change ?? 0) >= 0 ? UP : DOWN)[themeKey]} />
                      ))}
                    </Bar>
                  </BarChart>
                ) : (
                  <LineChart data={current.points} margin={chartMargin}>
                    <CartesianGrid stroke={gridColor} vertical={false} />
                    <XAxis dataKey="date" stroke={axisColor} tick={tickStyle} tickFormatter={xTick} minTickGap={28} />
                    <YAxis
                      stroke={axisColor}
                      tick={tickStyle}
                      width={44}
                      domain={['auto', 'auto']}
                      tickFormatter={(v: number) => (current.unit === '%' ? `${v}%` : `${Math.round(v / 1e4)}만`)}
                    />
                    <Tooltip
                      content={({ active, payload, label }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const p = payload[0].payload as { value: number; change: number | null };
                        return tooltipBox(refLabel(String(label), cadenceOf(current)), [
                          { key: 'val', name: current.name, color: colorOf(current.symbol, theme), dashed: false, text: formatSeriesValue(current, p.value) },
                          { key: 'chg', name: changeNote(current) ?? '', color: 'transparent', dashed: false, text: formatChange(current, p.change) },
                        ]);
                      }}
                    />
                    <Line type="linear" dataKey="value" stroke={colorOf(current.symbol, theme)} strokeWidth={2} dot={false} isAnimationActive={false} />
                  </LineChart>
                )}
              </ResponsiveContainer>
            </div>
          </section>
        )}
      </div>
    );
  };

  return (
    <div className="bg-surface rounded-panel p-3 sm:p-5 border border-hairline shadow-flat space-y-3 sm:space-y-4">
      {header}
      {!hasData ? (
        <EmptyState title="데이터가 없습니다." description="수집 프로그램이 FRED에서 아직 받지 않았습니다. 관리자 → 데이터 수집에서 과거 데이터를 받으세요." />
      ) : group === 'INFLATION' ? (
        inflation()
      ) : (
        employment()
      )}
      {hasData && <p className="text-[11px] text-muted">{sourceLine(series)}</p>}
    </div>
  );
};
