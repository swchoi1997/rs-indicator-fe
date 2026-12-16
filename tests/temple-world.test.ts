/**
 * 주식 기도원 한 세계 (TODO 101 B1): 서버(rs-indicator/realtime/src/rules.rs)와 같은 수치인지, 구역 경계, 발판, 화면 배치
 * rules.rs 가 옆에 없으면(이 저장소만 받은 경우) 서버 비교는 건너뛰고 그렇다고 남긴다.
 */

import fs from 'node:fs';
import { describe, it, expect } from './harness.ts';
import {
  COR,
  CORRIDOR,
  CROSS,
  GATE_KEEPOUT_CM,
  GARDENS,
  KR_ROOM,
  LIBERTY,
  MAP_BOUNDS,
  PANEL_SLOTS,
  ROOM_ORIGIN,
  SPAWN_X_HALF,
  SPAWN_YAW,
  SPAWN_Z,
  TP_ARRIVE,
  TP_COOLDOWN_S,
  TP_PADS,
  TP_PAD_MARGIN_CM,
  US_ROOM,
  WORLD,
  YARD,
  gardenZ0,
  mapPoint,
  padAt,
  roomFromByte,
  roomOfZone,
  tpPadOk,
  worldObstacles,
  zoneOf,
  type Rect,
  type TpDest,
} from '../src/components/fun/temple/templeWorld.ts';
import { ANT_RADIUS_CM, GAUGE_BYTES, HALL_CAP, LONG_SHORT_BYTES, LS_MAX_PER_PLAYER, MAX_SPEED_CM_S, PRAYER_BYTES, WALK_SPEED_CM_S, pushOut } from '../src/components/fun/temple/templeModel.ts';

const RULES_URL = new URL('../../rs-indicator/realtime/src/rules.rs', import.meta.url);
const rules: string | null = (() => {
  try {
    return fs.readFileSync(RULES_URL, 'utf8');
  } catch {
    return null;
  }
})();

const num = (name: string): number => {
  if (!rules) throw new Error('rules.rs 없음');
  const m = rules.match(new RegExp(`pub const ${name}: [\\w]+ = (-?[\\d.]+);`));
  if (!m) throw new Error(`${name} 을 rules.rs 에서 못 찾음`);
  return Number(m[1]);
};
const rectOf = (name: string): Rect => {
  if (!rules) throw new Error('rules.rs 없음');
  const m = rules.match(new RegExp(`pub const ${name}: Rect = Rect::new\\((-?\\d+), (-?\\d+), (-?\\d+), (-?\\d+)\\);`));
  if (!m) throw new Error(`${name} 을 rules.rs 에서 못 찾음`);
  return { x0: Number(m[1]), x1: Number(m[2]), z0: Number(m[3]), z1: Number(m[4]) };
};
const pairOf = (name: string): [number, number] => {
  if (!rules) throw new Error('rules.rs 없음');
  const m = rules.match(new RegExp(`pub const ${name}: \\(i16, i16\\) = \\((-?\\d+), (-?\\d+)\\);`));
  if (!m) throw new Error(`${name} 을 rules.rs 에서 못 찾음`);
  return [Number(m[1]), Number(m[2])];
};
const DEST_RS: Record<string, TpDest> = { KrRoom: 'kr_room', UsRoom: 'us_room', Cross: 'cross', Yard: 'yard' };

