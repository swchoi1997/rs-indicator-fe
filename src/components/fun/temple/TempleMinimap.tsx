// 주식 기도원 작은 지도 (TODO 101 B4): 게이지 카드 아래, 접을 수 있음.
// 방·정원·회랑·갈림길·앞마당 테두리 + 나(파랑)·다른 개미(회색) 점. 점은 0.2초마다 장면에서 읽어 SVG 원 속성만 바꿈 (React 다시 그리기 없음).
// 색은 테마 토큰(currentColor)이라 라이트·다크 모두 따로 칠할 것 없음. 접힘은 이 브라우저에 기억.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Map as MapIcon } from 'lucide-react';
import { MAP_AREAS, TP_PADS, ZONE_LABEL, mapPoint, type Zone } from './templeWorld';

const MAP_KEY = 'temple.minimap';
/** 지도 상자 (px, viewBox). 걷는 곳 전체(templeWorld.MAP_BOUNDS, 124 × 120 m)가 거의 정사각형이라 정사각형 */
const SIZE = 120;
const MAX_DOTS = 128;
const TICK_MS = 200;

/** 기억한 접힘 상태, 없으면 기본값 (휴대폰은 접힘: 좁은 화면을 가리지 않게) */
const readOpen = (fallback: boolean): boolean => {
  try {
    const v = localStorage.getItem(MAP_KEY);
    return v === null ? fallback : v !== 'closed';
  } catch (err) {
    console.error('작은 지도 상태를 읽지 못했습니다:', err);
    return fallback;
  }
};

const writeOpen = (open: boolean) => {
  try {
    localStorage.setItem(MAP_KEY, open ? 'open' : 'closed');
  } catch (err) {
    console.error('작은 지도 상태를 저장하지 못했습니다:', err);
  }
};

interface Props {
  /** 점 읽기: out 에 [x, z] (cm) 씩, 나를 맨 앞에. 쓴 수를 돌려줌 */
  readDots: (out: Float32Array) => number;
  zone: Zone;
  /** 기억한 상태가 없을 때 펼쳐 둘지 */
  defaultOpen: boolean;
  className?: string;
}

export const TempleMinimap: React.FC<Props> = ({ readDots, zone, defaultOpen, className }) => {
  const [open, setOpen] = useState(() => readOpen(defaultOpen));
  const dotsRef = useRef<SVGGElement>(null);
  const readRef = useRef(readDots);
  useEffect(() => {
    readRef.current = readDots;
  }, [readDots]);

  // 테두리·발판 (한 번만 계산)
  const areas = useMemo(
    () =>
      MAP_AREAS.map((a, i) => {
        const p0 = mapPoint(a.rect.x0, a.rect.z0, SIZE, SIZE);
        const p1 = mapPoint(a.rect.x1, a.rect.z1, SIZE, SIZE);
        return { key: i, zone: a.zone, x: p0.x, y: p0.y, w: p1.x - p0.x, h: p1.y - p0.y };
      }),
    [],
  );
  const pads = useMemo(
    () =>
      TP_PADS.map((p, i) => {
        const c = mapPoint((p.rect.x0 + p.rect.x1) / 2, (p.rect.z0 + p.rect.z1) / 2, SIZE, SIZE);
        return { key: i, x: c.x, y: c.y };
      }),
    [],
  );

  // 점: 미리 만든 원을 돌려 씀 (0.2초마다 cx·cy·보임만 바꿈)
  useEffect(() => {
    if (!open) return;
    const g = dotsRef.current;
    if (!g) return;
    const buf = new Float32Array(MAX_DOTS * 2);
    const tick = () => {
      if (document.hidden) return;
      const n = readRef.current(buf);
      const circles = g.children;
      // 첫 점(나)은 맨 끝 원 (맨 위에 그려짐), 나머지는 앞에서부터
      for (let i = 0; i < MAX_DOTS; i++) {
        const c = circles[i === 0 ? MAX_DOTS - 1 : i - 1];
        if (!c) continue;
        if (i < n) {
          const p = mapPoint(buf[i * 2], buf[i * 2 + 1], SIZE, SIZE);
          c.setAttribute('cx', p.x.toFixed(1));
          c.setAttribute('cy', p.y.toFixed(1));
          c.setAttribute('visibility', 'visible');
        } else {
          c.setAttribute('visibility', 'hidden');
        }
      }
      g.setAttribute('data-dots', String(n));
    };
    tick();
    const t = window.setInterval(tick, TICK_MS);
    return () => window.clearInterval(t);
  }, [open]);

  const toggle = () => {
    setOpen((cur) => {
      writeOpen(!cur);
      return !cur;
    });
  };

  return (
    <div className={`pointer-events-auto rounded-md bg-canvas/85 text-ink ${className ?? ''}`} data-temple-minimap={open ? 'open' : 'closed'}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={open ? '작은 지도 접기' : '작은 지도 펼치기'}
        className="w-full min-h-11 px-3 inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer"
      >
        <MapIcon className="w-3.5 h-3.5" aria-hidden="true" />
        <span>지도</span>
        <span className="font-normal text-muted">· {ZONE_LABEL[zone]}</span>
        {open ? <ChevronUp className="w-3.5 h-3.5 ml-auto" aria-hidden="true" /> : <ChevronDown className="w-3.5 h-3.5 ml-auto" aria-hidden="true" />}
      </button>
      {open && (
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="block w-full h-auto px-2 pb-2" role="img" aria-label={`작은 지도: 지금 ${ZONE_LABEL[zone]}`}>
          <g className="text-muted">
            {areas.map((a) => (
              <rect
                key={a.key}
                x={a.x}
                y={a.y}
                width={a.w}
                height={a.h}
                rx={1.5}
                fill="currentColor"
                fillOpacity={a.zone === zone ? 0.28 : a.zone === 'garden' ? 0.05 : 0.1}
                stroke="currentColor"
                strokeOpacity={0.55}
                strokeWidth={0.8}
              />
            ))}
          </g>
          <g className="text-muted">
            {pads.map((p) => (
              <rect key={p.key} x={p.x - 1.6} y={p.y - 1.6} width={3.2} height={3.2} transform={`rotate(45 ${p.x} ${p.y})`} fill="currentColor" fillOpacity={0.7} />
            ))}
          </g>
          {/* 다른 개미 먼저, 나는 맨 끝 원 (맨 위에 보이게) */}
          <g ref={dotsRef} data-dots="0">
            {Array.from({ length: MAX_DOTS }, (_, i) =>
              i === MAX_DOTS - 1 ? (
                <circle key={i} r={3} visibility="hidden" className="fill-(--color-notion-blue) stroke-canvas" strokeWidth={1.2} />
              ) : (
                <circle key={i} r={1.8} visibility="hidden" className="fill-ink/60" />
              ),
            )}
          </g>
        </svg>
      )}
    </div>
  );
};
