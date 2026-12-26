// 날짜별 선 하나 (TODO 125): 마우스를 올리거나 손을 대면 그날 값을 보여 줌
import React, { useId } from 'react';
import { koreanDate, type DatedValue } from './homeModel';
import { TONE, linePath, nearestIndex, useCrosshair, useWidth, type Tone } from './chartUtils';

const TOP = 6;
const RIGHT = 6;

export const TrendChart: React.FC<{
  points: DatedValue[];
  height: number;
  tone: Tone;
  label: string;
  format: (v: number) => string;
  area?: boolean;
  axis?: boolean;
  /** 1년이 넘는 그래프는 날짜에 연도를 붙임 */
  withYear?: boolean;
}> = ({ points, height, tone, label, format, area = false, axis = false, withYear = false }) => {
  const { ref, width } = useWidth<HTMLDivElement>();
  const gradientId = `trend${useId().replace(/\W/g, '')}`;
  const dateText = (d: string) => (withYear ? `${d.slice(0, 4)}년 ${koreanDate(d)}` : koreanDate(d));

  const bottom = height - (axis ? 22 : 6);
  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const range = Math.max(...values) - min || 1;
  const xs = points.map((_, i) => (points.length > 1 ? (i / (points.length - 1)) * (width - RIGHT) : 0));
  const { active, handlers } = useCrosshair<HTMLDivElement>((x) => (points.length > 0 ? nearestIndex(xs, x) : null));
  const y = (v: number) => bottom - ((v - min) / range) * (bottom - TOP);
  const path = linePath(points.map((p, i) => [xs[i], y(p.value)]));
  const last = points.length - 1;
  const at = active !== null && active <= last ? active : null;
  const dot = at ?? last;

  return (
    <div
      ref={ref}
      style={{ height }}
      className="relative w-full touch-pan-y"
      {...handlers}
    >
      {width > 0 && points.length > 1 && (
        <svg width={width} height={height} role="img" aria-label={label} className={`block overflow-visible ${TONE[tone]}`}>
          {area && (
            <>
              <defs>
                <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0" stopColor="currentColor" stopOpacity="0.2" />
                  <stop offset="1" stopColor="currentColor" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d={`${path}L${xs[last]},${bottom}L0,${bottom}Z`} fill={`url(#${gradientId})`} />
            </>
          )}
          {at !== null && <line x1={xs[at]} x2={xs[at]} y1={0} y2={bottom} className="stroke-subtle" />}
          <path d={path} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          <circle cx={xs[dot]} cy={y(points[dot].value)} r={4} fill="currentColor" className="stroke-surface" strokeWidth={2} />
          {axis &&
            [0, Math.floor(last / 2), last].map((i, k) => (
              <text key={k} x={xs[i]} y={height - 4} textAnchor={(['start', 'middle', 'end'] as const)[k]} className="fill-muted text-xs num">
                {dateText(points[i].date)}
              </text>
            ))}
        </svg>
      )}
      {at !== null && (
        <Tip x={xs[at]} width={width}>
          {dateText(points[at].date)}
          <b className="block font-semibold">{format(points[at].value)}</b>
        </Tip>
      )}
    </div>
  );
};

// 이보다 좁은 그래프는 십자선 옆에 말풍선 자리가 없음
const TIP_SIDE_MIN = 260;

/** 십자선 말풍선: 오른쪽 절반에서는 왼쪽에 붙임. 좁은 그래프에서는 십자선 위에 겹쳐 그래프 밖으로 나가지 않게 함 */
const tipStyle = (x: number, width: number): React.CSSProperties => {
  if (width < TIP_SIDE_MIN) return { left: x, transform: `translateX(-${(x / width) * 100}%)` };
  return x > width / 2 ? { right: width - x + 10 } : { left: x + 10 };
};

export const Tip: React.FC<{ x: number; width: number; children: React.ReactNode }> = ({ x, width, children }) => (
  <div
    className="absolute top-0 z-10 pointer-events-none rounded-md bg-ink text-canvas text-xs num px-2.5 py-1.5 whitespace-nowrap"
    style={tipStyle(x, width)}
  >
    {children}
  </div>
);