describe('한 세계: 서버 rules.rs 와 같은 수치', () => {
  if (!rules) {
    it('rules.rs 가 없어 서버 비교를 건너뜀 (rs-indicator 저장소를 옆에 두면 비교함)', () => {
      console.log(`  (건너뜀) ${RULES_URL.pathname} 없음`);
      expect(rules).toBe(null);
    });
    return;
  }

  it('구역 네모 (cm)', () => {
    expect(WORLD).toEqual(rectOf('WORLD'));
    expect(KR_ROOM).toEqual(rectOf('KR_ROOM'));
    expect(US_ROOM).toEqual(rectOf('US_ROOM'));
    expect(CROSS).toEqual(rectOf('CROSS'));
    expect(CORRIDOR).toEqual(rectOf('CORRIDOR'));
    expect(YARD).toEqual(rectOf('YARD'));
  });

  it('입장 자리·방향, 프레임 길이, 관 정원', () => {
    expect(SPAWN_Z).toBe(num('SPAWN_Z'));
    expect(SPAWN_YAW).toBe(num('SPAWN_YAW'));
    expect(GAUGE_BYTES).toBe(num('GAUGE_BYTES'));
    expect(PRAYER_BYTES).toBe(num('PRAYER_BYTES'));
    expect(LONG_SHORT_BYTES).toBe(num('LONG_SHORT_BYTES'));
    expect(LS_MAX_PER_PLAYER).toBe(num('LS_MAX_PER_PLAYER'));
    expect(HALL_CAP).toBe(num('HALL_CAP'));
    // spawn_x = (id·397 % 1601) − 800 → x 는 ±800
    expect(rules.includes('((id as i32 * 397) % 1601 - 800) as i16')).toBe(true);
    expect(SPAWN_X_HALF).toBe(800);
  });

  it('걷기 속도 6.5 m/s, 서버 상한 8.5 m/s (TODO 103): 상한이 약 30% 넉넉함', () => {
    expect(WALK_SPEED_CM_S).toBe(650);
    expect(MAX_SPEED_CM_S).toBe(num('MAX_SPEED_CM_S'));
    expect(MAX_SPEED_CM_S / WALK_SPEED_CM_S).toBeGreaterThan(1.25);
    expect(rules.includes('pub const MOVE_BUDGET_CAP_CM: f32 = MAX_SPEED_CM_S * 0.5;')).toBe(true);
  });

  it('순간이동 발판·여유·쿨다운·도착 자리', () => {
    const block = rules.slice(rules.indexOf('pub const TP_PADS'), rules.indexOf('pub const TP_PAD_MARGIN_CM'));
    const re = /rect: Rect::new\((-?\d+), (-?\d+), (-?\d+), (-?\d+)\),\s*to: TpDest::(\w+),/g;
    const pads = [...block.matchAll(re)].map((m) => ({ rect: { x0: +m[1], x1: +m[2], z0: +m[3], z1: +m[4] }, to: DEST_RS[m[5]] }));
    expect(pads.length).toBe(6);
    expect(TP_PADS.map((p) => ({ rect: p.rect, to: p.to }))).toEqual(pads);
    expect(TP_PAD_MARGIN_CM).toBe(num('TP_PAD_MARGIN_CM'));
    expect(TP_COOLDOWN_S).toBe(num('TP_COOLDOWN_S'));
    expect([...TP_ARRIVE.kr_room]).toEqual(pairOf('TP_ARRIVE_KR_ROOM'));
    expect([...TP_ARRIVE.us_room]).toEqual(pairOf('TP_ARRIVE_US_ROOM'));
    expect([...TP_ARRIVE.cross]).toEqual(pairOf('TP_ARRIVE_CROSS'));
    expect([...TP_ARRIVE.yard]).toEqual(pairOf('TP_ARRIVE_YARD'));
  });

  it('방 바이트 (0 = 국내관, 1 = 미국관)', () => {
    expect(roomFromByte(num('ROOM_KR'))).toBe('kr');
    expect(roomFromByte(num('ROOM_US'))).toBe('us');
    expect(roomFromByte(2)).toBe(null);
  });
});

