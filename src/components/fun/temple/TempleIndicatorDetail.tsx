// 지표 판 창 (TODO 101 C3): 회랑 판을 누르면 그 지표의 큰 그래프·최근 값·등락·날짜, 로그인했으면 "자세히 보기"로 그 지표 화면으로 (사원을 나감).
// 창 모양은 팻말 고르기 창과 같은 TempleSheet (variant chart): PC 는 가운데 창(Esc 로 닫기), 휴대폰은 화면 전체. 전체화면에서도 사원 층 안에 뜬다.
import React, { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import { TempleSheet } from './TempleSignPicker';
import { axisText, dotDate, normalize, sparkBars, sparkLine, type PanelSpec, type PanelState, type PanelView } from './templeIndicators';
import { FOCUS, toneClass } from '../../home/homeUi';

interface Props {
  spec: PanelSpec;
  state: PanelState | undefined;
  onClose: () => void;
  /** 그 지표 화면으로. 없으면(로그인 안 함) "자세히 보기"를 안 보임 */
  onOpen?: () => void;
}

/** 그래프 크기 (SVG 좌표): PC 는 넓게, 휴대폰은 덜 넓게 (글자가 너무 작아지지 않게) */
interface ChartBox {
  vw: number;
  vh: number;
  font: number;
  pad: { l: number; r: number; t: number; b: number };
}
const WIDE: ChartBox = { vw: 1000, vh: 420, font: 26, pad: { l: 24, r: 150, t: 24, b: 56 } };
const NARROW: ChartBox = { vw: 600, vh: 440, font: 26, pad: { l: 16, r: 120, t: 24, b: 56 } };

/** 등락 색 (첫 화면과 같은 빨강·파랑) */
const strokeTone = (v: number) => (v > 0 ? 'stroke-red-600 dark:stroke-red-400' : v < 0 ? 'stroke-blue-600 dark:stroke-blue-400' : 'stroke-muted');
const fillTone = (v: number) => (v > 0 ? 'fill-red-600 dark:fill-red-400' : v < 0 ? 'fill-blue-600 dark:fill-blue-400' : 'fill-muted');

/** 큰 그래프 (SVG): 선 또는 0 기준 막대, 오른쪽에 최고·최저, 아래에 처음·끝 날짜 */
const DetailChart: React.FC<{ view: PanelView; box: ChartBox; className: string }> = ({ view, box, className }) => {
  const { vw: VW, vh: VH, pad: PAD, font } = box;
  const chart = useMemo(() => {
    const vals = view.series.map((p) => p.value);
    const w = VW - PAD.l - PAD.r;
    const h = VH - PAD.t - PAD.b;
    const out: number[] = [];
    const { min, max } = normalize(vals);
    if (view.spark === 'bars') {
      const zeroY = sparkBars(vals, PAD.l, PAD.t, w, h, out);
      const bars: { x: number; y: number; w: number; h: number; s: number }[] = [];
      for (let i = 0; i < out.length; i += 5) bars.push({ x: out[i], y: out[i + 1], w: out[i + 2], h: Math.max(1, out[i + 3]), s: out[i + 4] });
      return { kind: 'bars' as const, bars, zeroY, min: Math.min(0, min), max: Math.max(0, max), trend: 0 };
    }
    sparkLine(vals, PAD.l, PAD.t, w, h, out);
    let d = '';
    for (let i = 0; i < out.length; i += 2) d += `${i === 0 ? 'M' : 'L'}${out[i].toFixed(1)},${out[i + 1].toFixed(1)}`;
    const end = { x: out[out.length - 2], y: out[out.length - 1] };
    return { kind: 'line' as const, d, end, min, max, trend: vals[vals.length - 1] - vals[0] };
  }, [view, VW, VH, PAD]);

  const first = view.series[0]?.date ?? '';
  const last = view.series[view.series.length - 1]?.date ?? '';
  if (view.series.length < 2) return <p className={`text-sm text-muted py-8 text-center ${className}`}>그래프로 보일 값이 부족합니다.</p>;
  return (
    <svg viewBox={`0 0 ${VW} ${VH}`} className={`w-full h-auto ${className}`} role="img" aria-label={`${dotDate(first)}부터 ${dotDate(last)}까지 그래프`}>
      {/* 위·아래 기준선 */}
      <line x1={PAD.l} x2={VW - PAD.r} y1={PAD.t} y2={PAD.t} className="stroke-hairline" strokeWidth={2} />
      <line x1={PAD.l} x2={VW - PAD.r} y1={VH - PAD.b} y2={VH - PAD.b} className="stroke-hairline" strokeWidth={2} />
      <text x={VW - PAD.r + 14} y={PAD.t + 10} className="fill-muted" fontSize={font}>
        {axisText(chart.max, view.unit)}
      </text>
      <text x={VW - PAD.r + 14} y={VH - PAD.b + 8} className="fill-muted" fontSize={font}>
        {axisText(chart.min, view.unit)}
      </text>
      {chart.kind === 'bars' ? (
        <>
          <line x1={PAD.l} x2={VW - PAD.r} y1={chart.zeroY} y2={chart.zeroY} className="stroke-muted" strokeWidth={2} />
          {chart.bars.map((b, i) => (
            <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} className={fillTone(b.s)} />
          ))}
        </>
      ) : (
        <>
          <path d={chart.d} fill="none" className={strokeTone(chart.trend)} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />
          <circle cx={chart.end.x} cy={chart.end.y} r={8} className={fillTone(chart.trend)} />
        </>
      )}
      <text x={PAD.l} y={VH - 14} className="fill-muted" fontSize={font}>
        {dotDate(first)}
      </text>
      <text x={VW - PAD.r} y={VH - 14} textAnchor="end" className="fill-muted" fontSize={font}>
        {dotDate(last)}
      </text>
    </svg>
  );
};

