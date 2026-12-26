// 한국장 하루 (TODO 125): 장중 지수와 주체별 순매수 세 줄이 같은 시간축을 씀.
// 산 쪽 빨강, 판 쪽 파랑, 세 줄은 눈금이 같아 크기를 비교할 수 있음
import React, { useId } from 'react';
import { flowSentence, formatFlow, sessionRatio, sharedFlowScale, type DayFlow, type DayFlowRow } from './homeModel';
import { FOCUS, toneClass } from './homeUi';
import { useIsMobile } from '../../hooks/useIsMobile';
import { PHONE_MAX, TONE, linePath, nearestIndex, toneOf, useCrosshair, useWidth } from './chartUtils';
import { Tip } from './TrendChart';

const LABEL_W = 108;
const DOT = 6;
const ROW_PAD = 6;
// 휴대폰에서는 한 화면에 더 들어오게 낮춤
const SIZE = { index: 190, rows: 118, minRow: 34 };
const SIZE_MOBILE = { index: 120, rows: 54, minRow: 20 };

const formatIndex = (v: number) => v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const IndexLine: React.FC<{ flow: DayFlow; xs: number[]; plot: number; width: number; active: number | null; title: string; height: number }> = ({ flow, xs, plot, width, active, title, height }) => {
  const gradientId = `day${useId().replace(/\W/g, '')}`;
  const values = flow.index.filter((v): v is number => v !== null);
  const scale = flow.prevClose === null ? values : [...values, flow.prevClose];
  const min = Math.min(...scale);
  const range = Math.max(...scale) - min || 1;
  const bottom = height - 6;
  const y = (v: number) => bottom - ((v - min) / range) * (bottom - 6);
  const points = flow.index.map((v, i): [number, number] | null => (v === null ? null : [xs[i], y(v)]));
  const drawn = points.filter((p): p is [number, number] => p !== null);
  const path = linePath(points);
  const end = drawn[drawn.length - 1];
  const dot = (active !== null && points[active]) || end;
  const tone = flow.prevClose === null ? 'neutral' : toneOf(values[values.length - 1] - flow.prevClose);
  const activeValue = active === null ? null : flow.index[active];
  // 전날 종가 글씨가 그림 밖으로 나가지 않게
  const baseY = flow.prevClose === null ? 0 : y(flow.prevClose);
  const noteY = Math.min(Math.max(baseY, 24), height - 4);

  return (
    <div className="relative" style={{ height: height }}>
      <svg width={width} height={height} role="img" aria-label={`${title} 장중 흐름`} className={`block overflow-visible ${TONE[tone]}`}>
        <defs>
          <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity="0.2" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${path}L${end[0]},${bottom}L${drawn[0][0]},${bottom}Z`} fill={`url(#${gradientId})`} />
        {flow.prevClose !== null && (
          <>
            <line x1={0} x2={plot} y1={baseY} y2={baseY} className="stroke-subtle" strokeDasharray="2 4" />
            <text x={plot + DOT + 10} y={noteY - 14} className="fill-muted text-xs">
              전날 종가
            </text>
            <text x={plot + DOT + 10} y={noteY + 2} className="fill-muted text-xs num">
              {formatIndex(flow.prevClose)}
            </text>
          </>
        )}
        {active !== null && <line x1={xs[active]} x2={xs[active]} y1={0} y2={height} className="stroke-subtle" />}
        <path d={path} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={dot[0]} cy={dot[1]} r={4} fill="currentColor" className="stroke-surface" strokeWidth={2} />
      </svg>
      {active !== null && (
        <Tip x={xs[active]} width={width}>
          {flow.times[active]}
          <b className="block font-semibold">{activeValue === null ? '값 없음' : `${title} ${formatIndex(activeValue)}`}</b>
        </Tip>
      )}
    </div>
  );
};

const FlowAmount: React.FC<{ label: string; value: number; pension?: number }> = ({ label, value, pension }) => (
  <div className="min-w-0 leading-tight">
    <span className="block text-[13px] text-muted">{label}</span>
    <span className={`block text-[17px] font-semibold num whitespace-nowrap ${toneClass(value)}`}>{formatFlow(value)}</span>
    {pension !== undefined && (
      <span className="block text-xs text-muted whitespace-nowrap">
        연기금 <span className={`num ${toneClass(pension)}`}>{formatFlow(pension)}</span>
      </span>
    )}
  </div>
);

const FlowRow: React.FC<{ row: DayFlowRow; xs: number[]; plot: number; unit: number; minHeight: number; active: number | null; pension?: DayFlow['pension'] }> = ({ row, xs, plot, unit, minHeight, active, pension }) => {
  const clipId = `flow${useId().replace(/\W/g, '')}`;
  const { values } = row;
  const shown = active === null ? row.total : values[active];
  const { min, max } = sharedFlowScale([values]);
  const height = Math.max(minHeight, (max - min) * unit + ROW_PAD * 2);
  const zero = (height - (max - min) * unit) / 2 + max * unit;
  const y = (v: number) => zero - v * unit;
  const path = linePath(values.map((v, i) => [xs[i], y(v)]));
  const last = values.length - 1;
  const dot = active ?? last;
  const halves = [
    { id: `${clipId}u`, top: -DOT, h: zero + DOT, tone: TONE.up },
    { id: `${clipId}d`, top: zero, h: height - zero + DOT, tone: TONE.down },
  ];

  return (
    <div className="flex items-center gap-2.5 py-0.5 sm:py-1.5">
      <div className="shrink-0" style={{ width: plot + DOT, height }}>
        <svg width={plot + DOT} height={height} role="img" aria-label={`${row.label} 순매수 흐름`} className="block overflow-visible">
          {halves.map((h) => (
            <g key={h.id} className={h.tone}>
              <clipPath id={h.id}>
                <rect x={-DOT} y={h.top} width={plot + DOT * 2} height={h.h} />
              </clipPath>
              <g clipPath={`url(#${h.id})`}>
                <path d={`${path}L${xs[last]},${zero}L${xs[0]},${zero}Z`} fill="currentColor" opacity={0.16} />
                <path d={path} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" />
              </g>
            </g>
          ))}
          <line x1={0} x2={plot} y1={zero} y2={zero} className="stroke-subtle" strokeDasharray="2 4" />
          {active !== null && <line x1={xs[active]} x2={xs[active]} y1={0} y2={height} className="stroke-subtle" />}
          <g className={TONE[toneOf(values[dot])]}>
            <circle cx={xs[dot]} cy={y(values[dot])} r={4} fill="currentColor" className="stroke-surface" strokeWidth={2} />
          </g>
        </svg>
      </div>
      <FlowAmount label={row.label} value={shown} pension={pension && (active === null ? pension.total : pension.values[active])} />
    </div>
  );
};

export const DayFlowChart: React.FC<{
  flow: DayFlow;
  title: string;
  onOpenFlow: () => void;
  /** 장중 지수가 아직 없을 때 대신 보여 줄 그래프 */
  indexFallback: React.ReactNode;
}> = ({ flow, title, onOpenFlow, indexFallback }) => {
  const { ref, width } = useWidth<HTMLDivElement>();
  const size = useIsMobile(PHONE_MAX) ? SIZE_MOBILE : SIZE;
  const plot = Math.max(0, width - LABEL_W);
  const xs = flow.times.map((t) => sessionRatio(t) * plot);
  const { active: activeState, handlers } = useCrosshair<HTMLDivElement>((x) => (xs.length > 0 ? nearestIndex(xs, x) : null));
  const active = activeState !== null && activeState < xs.length ? activeState : null;
  const { min, max } = sharedFlowScale(flow.rows.map((r) => r.values));
  const unit = max > min ? size.rows / (max - min) : 0;
  const pensionOf = (row: DayFlowRow) => (row.key === 'institution' ? flow.pension : undefined);
  const hasIndex = flow.index.some((v) => v !== null);

  return (
    <div>
      {!hasIndex && indexFallback}
      <div
        ref={ref}
        className="touch-pan-y"
        {...handlers}
      >
        {width > 0 && hasIndex && <IndexLine flow={flow} xs={xs} plot={plot} width={width} active={active} title={title} height={size.index} />}
        <div className="flex flex-wrap items-center justify-between gap-x-3 -mt-2 -mb-1.5 max-[374px]:mb-0.5 sm:mt-4 sm:mb-1">
          <h3>
            <button type="button" onClick={onOpenFlow} className={`min-h-11 sm:min-h-8 text-[15px] font-semibold text-ink hover:underline underline-offset-4 cursor-pointer ${FOCUS}`}>
              누가 사고 팔았나
            </button>
          </h3>
          {/* 문장이 두 줄로 넘어간 화면에서 값을 읽는 동안 아래 줄이 움직이지 않게 자리를 남김 */}
          <span className="grid max-[374px]:-mt-2.5 pointer-events-none text-[13px] text-muted num">
            <span className={`col-start-1 row-start-1 ${active === null ? '' : 'invisible'}`}>{flowSentence(flow.rows)}</span>
            {active !== null && <span className="col-start-1 row-start-1 sm:text-right">{flow.times[active]}까지 합계</span>}
          </span>
        </div>
        {xs.length > 0 ? (
          width > 0 && (
            <>
              {flow.rows.map((row) => (
                <FlowRow key={row.key} row={row} xs={xs} plot={plot} unit={unit} minHeight={size.minRow} active={active} pension={pensionOf(row)} />
              ))}
              <div className="flex justify-between text-xs text-muted num" style={{ width: plot }}>
                <span>09:00</span>
                <span>12:20</span>
                <span>15:40</span>
              </div>
            </>
          )
        ) : (
          <>
            <div className="grid grid-cols-3 gap-3 py-2">
              {flow.rows.map((row) => (
                <FlowAmount key={row.key} label={row.label} value={row.total} pension={pensionOf(row)?.total} />
              ))}
            </div>
            <p className="text-xs text-muted">장이 열리면(09:00) 흐름을 그립니다.</p>
          </>
        )}
      </div>
    </div>
  );
};