describe('한 세계: 구역 경계 (서버 zone_of 시험과 같은 점)', () => {
  it('경계는 안으로, 순서는 국내관 → 미국관 → 앞마당 → 나머지 회랑', () => {
    for (const [x, z] of [
      [-5400, -4000],
      [-2600, -600],
      [-4000, -1200],
    ]) expect(zoneOf(x, z)).toBe('kr_room');
    expect(zoneOf(-2599, -2000)).toBe('corridor');
    expect(zoneOf(-5401, -1000)).toBe('corridor');
    expect(zoneOf(-4000, -599)).toBe('corridor');
    for (const [x, z] of [
      [5400, -4000],
      [2600, -600],
    ]) expect(zoneOf(x, z)).toBe('us_room');
    expect(zoneOf(2599, -2000)).toBe('corridor');
    expect(zoneOf(4000, -599)).toBe('corridor');
    expect(zoneOf(4000, -4001)).toBe('corridor');
    expect(zoneOf(0, 0)).toBe('corridor');
    expect(zoneOf(-6200, 1000)).toBe('corridor');
    expect(zoneOf(0, 1000)).toBe('corridor');
    expect(zoneOf(1000, 4999)).toBe('corridor');
    expect(zoneOf(0, 5000)).toBe('yard');
    expect(zoneOf(-4000, 5000)).toBe('yard');
    expect(zoneOf(4000, 8000)).toBe('yard');
    expect(zoneOf(4001, 6000)).toBe('corridor');
    for (let x = -800; x <= 800; x += 100) expect(zoneOf(x, SPAWN_Z)).toBe('yard');
    // 정원은 서버에 그냥 회랑 구역
    for (const g of GARDENS) expect(zoneOf((g.rect.x0 + g.rect.x1) / 2, (g.rect.z0 + g.rect.z1) / 2)).toBe('corridor');
  });

  it('구역 → 방', () => {
    expect(roomOfZone('kr_room')).toBe('kr');
    expect(roomOfZone('us_room')).toBe('us');
    expect(roomOfZone('corridor')).toBe(null);
    expect(roomOfZone('yard')).toBe(null);
  });
});

describe('한 세계: 발판', () => {
  it('발판 위·여유 50cm 안이면 그 목적지만, 밖이면 아님', () => {
    for (const p of TP_PADS) {
      const cx = (p.rect.x0 + p.rect.x1) / 2;
      const cz = (p.rect.z0 + p.rect.z1) / 2;
      expect(tpPadOk(cx, cz, p.to)).toBe(true);
      expect(tpPadOk(p.rect.x1 + TP_PAD_MARGIN_CM, cz, p.to)).toBe(true);
      expect(tpPadOk(p.rect.x1 + TP_PAD_MARGIN_CM + 1, cz, p.to)).toBe(false);
      expect(TP_PADS[padAt(cx, cz)]).toBe(p);
    }
    expect(padAt(0, SPAWN_Z)).toBe(-1);
  });

  it('도착 자리는 그 구역 안, 발판 밖 (도착하자마자 다시 타지 않게), 장애물에 걸리지 않음', () => {
    const want: Record<TpDest, string> = { kr_room: 'kr_room', us_room: 'us_room', cross: 'corridor', yard: 'yard' };
    const obs = worldObstacles();
    for (const to of Object.keys(TP_ARRIVE) as TpDest[]) {
      const [x, z] = TP_ARRIVE[to];
      expect(zoneOf(x, z)).toBe(want[to]);
      expect(padAt(x, z, TP_PAD_MARGIN_CM)).toBe(-1);
      expect(pushOut(x, z, obs)).toEqual({ x, z });
    }
  });

  it('일주문 앞 띠: 개미는 일주문에서 GATE_KEEPOUT_CM 보다 가까이 못 감 (카메라가 개미 속으로 들어가 검은 화면이 되지 않게), 입장 줄은 열림', () => {
    const obs = worldObstacles();
    expect(SPAWN_Z < YARD.z1 - GATE_KEEPOUT_CM - ANT_RADIUS_CM).toBe(true);
    for (const x of [-3000, -800, 0, 800, 3000]) {
      expect(pushOut(x, YARD.z1 - 50, obs).z <= YARD.z1 - GATE_KEEPOUT_CM).toBe(true);
      expect(pushOut(x, SPAWN_Z, obs)).toEqual({ x, z: SPAWN_Z });
    }
  });

  it('발판은 걸어 갈 수 있는 곳 (장애물 + 개미 반지름 밖)', () => {
    const r = worldObstacles().rects;
    for (const p of TP_PADS) {
      const cx = (p.rect.x0 + p.rect.x1) / 2;
      const cz = (p.rect.z0 + p.rect.z1) / 2;
      for (let i = 0; i < r.length; i += 4) {
        const hit = cx > r[i] - ANT_RADIUS_CM && cx < r[i + 2] + ANT_RADIUS_CM && cz > r[i + 1] - ANT_RADIUS_CM && cz < r[i + 3] + ANT_RADIUS_CM;
        expect(hit).toBe(false);
      }
    }
  });
});

