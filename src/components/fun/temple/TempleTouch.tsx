// 주식 기도원 휴대폰 조작 (TODO 066): 오른쪽 아래 조이스틱, 왼쪽 끌기 = 카메라, 왼쪽 짧게 누르기 = 사람 고르기/영차 (점프·외치기 버튼은 왼쪽 아래)
import React, { useRef, useState } from 'react';

interface Props {
  onStick: (x: number, y: number) => void; // x 오른쪽, y 앞 (−1~1)
  onLook: (dx: number, dy: number) => void; // px
  onTap: (x: number, y: number) => void; // 장면 기준 px
  onZoom: (delta: number) => void; // 두 손가락 벌리기/좁히기 (TODO 089): scene.zoom 과 같은 단위 (카메라 거리 배율 − 1)
}

const RADIUS = 48;
const TAP_SLOP = 8;

export const TempleTouch: React.FC<Props> = ({ onStick, onLook, onTap, onZoom }) => {
  const stickId = useRef<number | null>(null);
  const look = useRef<{ id: number; x: number; y: number; sx: number; sy: number; moved: boolean } | null>(null);
  // 왼쪽 영역의 손가락들 (두 개가 되면 핀치 확대)
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const pinchDist = useRef(0);
  const [stick, setStick] = useState<{ ox: number; oy: number; dx: number; dy: number } | null>(null);

  const stickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickId.current !== e.pointerId || !stick) return;
    const r = e.currentTarget.getBoundingClientRect();
    let dx = e.clientX - r.left - stick.ox;
    let dy = e.clientY - r.top - stick.oy;
    const len = Math.hypot(dx, dy);
    if (len > RADIUS) {
      dx = (dx / len) * RADIUS;
      dy = (dy / len) * RADIUS;
    }
    setStick({ ...stick, dx, dy });
    onStick(dx / RADIUS, -dy / RADIUS);
  };
  const stickEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickId.current !== e.pointerId) return;
    stickId.current = null;
    setStick(null);
    onStick(0, 0);
  };

  return (
    <div className="absolute inset-0 z-10 select-none touch-none">
      {/* 오른쪽 아래: 조이스틱 (누른 자리가 중심) */}
      <div
        className="absolute right-0 bottom-0 w-1/2 h-2/3"
        onPointerDown={(e) => {
          if (stickId.current !== null) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          stickId.current = e.pointerId;
          const r = e.currentTarget.getBoundingClientRect();
          setStick({ ox: e.clientX - r.left, oy: e.clientY - r.top, dx: 0, dy: 0 });
        }}
        onPointerMove={stickMove}
        onPointerUp={stickEnd}
        onPointerCancel={stickEnd}
      >
        {stick ? (
          <div className="absolute pointer-events-none" style={{ left: stick.ox - RADIUS, top: stick.oy - RADIUS, width: RADIUS * 2, height: RADIUS * 2 }}>
            <div className="absolute inset-0 rounded-full border-2 border-ink/30 bg-canvas/30" />
            <div className="absolute w-12 h-12 rounded-full bg-ink/60" style={{ left: RADIUS - 24 + stick.dx, top: RADIUS - 24 + stick.dy }} />
          </div>
        ) : (
          <div className="absolute right-5 bottom-5 w-24 h-24 rounded-full border-2 border-ink/20 bg-canvas/20 pointer-events-none flex items-center justify-center text-[11px] text-ink/70">
            이동
          </div>
        )}
      </div>

      {/* 왼쪽: 끌면 카메라, 짧게 누르면 고르기 */}
      <div
        className="absolute left-0 top-0 w-1/2 h-full"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pts.current.size === 2) {
            // 두 번째 손가락: 카메라 끌기·누르기를 멈추고 핀치로
            const [a, b] = [...pts.current.values()];
            pinchDist.current = Math.hypot(a.x - b.x, a.y - b.y);
            if (look.current) look.current.moved = true;
            return;
          }
          if (look.current) return;
          look.current = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false };
        }}
        onPointerMove={(e) => {
          const p = pts.current.get(e.pointerId);
          if (p) {
            p.x = e.clientX;
            p.y = e.clientY;
          }
          if (pts.current.size >= 2) {
            const [a, b] = [...pts.current.values()];
            const d = Math.hypot(a.x - b.x, a.y - b.y);
            if (pinchDist.current > 0 && d > 0) onZoom(pinchDist.current / d - 1); // 벌리면 d 가 커져 카메라 거리 줄어듦 = 확대
            pinchDist.current = d;
            return;
          }
          const l = look.current;
          if (!l || l.id !== e.pointerId) return;
          if (!l.moved && Math.hypot(e.clientX - l.sx, e.clientY - l.sy) > TAP_SLOP) l.moved = true;
          if (l.moved) onLook(e.clientX - l.x, e.clientY - l.y);
          l.x = e.clientX;
          l.y = e.clientY;
        }}
        onPointerUp={(e) => {
          pts.current.delete(e.pointerId);
          pinchDist.current = 0;
          const l = look.current;
          if (!l || l.id !== e.pointerId) return;
          look.current = null;
          if (!l.moved) {
            const stage = e.currentTarget.parentElement?.getBoundingClientRect();
            if (stage) onTap(e.clientX - stage.left, e.clientY - stage.top);
          }
        }}
        onPointerCancel={(e) => {
          pts.current.delete(e.pointerId);
          pinchDist.current = 0;
          if (look.current?.id === e.pointerId) look.current = null;
        }}
      />
    </div>
  );
};
