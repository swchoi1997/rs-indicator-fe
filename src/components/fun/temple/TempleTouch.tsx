// 주식 기도원 휴대폰 조작 (TODO 066, 배치는 TODO 095): 화면 전체를 덮는 한 층에서 손가락마다(pointerId) 따로 처리한다.
// - 조이스틱: 아래 60% 중 엄지 쪽 절반(오른손잡이 = 왼쪽)을 누르면 그 자리가 중심
// - 그 밖의 빈 곳: 끌면 카메라, 짧게 누르면 영차, 두 손가락 = 벌리기/좁히기 확대
// 행동 버튼(영차·점프·롱·숏)은 TempleView 가 이 층 위에 그려서, 버튼에서 시작한 누르기는 여기로 오지 않는다 (카메라가 안 돎)
import React, { useRef, useState } from 'react';
import { inStickZone, type TouchHand } from './templeModel';

interface Props {
  hand: TouchHand;
  /** 쉬는 '이동' 동그라미의 바깥 모서리·아래 여백 (CSS 길이, 전체화면이면 안전 영역 포함) */
  padSide: string;
  padBottom: string;
  onStick: (x: number, y: number) => void; // x 오른쪽, y 앞 (−1~1)
  onLook: (dx: number, dy: number) => void; // px
  onTap: (x: number, y: number) => void; // 장면 기준 px
  onZoom: (delta: number) => void; // 두 손가락 벌리기/좁히기 (TODO 089): scene.zoom 과 같은 단위 (카메라 거리 배율 − 1)
}

const RADIUS = 48;
const TAP_SLOP = 8;
/** 조이스틱(또는 카메라) 손가락을 막 놓고 이 시간(ms) 안에 거의 안 움직였는데 두 번째 손가락이 오면 두 손가락 확대로 본다 */
const PINCH_JOIN_MS = 250;

/** 조이스틱이 아닌 손가락 (1개 = 카메라 끌기·누르기, 2개 이상 = 확대). x·y 는 마지막 자리, sx·sy 는 처음 자리 (화면 px) */
interface Finger {
  x: number;
  y: number;
  sx: number;
  sy: number;
  at: number;
  moved: boolean;
}

/** 조이스틱 손가락: ox·oy = 중심(덮개 안 px), cx·cy = 지금 자리(화면 px) */
interface Stick {
  id: number;
  ox: number;
  oy: number;
  cx: number;
  cy: number;
  at: number;
  moved: boolean;
}

const firstTwo = (m: Map<number, Finger>): [Finger, Finger] | null => {
  const it = m.values();
  const a = it.next();
  const b = it.next();
  return a.done || b.done ? null : [a.value, b.value];
};

const gap = (pair: [Finger, Finger]) => Math.hypot(pair[0].x - pair[1].x, pair[0].y - pair[1].y);