describe('한 세계: 걷는 곳', () => {
  const obs = worldObstacles();
  it('입장 자리·회랑 가운데·갈림길·두 방 가운데는 막히지 않음', () => {
    const free: [number, number][] = [
      [0, SPAWN_Z],
      [-800, SPAWN_Z],
      [800, SPAWN_Z],
      [0, 3000],
      [800, 3000], // 회랑 벽 쪽 (TODO 103: 기둥이 벽에 붙어 가운데 18 m 가 빈 바닥)
      [-800, 3000],
      [0, 200],
      [-5800, 200],
      [5800, 200],
      [-4000, -2500],
      [4000, -2500],
      // 정원 (TODO 103): 가운데쯤 (여신상 받침 옆)
      [2000, -800],
      [-2200, -1000],
      [5800, -1000],
      [-5800, -1000],
    ];
    for (const [x, z] of free) expect(pushOut(x, z, obs)).toEqual({ x, z });
  });

  it('방 사이·회랑 옆 빈 땅은 막힘 (밖으로 밀려남)', () => {
    for (const [x, z] of [
      [0, -2000],
      [1500, 3000],
      [-1500, 3000],
      [4500, 6000],
      [2200, -2000], // 정원 북쪽 (방 회랑 지붕 밑)
      [6600, -1000], // 바깥 정원 밖
      [4000, -4500], // 방 뒤
    ]) {
      const p = pushOut(x, z, obs);
      expect(p.x !== x || p.z !== z).toBe(true);
    }
  });
});

