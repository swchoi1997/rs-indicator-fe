// 차트 러너 휴대폰 조작 (TODO 064): 왼쪽 아래 조이스틱, 오른쪽 화면 드래그 = 방향, 오른쪽 아래 점프 버튼(꾹 = 모아 뛰기)
import React, { useRef, useState } from 'react';
import { ArrowBigUp } from 'lucide-react';

interface Props {
  onStart: () => void;
  onStick: (x: number, y: number) => void; // x 오른쪽, y 앞 (−1~1)
  onLook: (dx: number, dy: number) => void; // 픽셀
  onJump: (down: boolean) => void;
  charge: number; // 0~1
}

const RADIUS = 48; // 조이스틱 반경 (px)

export const TouchControls: React.FC<Props> = ({ onStart, onStick, onLook, onJump, charge }) => {
  const stickId = useRef<number | null>(null);
  const lookId = useRef<number | null>(null);
  const lookLast = useRef({ x: 0, y: 0 });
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
      {/* 왼쪽: 조이스틱 (누른 자리가 중심) */}
      <div
        className="absolute left-0 bottom-0 w-1/2 h-3/4"
        onPointerDown={(e) => {
          onStart();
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
          <div className="absolute left-6 bottom-6 w-24 h-24 rounded-full border-2 border-ink/20 bg-canvas/20 pointer-events-none flex items-center justify-center text-[11px] text-ink/60">
            이동
          </div>
        )}
      </div>

      {/* 오른쪽: 끌어서 방향 */}
      <div
        className="absolute right-0 top-0 w-1/2 h-full"
        onPointerDown={(e) => {
          onStart();
          if (lookId.current !== null) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          lookId.current = e.pointerId;
          lookLast.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          if (lookId.current !== e.pointerId) return;
          onLook(e.clientX - lookLast.current.x, e.clientY - lookLast.current.y);
          lookLast.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={(e) => {
          if (lookId.current === e.pointerId) lookId.current = null;
        }}
        onPointerCancel={(e) => {
          if (lookId.current === e.pointerId) lookId.current = null;
        }}
      />

      {/* 점프 버튼: 꾹 누르면 게이지가 차고 떼면 뜀 */}
      <button
        type="button"
        aria-label="점프 (꾹 누르면 높이 뜀)"
        className="absolute right-5 bottom-6 w-20 h-20 rounded-full bg-canvas/80 border-2 border-ink/40 text-ink flex items-center justify-center overflow-hidden"
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          onStart();
          onJump(true);
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          onJump(false);
        }}
        onPointerCancel={() => onJump(false)}
      >
        <span className="absolute bottom-0 left-0 right-0 bg-(--color-notion-blue)/50" style={{ height: `${Math.round(charge * 100)}%` }} />
        <ArrowBigUp className="relative w-8 h-8" />
      </button>
    </div>
  );
};
