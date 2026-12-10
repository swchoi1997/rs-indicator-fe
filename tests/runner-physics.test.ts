/**
 * 차트 러너 물리 (TODO 064): 걷기, 막힘, 착지, 모아 뛰기, 떨어짐
 */

import { describe, it, expect } from './harness.ts';
import { buildCandles, type OhlcPoint } from '../src/components/fun/runner/runnerModel.ts';
import {
  CLIMB_LIMIT,
  MAX_JUMP_HEIGHT,
  PHYS,
  buildWorld,
  createPlayer,
  jumpPeak,
  jumpVelocity,
  stepPlayer,
  surfaceBelow,
  tryJump,
  type Player,
  type World,
} from '../src/components/fun/runner/physics.ts';

const bar = (i: number, o: number, h: number, l: number, c: number): OhlcPoint => ({ date: String(20200101 + i), open: o, high: h, low: l, close: c });
const DT = 1 / 120;
const NONE = { x: 0, z: 0, speedFactor: 1 };

function run(p: Player, w: World, seconds: number, input = NONE) {
  let landedFloor = 0;
  let maxY = p.y;
  for (let t = 0; t < seconds; t += DT) {
    const landed = stepPlayer(p, input, DT, w);
    if (landed?.kind === 'floor') landedFloor += 1;
    maxY = Math.max(maxY, p.y);
  }
  return { landedFloor, maxY };
}

// 평평한 캔들 3개 → 높은 캔들 → 다시 평평 (윗꼬리 없음, 몸통 높이 차이 = 오르막)
const flat = (i: number, v: number) => bar(i, v, v, v, v + 0.0001);
function makeMap(rise: number) {
  // 3번은 100 에 열고 100+rise 에 닫은 양봉: 몸통 옆면이 2번 윗면 높이부터 막음
  const pts = [flat(0, 100), flat(1, 100), flat(2, 100), bar(3, 100, 100 + rise, 100, 100 + rise), flat(4, 100 + rise)];
  const m = buildCandles(pts, 1000); // 테스트는 세로 줄임 없이
  return { m, w: buildWorld(m.candles) };
}

describe('runner 물리: 점프', () => {
  it('모은 만큼 높이 뜀, 최고 높이 공식과 실제가 같음', () => {
    expect(jumpVelocity(0)).toBe(PHYS.JUMP_MIN);
    expect(jumpVelocity(2)).toBe(PHYS.JUMP_MAX);
    expect(CLIMB_LIMIT < MAX_JUMP_HEIGHT).toBe(true);
    const { m, w } = makeMap(0);
    const c0 = m.candles[0];
    for (const charge of [0, 1]) {
      const p = createPlayer(c0.x, c0.bodyTop);
      stepPlayer(p, NONE, DT, w);
      expect(tryJump(p, charge)).toBe(true);
      const { maxY } = run(p, w, 1.5);
      const peak = jumpPeak(jumpVelocity(charge));
      expect(Math.abs(maxY - c0.bodyTop - peak) < 0.15).toBe(true);
      expect(p.grounded).toBe(true);
      expect(Math.abs(p.y - c0.bodyTop) < 1e-3).toBe(true);
    }
  });

  it('공중에서는 다시 점프 못 함', () => {
    const { m, w } = makeMap(0);
    const p = createPlayer(m.candles[0].x, m.candles[0].bodyTop);
    stepPlayer(p, NONE, DT, w);
    tryJump(p, 0);
    run(p, w, 0.2);
    expect(tryJump(p, 1)).toBe(false);
  });
});

describe('runner 물리: 걷기·막힘·착지', () => {
  it('높은 몸통 옆면에 막히고, 모아 뛰면 올라섬', () => {
    const { m, w } = makeMap(1);
    const [, , c2, c3] = m.candles;
    const climb = c3.bodyTop - c2.bodyTop;
    expect(climb > jumpPeak(PHYS.JUMP_MIN)).toBe(true); // 짧은 점프로는 못 오름
    expect(climb < MAX_JUMP_HEIGHT).toBe(true);

    // 걷기만: 옆면에 막혀 c3 앞에서 멈춤
    const p = createPlayer(c2.x, c2.bodyTop);
    run(p, w, 1.5, { x: 1, z: 0, speedFactor: 1 });
    expect(p.x < c3.x - 0.5).toBe(true);

    // 몸통 끝에 붙어 있다가 다 모아 뛰면서 앞으로
    const q = createPlayer(c2.x, c2.bodyTop);
    stepPlayer(q, NONE, DT, w);
    tryJump(q, 1);
    run(q, w, 1.2, { x: 1, z: 0, speedFactor: 1 });
    expect(q.grounded).toBe(true);
    expect((q.ground?.index ?? 0) >= 3).toBe(true); // c3(또는 같은 높이 c4) 위
    expect(Math.abs(q.y - c3.bodyTop) < 1e-3).toBe(true);
  });

  it('옆으로 걸어 나가면 바닥에 떨어짐 (착지 1번)', () => {
    const { m, w } = makeMap(0);
    const p = createPlayer(m.candles[0].x, m.candles[0].bodyTop);
    const { landedFloor } = run(p, w, 3, { x: 0, z: 1, speedFactor: 1 });
    expect(landedFloor).toBe(1);
    expect(p.y).toBe(0);
    expect(p.ground?.kind).toBe('floor');
    // 바닥 끝은 막혀 있음
    expect(p.z <= PHYS.FLOOR_HALF_Z).toBe(true);
  });

  it('윗꼬리 꼭대기에 설 수 있음, 그림자는 바로 아래 면', () => {
    const pts = [flat(0, 100), bar(1, 100, 101, 100, 100.0001), flat(2, 100)];
    const m = buildCandles(pts, 1000);
    const w = buildWorld(m.candles);
    const c1 = m.candles[1];
    expect(c1.wickHigh > c1.bodyTop).toBe(true);
    const p = createPlayer(c1.x, c1.wickHigh + 0.5);
    p.grounded = false;
    run(p, w, 0.5);
    expect(p.ground?.kind).toBe('wick');
    expect(Math.abs(p.y - c1.wickHigh) < 1e-3).toBe(true);
    expect(surfaceBelow(w, c1.x + 0.4, 0, 50)).toBe(c1.bodyTop);
    expect(surfaceBelow(w, c1.x + 0.4, 5, 50)).toBe(0);
  });

  it('캔들 밑은 지나갈 수 있음 (바닥과 몸통 사이 공간)', () => {
    const { m, w } = makeMap(0);
    const p = createPlayer(0, 0, 0);
    run(p, w, 2, { x: 1, z: 0, speedFactor: 1 });
    expect(p.x > m.candles[1].x).toBe(true);
    expect(p.y).toBe(0);
  });
});