const TempleIndicatorDetail: React.FC<Props> = ({ spec, state, onClose, onOpen }) => {
  const view = state?.status === 'ok' ? state.view : null;
  return (
    <TempleSheet
      variant="chart"
      label={`${spec.title} 지표`}
      closeLabel="지표 창 닫기"
      onClose={onClose}
      data={{ 'data-temple-indicator': spec.key }}
      title={
        <div className="min-w-0">
          <h2 className="flex items-baseline gap-2 min-w-0">
            <span className="text-xl sm:text-2xl font-bold tracking-tight text-ink truncate">{spec.title}</span>
            <span className="text-xs text-muted shrink-0">{spec.section}</span>
          </h2>
          <p className="text-xs text-muted truncate">지표 회랑 · {view ? `${view.date} 기준` : '최근 값'} · 투자 권유가 아닙니다.</p>
        </div>
      }
    >
      <div className="space-y-4">
        {!state || state.status === 'loading' ? (
          <div className="space-y-3" aria-busy="true">
            <div className="h-10 w-48 rounded-md bg-surface-soft animate-pulse motion-reduce:animate-none" />
            <div className="h-[220px] sm:h-[300px] rounded-md bg-surface-soft animate-pulse motion-reduce:animate-none" />
          </div>
        ) : state.status === 'error' ? (
          <p role="alert" className="text-sm text-muted py-8 text-center">
            {spec.title}을(를) 불러오지 못했습니다. 잠시 뒤 다시 받아 옵니다.
          </p>
        ) : state.status === 'empty' || !view ? (
          <p className="text-sm text-muted py-8 text-center">데이터가 없습니다.</p>
        ) : (
          <>
            <div className="space-y-1">
              {view.label && <p className="text-sm text-muted">{view.label}</p>}
              <p className="text-3xl sm:text-4xl font-bold text-ink num tracking-tight">{view.value}</p>
              <p className={`text-sm num ${toneClass(view.change)}`}>{view.changeText}</p>
              {view.sub && <p className="text-sm text-muted">{view.sub}</p>}
            </div>
            <DetailChart view={view} box={NARROW} className="md:hidden" />
            <DetailChart view={view} box={WIDE} className="hidden md:block" />
          </>
        )}
        {onOpen && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onOpen}
              className={`h-12 sm:h-10 px-4 inline-flex items-center gap-2 rounded-pill border border-hairline text-ink hover:bg-surface-soft cursor-pointer ${FOCUS}`}
            >
              자세히 보기
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </TempleSheet>
  );
};

export default TempleIndicatorDetail;