export const TempleTouch: React.FC<Props> = ({ hand, padSide, padBottom, onStick, onLook, onTap, onZoom }) => {
  const stickRef = useRef<Stick | null>(null);
  const fingers = useRef(new Map<number, Finger>());
  const multi = useRef(false); // 이번 손짓에 손가락이 두 개 이상 있었나 (있었으면 누르기 = 영차 안 함)
  const pinchDist = useRef(0);
  const [stick, setStick] = useState<{ ox: number; oy: number; dx: number; dy: number } | null>(null);

  const endStick = () => {
    stickRef.current = null;
    setStick(null);
    onStick(0, 0);
  };

  const addFinger = (id: number, f: Finger) => {
    fingers.current.set(id, f);
    const pair = firstTwo(fingers.current);
    if (pair) {
      // 두 번째 손가락: 카메라 끌기·누르기를 멈추고 확대로
      multi.current = true;
      pinchDist.current = gap(pair);
    }
  };

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const now = performance.now();
    const r = e.currentTarget.getBoundingClientRect();
    const lx = e.clientX - r.left;
    const ly = e.clientY - r.top;
    const st = stickRef.current;

    if (!st && r.width > 0 && r.height > 0 && inStickZone(lx / r.width, ly / r.height, hand)) {
      // 다른 빈 곳을 막 눌렀다면(아직 안 움직임) 두 손가락 확대로 본다
      const only = fingers.current.size === 1 ? fingers.current.values().next().value : undefined;
      const joinPinch = only !== undefined && !only.moved && now - only.at < PINCH_JOIN_MS;
      if (!joinPinch) {
        stickRef.current = { id: e.pointerId, ox: lx, oy: ly, cx: e.clientX, cy: e.clientY, at: now, moved: false };
        setStick({ ox: lx, oy: ly, dx: 0, dy: 0 });
        return;
      }
    }

    // 조이스틱을 막 누르자마자 다른 손가락이 오면 걷기가 아니라 두 손가락 확대
    if (st && !st.moved && now - st.at < PINCH_JOIN_MS && fingers.current.size === 0) {
      endStick();
      fingers.current.set(st.id, { x: st.cx, y: st.cy, sx: st.cx, sy: st.cy, at: st.at, moved: true });
    }
    addFinger(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, at: now, moved: false });
  };

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = stickRef.current;
    if (st && st.id === e.pointerId) {
      const r = e.currentTarget.getBoundingClientRect();
      let dx = e.clientX - r.left - st.ox;
      let dy = e.clientY - r.top - st.oy;
      const len = Math.hypot(dx, dy);
      if (len > TAP_SLOP) st.moved = true;
      if (len > RADIUS) {
        dx = (dx / len) * RADIUS;
        dy = (dy / len) * RADIUS;
      }
      st.cx = e.clientX;
      st.cy = e.clientY;
      setStick({ ox: st.ox, oy: st.oy, dx, dy });
      onStick(dx / RADIUS, -dy / RADIUS);
      return;
    }
    const f = fingers.current.get(e.pointerId);
    if (!f) return;
    const px = f.x;
    const py = f.y;
    f.x = e.clientX;
    f.y = e.clientY;
    const pair = firstTwo(fingers.current);
    if (pair) {
      const d = gap(pair);
      if (pinchDist.current > 0 && d > 0) onZoom(pinchDist.current / d - 1); // 벌리면 d 가 커져 카메라 거리 줄어듦 = 확대
      pinchDist.current = d;
      return;
    }
    if (!f.moved && Math.hypot(e.clientX - f.sx, e.clientY - f.sy) > TAP_SLOP) f.moved = true;
    if (f.moved) onLook(e.clientX - px, e.clientY - py);
  };

  const onEnd = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    if (stickRef.current?.id === e.pointerId) {
      endStick();
      return;
    }
    const f = fingers.current.get(e.pointerId);
    if (!f) return;
    fingers.current.delete(e.pointerId);
    if (!cancelled && !f.moved && !multi.current && fingers.current.size === 0) {
      const r = e.currentTarget.getBoundingClientRect();
      onTap(e.clientX - r.left, e.clientY - r.top);
    }
    const pair = firstTwo(fingers.current);
    pinchDist.current = pair ? gap(pair) : 0;
    if (fingers.current.size === 0) multi.current = false;
  };

  const side = hand === 'right' ? 'left' : 'right';

  return (
    <div
      className="absolute inset-0 z-10 select-none touch-none"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={(e) => onEnd(e, false)}
      onPointerCancel={(e) => onEnd(e, true)}
    >
      {stick ? (
        <div className="absolute pointer-events-none" style={{ left: stick.ox - RADIUS, top: stick.oy - RADIUS, width: RADIUS * 2, height: RADIUS * 2 }}>
          <div className="absolute inset-0 rounded-full border-2 border-ink/30 bg-canvas/30" />
          <div className="absolute w-12 h-12 rounded-full bg-ink/60" style={{ left: RADIUS - 24 + stick.dx, top: RADIUS - 24 + stick.dy }} />
        </div>
      ) : (
        // 쉬는 자리 안내: 엄지 쪽 아래 모서리 (이 근처 아래 60% 어디를 눌러도 조이스틱)
        <div
          className="absolute w-24 h-24 rounded-full border-2 border-ink/20 bg-canvas/20 pointer-events-none flex items-center justify-center text-[11px] text-ink/70"
          style={{ [side]: padSide, bottom: padBottom }}
          aria-hidden="true"
        >
          이동
        </div>
      )}
    </div>
  );
};
