// 관리자 '방문 통계' 화면 (TODO 118): 오늘 방문자·페이지뷰를 어제 같은 시각과 비교, 시간대별·최근 30일 차트
// 보고 있는 동안 30초마다 다시 불러온다 (탭이 숨겨져 있으면 쉼)
import React, { useCallback, useEffect, useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { RefreshCw } from 'lucide-react';
import { adminGetLiveStats } from '../../../api/client';
import type { ThemeMode } from '../../../types';
import { CHART_GRID } from '../../../constants/investor';
import { useIsMobile } from '../../../hooks/useIsMobile';
import { LoadingSpinner } from '../../common/LoadingSpinner';
import { EmptyState } from '../../common/EmptyState';
import { SectionCard, useAdminList } from '../adminUi';
import { BTN_SECONDARY } from '../adminStyles';
import { compareText, dailyRows, hourOf, hourlyRows, sharePct, type Tone } from './visitorStatsModel';

const REFRESH_MS = 30_000;
const TODAY_COLOR = 'var(--text-ink)';
const YESTERDAY_COLOR = 'var(--text-subtle)';

const TONE_CLASS: Record<Tone, string> = {
  up: 'text-semantic-success',
  down: 'text-red-600 dark:text-red-400',
  flat: 'text-muted',
};

const fmt = (n: number) => n.toLocaleString('ko-KR');

const StatTile: React.FC<{ label: string; value: string; children?: React.ReactNode }> = ({ label, value, children }) => (
  <div className="bg-surface border border-hairline rounded-panel shadow-flat px-4 py-3 min-w-0">
    <div className="text-xs text-muted">{label}</div>
    <div className="num font-display text-2xl font-semibold tracking-tight mt-1">{value}</div>
    {children && <div className="text-[11px] text-muted mt-1 truncate">{children}</div>}
  </div>
);

const Compare: React.FC<{ label: string; now: number; base: number }> = ({ label, now, base }) => {
  const c = compareText(now, base);
  return (
    <>
      {label} {fmt(base)} · <span className={TONE_CLASS[c.tone]}>{c.text}</span>
    </>
  );
};

export const VisitorStatsAdmin: React.FC<{ theme: ThemeMode; onUnauthorized: () => void }> = ({ theme, onUnauthorized }) => {
  const fetcher = useCallback(() => adminGetLiveStats(), []);
  const { data, error, loading, reload } = useAdminList(fetcher, onUnauthorized, '방문 통계를 불러오지 못했습니다.');
  const isMobile = useIsMobile();

  // 보고 있을 때만 30초마다 새로고침, 다시 돌아오면 바로 한 번
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') reload();
    }, REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') reload();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [reload]);

  const hourly = useMemo(() => (data ? hourlyRows(data.hourly, hourOf(data.generated_at)) : []), [data]);
  const daily = useMemo(() => (data ? dailyRows(data.daily) : []), [data]);

  const isLight = theme === 'light';
  const grid = isLight ? CHART_GRID.light : CHART_GRID.dark;
  const axisTick = { fill: 'var(--text-muted)', fontSize: isMobile ? 10 : 12, fontFamily: 'JetBrains Mono, monospace' };
  const tooltipStyle = {
    backgroundColor: 'var(--bg-surface)',
    border: '1px solid var(--border-hairline)',
    borderRadius: 4,
    fontSize: 12,
  };

  const refreshButton = (
    <button type="button" onClick={reload} className={BTN_SECONDARY}>
      <RefreshCw className="w-4 h-4" />
      새로고침
    </button>
  );

  if (loading && !data) return <LoadingSpinner message="방문 통계를 불러오는 중입니다..." />;

  if (!data) {
    return (
      <SectionCard title="방문 통계" actions={refreshButton}>
        <p role="alert" className="px-4 py-6 text-sm text-red-600 dark:text-red-400">
          {error ?? '방문 통계를 불러오지 못했습니다.'}
        </p>
      </SectionCard>
    );
  }

  const t = data.today_stats;
  const y = data.yesterday_until_now;
  const yTotal = data.yesterday_total;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <h1 className="font-display text-lg font-semibold tracking-tight">방문 통계</h1>
          <p className="text-xs text-muted mt-0.5">
            {data.generated_at.slice(11, 19)} 기준 · 30초마다 자동 갱신
            {error && <span className="text-red-600 dark:text-red-400"> · 갱신 실패: {error}</span>}
          </p>
        </div>
        {refreshButton}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
        <StatTile label="오늘 방문자" value={`${fmt(t.visitors)}명`}>
          <Compare label="어제 이 시각" now={t.visitors} base={y.visitors} />
        </StatTile>
        <StatTile label="오늘 페이지뷰" value={`${fmt(t.page_views ?? 0)}회`}>
          어제 하루 {fmt(yTotal.page_views ?? 0)}회 · 1인당 {t.visitors > 0 ? ((t.page_views ?? 0) / t.visitors).toFixed(1) : '-'}회
        </StatTile>
        <StatTile label="신규 방문자" value={`${fmt(t.new_users)}명`}>
          <Compare label="어제 이 시각" now={t.new_users} base={y.new_users} />
        </StatTile>
        <StatTile label="모바일 · PC" value={`${fmt(t.mobile)} · ${fmt(t.pc)}`}>
          모바일 {sharePct(t.mobile, t.visitors)} · PC {sharePct(t.pc, t.visitors)}
        </StatTile>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
        <StatTile label="어제 하루 방문자" value={`${fmt(yTotal.visitors)}명`} />
        <StatTile label="최근 7일 방문자" value={`${fmt(data.wau)}명`} />
        <StatTile label="최근 30일 방문자" value={`${fmt(data.mau)}명`} />
        <StatTile label="고착도 (오늘 ÷ 30일)" value={sharePct(t.visitors, data.mau)} />
      </div>

      <SectionCard title="시간대별 방문자" description="그 시간에 처음 들어온 사람 수">
        <div className="h-60 sm:h-72 px-1 sm:px-3 py-3">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={hourly} margin={{ top: 4, right: 8, left: 0, bottom: 0 }} barCategoryGap="20%">
              <CartesianGrid strokeDasharray={CHART_GRID.dash} stroke={grid} vertical={false} />
              <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={false} interval={isMobile ? 5 : 1} />
              <YAxis tick={axisTick} tickLine={false} axisLine={false} allowDecimals={false} width={32} />
              <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'var(--bg-surface-soft)' }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="yesterday" name="어제" fill={YESTERDAY_COLOR} isAnimationActive={false} maxBarSize={14} />
              <Bar dataKey="today" name="오늘" fill={TODAY_COLOR} isAnimationActive={false} maxBarSize={14} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </SectionCard>

      <SectionCard title="최근 30일" description="일별 방문자 (왼쪽 축)와 페이지뷰 (오른쪽 축)">
        {daily.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="h-60 sm:h-72 px-1 sm:px-3 py-3">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={daily} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray={CHART_GRID.dash} stroke={grid} vertical={false} />
                <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={false} minTickGap={16} />
                <YAxis yAxisId="v" tick={axisTick} tickLine={false} axisLine={false} allowDecimals={false} width={36} />
                <YAxis yAxisId="pv" orientation="right" tick={axisTick} tickLine={false} axisLine={false} allowDecimals={false} width={40} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line yAxisId="v" dataKey="visitors" name="방문자" stroke={TODAY_COLOR} strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line yAxisId="pv" dataKey="page_views" name="페이지뷰" stroke={YESTERDAY_COLOR} strokeWidth={1.5} strokeDasharray="4 3" dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </SectionCard>
    </div>
  );
};
