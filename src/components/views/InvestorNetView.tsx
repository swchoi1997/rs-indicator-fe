import React, { useState, useEffect, useMemo } from 'react';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { getIndexCandles, getInvestorNet, getInvestorNetCumulative } from '../../api/client';
import type { InvestorNetDailyItem, MarketIndexCandle, PeriodType, ThemeMode } from '../../types';
import { formatTableCurrency, formatTableDate, formatYAxisCurrency } from '../../utils/formatters';
import {
  buildIndexLookup,
  consecutiveStreak,
  heatAlpha,
  parseDt,
  toCsvLine,
  weekKey,
} from '../../utils/investorHistory';
import {
  INVESTOR_FLOW_SUBJECTS,
  INSTITUTION_DETAIL_SUBJECTS,
  CHART_GRID,
  type InvestorFlowSubject,
  type InvestorFlowSubjectKey,
} from '../../constants/investor';
import { useIsMobile } from '../../hooks/useIsMobile';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { EmptyState } from '../common/EmptyState';
import { MarketToggle, type MarketCode } from '../common/MarketToggle';

interface InvestorNetViewProps {
  /** 처음 고를 시장 (주소의 symbol, TODO 125) */
  initialMarket: MarketCode;
  startDate: string;
  endDate: string;
  theme: ThemeMode;
  periodType?: PeriodType;
  refreshKey?: number;
}

type NetKey = keyof InvestorNetDailyItem;
type PeriodTotals = Partial<Record<InvestorFlowSubjectKey, number>>;

const WEEKDAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'];
// 지수 등락률 계산용 직전 캔들 확보 여유 (조회 시작일보다 앞서 조회)
const INDEX_LOOKBACK_DAYS = 21;

const valueClass = (val: number) =>
  val > 0
    ? 'text-red-600 dark:text-red-400 font-bold'
    : val < 0
    ? 'text-blue-600 dark:text-blue-400 font-bold'
    : 'text-muted';

const signTextClass = (val: number) =>
  val > 0 ? 'text-red-600 dark:text-red-400' : val < 0 ? 'text-blue-600 dark:text-blue-400' : 'text-muted';

const readNet = (row: InvestorNetDailyItem, key: NetKey): number => {
  const val = row[key];
  return typeof val === 'number' ? val : 0;
};