describe('한 세계: 화면 배치', () => {
  it('정원 넷 (TODO 103): 방 양옆 8 m × 9 m, 갈림길에 닿고, 방과 정원 사이는 앞뜰 담이 막음', () => {
    const obs = worldObstacles();
    expect(GARDENS.length).toBe(4);
    for (const g of GARDENS) {
      expect(g.rect.x1 - g.rect.x0).toBe(800);
      expect(g.rect.z1 - g.rect.z0).toBe(900);
      expect(g.rect.z1).toBe(CROSS.z0);
      expect(gardenZ0() * 100).toBe(g.rect.z0);
      expect(g.rect.x0 >= CROSS.x0 && g.rect.x1 <= CROSS.x1).toBe(true);
    }
    // 미국관 안쪽 정원 → 방: 앞뜰 담에서 밀려남
    const p = pushOut(US_ROOM.x0 - 120, -1000, obs);
    expect(p.x).toBeLessThan(US_ROOM.x0 - 120);
  });

  it('자유의 여신상 (TODO 103): 미국관 안쪽 정원 안, 받침에 부딪힘, 둘레는 걸어 지나감', () => {
    const g = GARDENS.find((q) => q.room === 'us' && q.inner);
    expect(g === undefined).toBe(false);
    if (!g) return;
    const L = LIBERTY;
    expect((L.x - L.base) * 100 > g.rect.x0 + ANT_RADIUS_CM * 2).toBe(true);
    expect((L.x + L.base) * 100 < g.rect.x1).toBe(true);
    expect((L.z - L.base) * 100 > g.rect.z0 + ANT_RADIUS_CM * 2).toBe(true);
    expect((L.z + L.base) * 100 < g.rect.z1 - ANT_RADIUS_CM * 2).toBe(true);
    expect(L.h >= 10 && L.h <= 12).toBe(true);
    const obs = worldObstacles();
    const p = pushOut(L.x * 100, (L.z + L.base) * 100 - 20, obs);
    expect(p.z).toBeCloseTo((L.z + L.base) * 100 + ANT_RADIUS_CM, 6);
    // 받침 앞 (남쪽)·서쪽 길은 비어 있음
    for (const [x, z] of [
      [L.x * 100, (L.z + L.base) * 100 + 120],
      [(L.x - L.base) * 100 - 90, L.z * 100],
    ])
      expect(pushOut(x, z, obs)).toEqual({ x, z });
  });

  it('회랑 (TODO 103): 20 m, 벽기둥은 벽 안쪽 면에 붙고, 판은 기둥 사이', () => {
    expect(CORRIDOR.x1 - CORRIDOR.x0).toBe(2000);
    expect(COR.pillarX + COR.pillarR).toBeCloseTo(COR.wallX - COR.wallT / 2 - 0.02, 6);
    // 지붕은 양옆만: 가운데 하늘 띠 폭 (안쪽 처마 사이) 10 m 넘음
    expect(COR.eaveIn * 2).toBeGreaterThan(10);
    for (const p of PANEL_SLOTS) expect(Math.abs(p.x)).toBeGreaterThan(COR.pillarX);
  });

  it('방 기준점: 예전 사원(x ±14, z −6..28 m)을 옮기면 방 네모와 같음', () => {
    for (const [o, r] of [
      [ROOM_ORIGIN.kr, KR_ROOM],
      [ROOM_ORIGIN.us, US_ROOM],
    ] as const) {
      expect((o.x - 14) * 100).toBe(r.x0);
      expect((o.x + 14) * 100).toBe(r.x1);
      expect((o.z - 6) * 100).toBe(r.z0);
      expect((o.z + 28) * 100).toBe(r.z1);
    }
  });

  it('회랑 빈 판 자리 16개: 양쪽 벽에 8개씩, 회랑 안쪽을 봄, 회랑 안', () => {
    expect(PANEL_SLOTS.length).toBe(16);
    expect(PANEL_SLOTS.filter((p) => p.x < 0).length).toBe(8);
    for (const p of PANEL_SLOTS) {
      expect(Math.sign(p.nx)).toBe(-Math.sign(p.x));
      expect(p.z * 100).toBeGreaterThan(CORRIDOR.z0);
      expect(p.z * 100).toBeLessThan(CORRIDOR.z1);
    }
  });

  it('작은 지도 (TODO 103): 걷는 곳 전체(정원·갈림길 끝·방 뒤·일주문)가 상자 안에 들어오고 위가 북쪽', () => {
    expect(MAP_BOUNDS).toEqual({ x0: CROSS.x0, x1: CROSS.x1, z0: KR_ROOM.z0, z1: YARD.z1 });
    const a = mapPoint(MAP_BOUNDS.x0, MAP_BOUNDS.z0, 120, 120);
    const b = mapPoint(MAP_BOUNDS.x1, MAP_BOUNDS.z1, 120, 120);
    // 가로가 더 긴 쪽(124 m)이 상자를 채움
    expect(a.x).toBeCloseTo(4, 6);
    expect(b.x).toBeCloseTo(116, 6);
    expect(a.y >= 4 && b.y <= 116).toBe(true);
    expect(mapPoint(0, KR_ROOM.z0, 120, 120).y).toBeLessThan(mapPoint(0, YARD.z1, 120, 120).y);
    // 세계 네모는 지도 범위보다 큼 (빈 땅은 그리지 않음)
    expect(WORLD.x1 > MAP_BOUNDS.x1 && WORLD.z0 < MAP_BOUNDS.z0).toBe(true);
  });
});