const formatIndexClose = (val: number) =>
  val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const InvestorNetView: React.FC<InvestorNetViewProps> = ({
  initialMarket,
  startDate,
  endDate,
  theme,
  periodType = 'D',
  refreshKey,
}) => {
  const isMobile = useIsMobile();
  const [rows, setRows] = useState<InvestorNetDailyItem[]>([]);
  const [indexCandles, setIndexCandles] = useState<MarketIndexCandle[]>([]);
  const [totals, setTotals] = useState<PeriodTotals | null>(null);
  const [partialFailure, setPartialFailure] = useState(false);
  const [market, setMarket] = useState<MarketCode>(initialMarket);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showDetail, setShowDetail] = useState(() => !isMobile);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setPartialFailure(false);

    const indexStart = parseDt(startDate).subtract(INDEX_LOOKBACK_DAYS, 'day').format('YYYYMMDD');

    // 표 데이터는 필수, 지수/기간 합계는 실패해도 표는 보여줌 (실패 시 안내 문구)
    Promise.all([
      getInvestorNet(startDate, endDate, market, 'ALL', periodType),
      getIndexCandles(indexStart, endDate, market, periodType).catch((err) => {
        console.error('Failed to load index candles for investor history:', err);
        return null;
      }),
      getInvestorNetCumulative(startDate, endDate, market, 'D').catch((err) => {
        console.error('Failed to load period totals for investor history:', err);
        return null;
      }),
    ])
      .then(([netRes, candleRes, cumRes]) => {
        if (cancelled) return;
        // 최신 날짜가 위로 오도록 역순 정렬
        setRows([...(netRes || [])].reverse());
        setIndexCandles(candleRes || []);
        // 기간 합계 = 기간 시작일부터의 누적 순매수 마지막 값 (백엔드 집계)
        const last = cumRes && cumRes.length > 0 ? cumRes[cumRes.length - 1] : null;
        setTotals(
          last
            ? {
                foreigner: last.foreigner_cum_net,
                individual: last.individual_cum_net,
                institution: last.institution_cum_net,
                pension_fund: last.pension_fund_cum_net,
              }
            : null
        );
        setPartialFailure(candleRes === null || cumRes === null);
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('Failed to load investor net history:', err);
          setRows([]);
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
  }, [startDate, endDate, market, periodType, refreshKey]);

  const isWeekly = periodType === 'W';
  const indexLabel = market === 'KOSPI' ? '코스피' : '코스닥';
  const unitLabel = isWeekly ? '주' : '일';

  const indexLookup = useMemo(() => buildIndexLookup(indexCandles, isWeekly), [indexCandles, isWeekly]);
  const indexOf = (dt: string) => indexLookup.get(isWeekly ? weekKey(dt) : dt) ?? null;

  const valueColumns = useMemo(
    () => [
      ...INVESTOR_FLOW_SUBJECTS.map((s) => ({ key: s.netKey as NetKey, label: s.label, detail: false })),
      ...INSTITUTION_DETAIL_SUBJECTS.map((s) => ({ key: s.key as NetKey, label: s.label, detail: true })),
    ],
    []
  );

  // 히트맵 기준: 열별 최대 절대값 (연기금처럼 규모가 작은 열도 농도 차이가 보이도록)
  const columnMaxAbs = useMemo(() => {
    const max = new Map<NetKey, number>();
    valueColumns.forEach((col) => {
      max.set(col.key, rows.reduce((m, row) => Math.max(m, Math.abs(readNet(row, col.key))), 0));
    });
    return max;
  }, [rows, valueColumns]);

  const colorOf = (s: InvestorFlowSubject) => (theme === 'light' ? s.color.light : s.color.dark);
  const gridColor = theme === 'light' ? CHART_GRID.light : CHART_GRID.dark;
  const heatBg = (val: number, maxAbs: number) => {
    const alpha = heatAlpha(val, maxAbs);
    if (!alpha) return undefined;
    const rgb =
      val > 0
        ? theme === 'light' ? '220, 38, 38' : '248, 113, 113'
        : theme === 'light' ? '37, 99, 235' : '96, 165, 250';
    return `rgba(${rgb}, ${alpha.toFixed(3)})`;
  };

  const visibleColumns = valueColumns.filter((col) => showDetail || !col.detail);

  const downloadCsv = () => {
    const header = ['날짜', `${indexLabel} 종가`, `${indexLabel} 등락률(%)`, ...valueColumns.map((c) => `${c.label}(원)`)];
    const lines = rows.map((row) => {
      const idx = indexOf(row.dt);
      return toCsvLine([
        row.dt,
        idx ? idx.close : '',
        idx && idx.changePct != null ? idx.changePct.toFixed(2) : '',
        ...valueColumns.map((c) => readNet(row, c.key)),
      ]);
    });
    const csv = '﻿' + [toCsvLine(header), ...lines].join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `investor_history_${market}_${isWeekly ? 'weekly' : 'daily'}_${startDate}_${endDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // 주체별 요약: 모바일은 한 줄 카드(이름 · 기간 합계 · 연속 화살표), sm 이상은 2줄 카드
  const renderSummary = () => (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-1.5 sm:gap-2">
      {INVESTOR_FLOW_SUBJECTS.map((s) => {
        const total = totals?.[s.key];
        const streak = consecutiveStreak(rows.map((row) => readNet(row, s.netKey)));
        const streakColor = streak.sign > 0 ? 'text-red-600 dark:text-red-400' : 'text-blue-600 dark:text-blue-400';
        const totalText = total == null ? '-' : formatYAxisCurrency(total);
        const totalColor = total == null ? 'text-muted' : valueClass(total);
        const label = (
          <span className="flex items-center gap-1.5 text-xs font-bold text-ink whitespace-nowrap">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: colorOf(s) }} />
            {s.label}
          </span>
        );
        return (
          <div
            key={s.key}
            className="px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-input border border-hairline bg-surface min-w-0"
            title={streak.count > 0 ? `${streak.count}${unitLabel} 연속 ${streak.sign > 0 ? '순매수' : '순매도'}` : undefined}
          >
            {/* 모바일: 한 줄 */}
            <div className="flex sm:hidden items-center justify-between gap-1.5 min-w-0">
              {label}
              <span className="flex items-baseline gap-1 font-mono min-w-0">
                <span className={`text-xs num truncate ${totalColor}`}>{totalText}</span>
                {streak.count > 0 && (
                  <span className={`text-[10px] num whitespace-nowrap ${streakColor}`}>
                    {streak.count}
                    {unitLabel}
                    {streak.sign > 0 ? '↑' : '↓'}
                  </span>
                )}
              </span>
            </div>

            {/* sm 이상: 2줄 */}
            <div className="hidden sm:block">
              <div className="flex items-center justify-between gap-2">
                {label}
                {streak.count > 0 && (
                  <span className={`text-[11px] font-medium whitespace-nowrap truncate ${streakColor}`}>
                    {streak.count}
                    {unitLabel} 연속 {streak.sign > 0 ? '순매수' : '순매도'}
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex items-baseline gap-1.5 font-mono">
                <span className="text-[11px] text-muted font-sans">기간 합계</span>
                <span className={`text-sm font-bold num truncate ${totalColor}`}>{totalText}</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );

  const renderTable = () => {
    const headCell = 'py-2 px-1.5 sm:px-2.5 text-right font-medium whitespace-nowrap bg-surface sticky top-0 z-10 border-b border-hairline';
    const firstDetailIdx = visibleColumns.findIndex((c) => c.detail);
    const lastIdx = visibleColumns.length - 1;

    return (
      // 표 내부 스크롤 (헤더·날짜 열 고정), 데스크탑은 한 화면 안에 들어오도록 뷰포트 높이 기준
      <div className="overflow-auto max-h-[max(320px,calc(100dvh-420px))] lg:max-h-[calc(100dvh-370px)] -mx-3 sm:-mx-5">
        <table className="w-full text-xs font-mono border-separate border-spacing-0">
          <thead>
            <tr className="text-muted">
              <th className="py-2 pl-3 sm:pl-5 pr-1.5 sm:pr-2.5 text-left font-medium whitespace-nowrap bg-surface sticky top-0 left-0 z-20 border-b border-hairline">
                {isWeekly ? '주(마지막 거래일)' : '날짜'}
              </th>
              <th className={`${headCell} font-sans`}>{indexLabel}</th>
              {visibleColumns.map((col, idx) => {
                const subject = INVESTOR_FLOW_SUBJECTS.find((s) => s.netKey === col.key);
                return (
                  <th
                    key={col.key}
                    className={`${headCell} font-sans ${subject ? 'text-ink' : ''} ${
                      idx === 0 || idx === firstDetailIdx ? 'border-l border-l-hairline' : ''
                    } ${idx === lastIdx ? 'pr-3 sm:pr-5' : ''}`}
                  >
                    {subject ? (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: colorOf(subject) }} />
                        {col.label}
                      </span>
                    ) : (
                      col.label
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const day = parseDt(row.dt);
              const idxPoint = indexOf(row.dt);
              const rowBorder = { borderBottomColor: gridColor };
              return (
                <tr key={row.dt} className="group">
                  <td
                    className="py-1.5 sm:py-2 pl-3 sm:pl-5 pr-1.5 sm:pr-2.5 text-left font-medium text-ink whitespace-nowrap bg-surface group-hover:bg-surface-soft sticky left-0 z-[5] border-b border-dashed"
                    style={rowBorder}
                  >
                    {formatTableDate(row.dt)}
                    {!isWeekly && day.isValid() && (
                      <span className="hidden sm:inline ml-1 text-muted font-sans">({WEEKDAY_LABELS[day.day()]})</span>
                    )}
                  </td>
                  <td className="py-1.5 sm:py-2 px-1.5 sm:px-2.5 text-right num whitespace-nowrap border-b border-dashed" style={rowBorder}>
                    {idxPoint ? (
                      <span className="inline-flex flex-col items-end leading-tight sm:flex-row sm:items-baseline sm:gap-1.5">
                        <span className="text-ink font-medium text-[11px] sm:text-xs">{formatIndexClose(idxPoint.close)}</span>
                        {idxPoint.changePct != null && (
                          <span className={`text-[10px] sm:text-[11px] ${signTextClass(idxPoint.changePct)}`}>
                            {idxPoint.changePct > 0 ? '+' : ''}
                            {idxPoint.changePct.toFixed(2)}%
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="text-muted">-</span>
                    )}
                  </td>
                  {visibleColumns.map((col, idx) => {
                    const val = readNet(row, col.key);
                    return (
                      <td
                        key={col.key}
                        className={`py-1.5 sm:py-2 px-1.5 sm:px-2.5 text-right num whitespace-nowrap border-b border-dashed ${valueClass(val)} ${
                          col.detail ? 'opacity-80' : ''
                        } ${idx === 0 || idx === firstDetailIdx ? 'border-l border-l-hairline' : ''} ${
                          idx === lastIdx ? 'pr-3 sm:pr-5' : ''
                        }`}
                        style={{ ...rowBorder, backgroundColor: heatBg(val, columnMaxAbs.get(col.key) ?? 0) }}
                      >
                        {formatTableCurrency(val)}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  const renderBody = () => {
    if (loading) {
      return <LoadingSpinner message="주체별 수급 이력을 불러오는 중입니다..." />;
    }
    if (error) {
      return <EmptyState title="수급 이력을 불러오지 못했습니다." description={error} />;
    }
    if (rows.length === 0) {
      return <EmptyState title="데이터가 없습니다." description="조회 기간을 넓혀 보세요." />;
    }
    return (
      <>
        {renderSummary()}
        {partialFailure && (
          <p className="text-[11px] text-muted">지수 또는 기간 합계 일부를 불러오지 못해 '-'로 표시했습니다.</p>
        )}
        {renderTable()}
      </>
    );
  };

  const hasRows = !loading && !error && rows.length > 0;

  return (
    <div className="bg-surface rounded-panel p-3 sm:p-5 border border-hairline space-y-3">
      {/* 조회 조건 요약 + 기관 상세 / CSV / 시장 선택 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] sm:text-xs font-mono text-muted truncate min-w-0">
          {market} · {isWeekly ? '주봉' : '일봉'} · {formatTableDate(startDate)} ~ {formatTableDate(endDate)}
          {hasRows && ` · ${rows.length}${unitLabel}`}
        </p>
        <div className="flex items-center gap-1.5 shrink-0 ml-auto">
          <button
            type="button"
            onClick={() => setShowDetail((v) => !v)}
            aria-pressed={showDetail}
            className="h-9 sm:h-8 px-2.5 flex items-center gap-1 rounded-pill border border-hairline text-xs font-medium text-ink bg-surface hover:border-ink transition cursor-pointer whitespace-nowrap"
            title={showDetail ? '기관 상세 열 접기' : '기관 상세 열 펼치기'}
          >
            {showDetail ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            기관 상세
          </button>
          <button
            type="button"
            onClick={downloadCsv}
            disabled={!hasRows}
            className="h-9 sm:h-8 px-2.5 flex items-center gap-1 rounded-pill border border-hairline text-xs font-medium text-ink bg-surface hover:border-ink transition cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
            title="현재 표를 CSV로 저장"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
          <MarketToggle value={market} onChange={setMarket} />
        </div>
      </div>

      {renderBody()}
    </div>
  );
};
