/**
 * 주식 기도원 통신 규칙·보간·이동 (TODO 066)
 * 바이트 예시는 실시간 서버 rs-indicator/realtime/src/rules.rs 테스트와 같다.
 */

import { describe, it, expect } from './harness.ts';
import {
  INTERP_DELAY_MAX_MS,
  JUMP_CODE,
  JUMP_HEIGHT_M,
  JUMP_S,
  INTERP_DELAY_MS,
  InterpBuffer,
  LONG_AGO,
  ServerClock,
  leakedCount,
  SPAWN_YAW,
  X_MAX,
  X_MIN,
  Z_MAX,
  Z_MIN,
  base64Bytes,
  byteToYaw,
  clampToBounds,
  decodeServerBinary,
  encodeJump,
  encodeMove,
  encodeShout,
  errorMessage,
  OP_PRAYER,
  PRAYER_BYTES,
  isFinalError,
  jumpHeight,
  lerpAngle,
  longShortPct,
  moveVector,
  parseServerText,
  queueText,
  waitingText,
  prayerBanner,
  prayerFill,
  prayerFromGauge,
  OP_TUG,
  TUG_BYTES,
  tugBanner,
  tugKnotPct,
  tugScoreLabel,
  prayerLabel,
  realtimeUrl,
  shirtSizeOk,
  statusUrl,
  validateNick,
  yawToByte,
} from '../src/components/fun/temple/templeModel.ts';

const bytes = (u: Uint8Array) => Array.from(u);
const buf = (arr: number[]) => Uint8Array.from(arr).buffer;

describe('기도원 바이트 (서버와 같은 예시)', () => {
  it('이동: x=-1234, z=567, yaw=200', () => {
    // 065 rules.rs 와 같은 바이트 (끝 2바이트 = 보낸 쪽 시계 ms, u16 으로 한 바퀴)
    expect(bytes(encodeMove(-1234, 567, 200, 0x1234))).toEqual([0x01, 0x2e, 0xfb, 0x37, 0x02, 0xc8, 0x34, 0x12]);
    expect(bytes(encodeMove(0, 0, 0, 65536 + 5.9)).slice(6)).toEqual([0x05, 0x00]);
  });

  it('외치기: 숏', () => {
    expect(bytes(encodeShout(3))).toEqual([0x02, 0x03]);
  });

  it('스냅샷 2명', () => {
    // 065 rules.rs 와 같은 바이트 (머리 7바이트: op·n·서버시각, 위치마다 8바이트: id·x·z·yaw·age)
    const d = decodeServerBinary(buf([0x01, 0x02, 0x00, 0x70, 0x11, 0x01, 0x00, 0x01, 0x00, 0x64, 0x00, 0x38, 0xff, 0x40, 0x1e, 0x01, 0x02, 0x88, 0xfa, 0x40, 0x06, 0xff, 0xff]));
    expect(d).toEqual({
      type: 'snapshot',
      serverMs: 70000,
      entries: [
        { id: 1, x: 100, z: -200, yaw: 64, age: 30 },
        { id: 513, x: -1400, z: 1600, yaw: 255, age: 255 },
      ],
    });
    // 예전 형식 (머리 3바이트, 위치 7바이트)은 받지 않음
    expect(decodeServerBinary(buf([0x01, 0x01, 0x00, 0x01, 0x00, 0x64, 0x00, 0x38, 0xff, 0x40]))).toBeNull();
    expect(decodeServerBinary(buf([0x01, 0x00, 0x00, 0x05, 0x00, 0x00, 0x00]))).toEqual({ type: 'snapshot', serverMs: 5, entries: [] });
    expect(decodeServerBinary(buf([0x01, 0x00, 0x00]))).toBeNull(); // 예전 형식
  });

  it('외침 묶음과 게이지', () => {
    expect(decodeServerBinary(buf([0x02, 0x02, 0x01, 0x00, 0x00, 0x2c, 0x01, 0x03]))).toEqual({
      type: 'shouts',
      items: [
        { id: 1, code: 0 },
        { id: 300, code: 3 },
      ],
      jumps: [],
    });
    expect(decodeServerBinary(buf([0x03, 0x0c, 0x00, 0x03, 0x00, 0xff, 0xff]))).toEqual({ type: 'gauge', yeongcha: 12, long: 3, short: 65535 });
  });

  it('기도 단계 (TODO 080): rules.rs prayer_bytes 와 같은 예시', () => {
    expect(OP_PRAYER).toBe(5);
    expect(PRAYER_BYTES).toBe(9);
    // 2단계 · 37/100 (30초) · 축포 1
    expect(decodeServerBinary(buf([0x05, 0x02, 0x00, 0x25, 0x00, 0x64, 0x00, 0x1e, 0x01]))).toEqual({
      type: 'prayer',
      level: 2,
      maxed: false,
      count: 37,
      goal: 100,
      windowS: 30,
      celebrate: 1,
    });
    // 3단계 달성 · 65535(상한)/1000 (60초)
    expect(decodeServerBinary(buf([0x05, 0x03, 0x01, 0xff, 0xff, 0xe8, 0x03, 0x3c, 0x00]))).toEqual({
      type: 'prayer',
      level: 3,
      maxed: true,
      count: 65535,
      goal: 1000,
      windowS: 60,
      celebrate: 0,
    });
    // 길이가 틀리거나 단계가 1~3 밖이면 버림
    expect(decodeServerBinary(buf([0x05, 0x02, 0x00, 0x25, 0x00, 0x64, 0x00, 0x1e]))).toBeNull();
    expect(decodeServerBinary(buf([0x05, 0x02, 0x00, 0x25, 0x00, 0x64, 0x00, 0x1e, 0x01, 0x00]))).toBeNull();
    expect(decodeServerBinary(buf([0x05, 0x00, 0x00, 0x00, 0x00, 0x0a, 0x00, 0x0a, 0x00]))).toBeNull();
    expect(decodeServerBinary(buf([0x05, 0x04, 0x00, 0x00, 0x00, 0x0a, 0x00, 0x0a, 0x00]))).toBeNull();
  });

  it('줄다리기 (TODO 086): rules.rs tug_encoding 과 같은 예시', () => {
    expect(OP_TUG).toBe(6);
    expect(TUG_BYTES).toBe(8);
    // 숏 쪽 -37, 롱 258승, 숏 3승, 숏이 막 이김, 잠금
    const t = decodeServerBinary(buf([0x06, 0xdb, 0x02, 0x01, 0x03, 0x00, 0x02, 0x01]));
    expect(t).toEqual({ type: 'tug', pos: -37, longWins: 258, shortWins: 3, winner: 2, cooldown: true });
    expect(decodeServerBinary(buf([0x06, 0x64, 0, 0, 0, 0, 0, 0]))).toEqual({ type: 'tug', pos: 100, longWins: 0, shortWins: 0, winner: 0, cooldown: false });
    // 길이가 틀리거나 winner 가 0~2 밖이면 버림
    expect(decodeServerBinary(buf([0x06, 0, 0, 0, 0, 0, 0]))).toBeNull();
    expect(decodeServerBinary(buf([0x06, 0, 0, 0, 0, 0, 0, 0, 0]))).toBeNull();
    expect(decodeServerBinary(buf([0x06, 0, 0, 0, 0, 0, 3, 0]))).toBeNull();
  });

  it('줄다리기 글·자리', () => {
    expect(tugKnotPct(-100)).toBe(0);
    expect(tugKnotPct(0)).toBe(50);
    expect(tugKnotPct(100)).toBe(100);
    expect(tugKnotPct(500)).toBe(100);
    expect(tugScoreLabel({ pos: 0, longWins: 3, shortWins: 2, winner: 0, cooldown: false })).toBe('롱 3승 : 숏 2승');
    expect(tugBanner(1)).toBe('🐂 롱 승리!');
    expect(tugBanner(2)).toBe('🐻 숏 승리!');
    expect(tugBanner(0)).toBeNull();
  });

  it('옛 화면 (080 이전): op 5 를 모르는 해석기는 null 로 건너뜀', () => {
    // 080 이전 decodeServerBinary 의 분기(op 1·2·3 만)를 그대로 흉내: 모르는 op 는 null
    const oldDecode = (data: ArrayBuffer) => {
      const op = new DataView(data).getUint8(0);
      return op === 1 || op === 2 || op === 3 ? decodeServerBinary(data) : null;
    };
    expect(oldDecode(buf([0x05, 0x02, 0x00, 0x25, 0x00, 0x64, 0x00, 0x1e, 0x01]))).toBeNull();
    // 옛 게이지(op 3)는 그대로 읽힘
    expect(oldDecode(buf([0x03, 0x0c, 0x00, 0x03, 0x00, 0xff, 0xff]))).toEqual({ type: 'gauge', yeongcha: 12, long: 3, short: 65535 });
  });

  it('점프 (TODO 070): 보내는 바이트, 묶음에서 외침과 나눔, 모르는 번호는 버림', () => {
    // 065 rules.rs 와 같은 바이트 [op=2][code=4]
    expect(bytes(encodeJump())).toEqual([0x02, 0x04]);
    expect(JUMP_CODE).toBe(4);
    // (1, 영), (300, 점프), (7, 점프), (9, 5=모르는 번호)
    expect(decodeServerBinary(buf([0x02, 0x04, 0x01, 0x00, 0x00, 0x2c, 0x01, 0x04, 0x07, 0x00, 0x04, 0x09, 0x00, 0x05]))).toEqual({
      type: 'shouts',
      items: [{ id: 1, code: 0 }],
      jumps: [300, 7],
    });
  });

  it('점프 높이: 0.6초 포물선, 꼭대기 0.8m', () => {
    expect(jumpHeight(0)).toBe(0);
    expect(jumpHeight(JUMP_S)).toBe(0);
    expect(jumpHeight(-1)).toBe(0);
    expect(jumpHeight(JUMP_S + 1)).toBe(0);
    expect(Math.abs(jumpHeight(JUMP_S / 2) - JUMP_HEIGHT_M) < 1e-9).toBe(true);
    expect(Math.abs(jumpHeight(JUMP_S * 0.25) - jumpHeight(JUMP_S * 0.75)) < 1e-9).toBe(true);
    expect(jumpHeight(JUMP_S * 0.25) < JUMP_HEIGHT_M).toBe(true);
  });

  it('길이가 틀리거나 모르는 op 는 버림', () => {
    expect(decodeServerBinary(buf([0x01, 0x02, 0x00, 0x01]))).toBeNull();
    expect(decodeServerBinary(buf([0x02, 0x01, 0x01]))).toBeNull();
    expect(decodeServerBinary(buf([0x03, 0x00]))).toBeNull();
    expect(decodeServerBinary(buf([0x09]))).toBeNull();
    expect(decodeServerBinary(buf([]))).toBeNull();
  });

  it('이동 좌표는 i16 범위로 자름', () => {
    const v = new DataView(encodeMove(99999, -99999, 300, 0).buffer);
    expect(v.getInt16(1, true)).toBe(32767);
    expect(v.getInt16(3, true)).toBe(-32768);
    expect(v.getUint8(5)).toBe(300 & 0xff);
  });
});

describe('기도원 JSON', () => {
  it('welcome', () => {
    const m = parseServerText(
      JSON.stringify({ t: 'welcome', id: 7, room: 'KOSPI', hall: 2, players: [{ id: 7, nick: '개미', shirt: 'AA==', x: 1, z: 2, yaw: 192, stance: 'long' }, { id: 8 }] })
    );
    expect(m).toEqual({ t: 'welcome', id: 7, room: 'KOSPI', hall: 2, players: [{ id: 7, nick: '개미', shirt: 'AA==', x: 1, z: 2, yaw: 192, stance: 'long' }] });
  });

  it('join / leave / error / 잘못된 값', () => {
    expect(parseServerText('{"t":"join","id":3,"nick":"a","shirt":"b","x":0,"z":0,"yaw":0}')).toEqual({
      t: 'join',
      player: { id: 3, nick: 'a', shirt: 'b', x: 0, z: 0, yaw: 0, stance: null },
    });
    expect(parseServerText('{"t":"leave","id":3}')).toEqual({ t: 'leave', id: 3 });
    expect(parseServerText('{"t":"error","code":"full_all"}')).toEqual({ t: 'error', code: 'full_all' });
    expect(parseServerText('{"t":"welcome","id":1,"room":"NASDAQ","hall":1,"players":[]}')).toBeNull();
    expect(parseServerText('not json')).toBeNull();
    expect(parseServerText('{"t":"what"}')).toBeNull();
  });

  it('대기열 (TODO 087)', () => {
    expect(parseServerText('{"t":"queue","pos":3,"ahead":2}')).toEqual({ t: 'queue', pos: 3, ahead: 2 });
    expect(parseServerText('{"t":"queue","pos":1}')).toEqual({ t: 'queue', pos: 1, ahead: 0 });
    expect(parseServerText('{"t":"queue","pos":0,"ahead":0}')).toBeNull();
    expect(parseServerText('{"t":"queue","pos":"2"}')).toBeNull();
    expect(queueText(3)).toBe('사원이 가득 찼어요. 대기 3번째 · 자리가 나면 자동으로 들어갑니다');
    expect(waitingText(undefined)).toBeNull();
    expect(waitingText(0)).toBeNull();
    expect(waitingText(5)).toBe('대기 5명');
    expect(isFinalError('queue_timeout')).toBe(true);
    expect(errorMessage('queue_timeout')).toContain('10분 넘게 기다렸지만');
  });

  it('다시 붙을 오류와 아닌 오류', () => {
    expect(isFinalError('disabled')).toBe(true);
    expect(isFinalError('full_all')).toBe(true);
    expect(isFinalError('idle')).toBe(true);
    expect(isFinalError('slow')).toBe(false);
    expect(isFinalError('timeout')).toBe(false);
    expect(errorMessage('disabled')).toContain('쉬고');
    expect(errorMessage('whatever')).toContain('끊겼');
  });
});

describe('기도원 닉네임·셔츠 (서버와 같은 규칙)', () => {
  it('허용', () => {
    expect(validateNick('  개미1호 ')).toBe('개미1호');
    expect(validateNick('ant_King-9')).toBe('ant_King-9');
    expect(validateNick('ㅋㅋ 존버')).toBe('ㅋㅋ 존버');
    expect(validateNick('123456789012')).toBe('123456789012');
    expect(validateNick('가나다라마바사아자차카타')).toBe('가나다라마바사아자차카타');
  });

  it('거부', () => {
    expect(validateNick('')).toBeNull();
    expect(validateNick('     ')).toBeNull();
    expect(validateNick('1234567890123')).toBeNull();
    expect(validateNick('가나다라마바사아자차카타파')).toBeNull();
    expect(validateNick('🚀가즈아')).toBeNull();
    expect(validateNick('a<b>')).toBeNull();
    expect(validateNick('tab\there')).toBeNull();
  });

  it('셔츠 크기 (디코드 6KB 이하)', () => {
    expect(base64Bytes('AAAA')).toBe(3);
    expect(base64Bytes('AAA=')).toBe(2);
    expect(base64Bytes('AA==')).toBe(1);
    expect(shirtSizeOk('A'.repeat(8192))).toBe(true); // 6144 바이트
    expect(shirtSizeOk('A'.repeat(8196))).toBe(false);
    expect(shirtSizeOk('')).toBe(false);
  });
});

describe('기도원 이동', () => {
  it('yaw 바이트 ↔ 각도', () => {
    expect(yawToByte(0)).toBe(0);
    expect(yawToByte(Math.PI)).toBe(128);
    expect(yawToByte(-Math.PI / 2)).toBe(SPAWN_YAW);
    expect(yawToByte(Math.PI * 2)).toBe(0);
    expect(byteToYaw(64)).toBeCloseTo(Math.PI / 2, 5);
    expect(yawToByte(byteToYaw(201))).toBe(201);
  });

  it('짧은 쪽으로 각도 보간', () => {
    expect(lerpAngle(0.1, Math.PI * 2 - 0.1, 0.5)).toBeCloseTo(0, 5);
    expect(lerpAngle(0, 1, 0.25)).toBeCloseTo(0.25, 5);
  });

  it('카메라 기준 WASD', () => {
    const camYaw = -Math.PI / 2; // 제단(−z)을 봄
    const w = moveVector(1, 0, camYaw);
    expect(w.x).toBeCloseTo(0, 5);
    expect(w.z).toBeCloseTo(-1, 5);
    const d = moveVector(0, 1, camYaw); // 오른쪽 = +x
    expect(d.x).toBeCloseTo(1, 5);
    expect(d.z).toBeCloseTo(0, 5);
    const diag = moveVector(1, 1, camYaw);
    expect(Math.hypot(diag.x, diag.z)).toBeCloseTo(1, 5);
    const half = moveVector(0.5, 0, 0);
    expect(half.x).toBeCloseTo(0.5, 5);
  });

  it('범위 안으로', () => {
    expect(clampToBounds(-5000, 9000)).toEqual({ x: X_MIN, z: Z_MAX });
    expect(clampToBounds(X_MAX + 1, Z_MIN - 1)).toEqual({ x: X_MAX, z: Z_MIN });
    expect(clampToBounds(10, 20)).toEqual({ x: 10, z: 20 });
    // 일주문 앞 마당 (TODO 077): 28m 까지, 서버와 같음
    expect(Z_MAX).toBe(2800);
    expect(clampToBounds(0, 2700)).toEqual({ x: 0, z: 2700 });
    expect(clampToBounds(0, 2900)).toEqual({ x: 0, z: 2800 });
  });
});

describe('기도원 보간', () => {
  const out = { x: 0, z: 0, yaw: 0 };

  it('두 점 사이를 보간', () => {
    const b = new InterpBuffer();
    expect(b.sample(0, out)).toBe(false);
    b.push(1000, 0, 0, 0);
    b.push(1100, 100, -50, 1);
    expect(b.sample(1050, out)).toBe(true);
    expect(out.x).toBeCloseTo(50, 3);
    expect(out.z).toBeCloseTo(-25, 3);
    expect(out.yaw).toBeCloseTo(0.5, 3);
  });

  it('범위 밖은 끝값 유지', () => {
    const b = new InterpBuffer();
    b.push(1000, 0, 0, 0);
    b.push(1100, 100, 0, 0);
    b.sample(5000, out);
    expect(out.x).toBe(100);
    b.sample(0, out);
    expect(out.x).toBe(0);
    const one = new InterpBuffer();
    one.push(1000, 7, 8, 0);
    one.sample(0, out);
    expect(out.x).toBe(7);
  });

  it('멈췄다 다시 걸으면 멈춘 자리에서 출발', () => {
    const b = new InterpBuffer();
    b.push(1000, 0, 0, 0);
    b.push(5000, 40, 0, 0); // 4초 쉬고 이동
    b.sample(4500, out); // 쉬는 중
    expect(out.x).toBe(0);
    b.sample(4950, out); // 4900~5000 사이 절반
    expect(out.x).toBeCloseTo(20, 3);
  });

  it('시각이 거꾸로 와도 앞으로만 쌓음', () => {
    const b = new InterpBuffer();
    b.push(1000, 0, 0, 0);
    b.push(990, 10, 0, 0); // 받는 쪽 흔들림
    b.sample(1001, out);
    expect(out.x).toBe(10);
    b.sample(1000.5, out);
    expect(out.x).toBeCloseTo(5, 3);
  });

  it('고리 버퍼가 넘쳐도 최근 값으로 보간', () => {
    const b = new InterpBuffer();
    for (let i = 0; i < 30; i++) b.push(i * 100, i * 10, 0, 0);
    b.sample(2850, out);
    expect(out.x).toBeCloseTo(285, 3);
    b.reset(9999, -1, -2, 0);
    b.sample(0, out);
    expect(out.x).toBe(-1);
  });
});

describe('기도원 서버 시계', () => {
  it('흔들림이 없으면 기본 지연 200ms', () => {
    const c = new ServerClock();
    expect(c.renderAt(5000)).toBe(LONG_AGO);
    for (let i = 0; i < 50; i++) c.observe(i * 100, 1000 + i * 100, 50); // 위치는 50ms 전 것
    expect(c.delay).toBeCloseTo(INTERP_DELAY_MS, 3);
    expect(c.renderAt(6000)).toBeCloseTo(6000 - 1000 - INTERP_DELAY_MS, 3);
  });

  it('늦게 도착하면 가장 빠른 도착을 기준으로 잡고 지연을 늘림', () => {
    const c = new ServerClock();
    // 내림 길 0~120ms 흔들림 + 위치는 80ms 전 것 → 늦음 최대 약 200ms → 지연 = 늦음 95% + 100 + 20
    for (let i = 0; i < 100; i++) c.observe(i * 100, 1000 + i * 100 + ((i * 37) % 121), 80);
    expect(c.delay).toBeGreaterThan(290);
    expect(c.delay).toBeLessThanOrEqual(INTERP_DELAY_MAX_MS);
    // 아무도 안 움직이는 스냅샷은 지연을 바꾸지 않음
    const before = c.delay;
    c.observe(10000, 11000, -1);
    expect(c.delay).toBe(before);
    // 그릴 서버 시각은 내 시각을 고르게 따라감 (흔들림이 그리기에 새지 않음)
    const a = c.renderAt(20000);
    const b = c.renderAt(20100);
    expect(b - a).toBeCloseTo(100, 3);
  });

  it('기준이 갑자기 바뀌어도 그릴 시각은 고르게 (0.9~1.1배)', () => {
    const c = new ServerClock();
    for (let i = 0; i < 10; i++) c.observe(i * 100, 1050 + i * 100, 0); // 늦게 도착하던 중
    const a = c.renderAt(2000);
    c.observe(1000, 2000, 0); // 50ms 빨리 도착한 소식 → 기준이 50ms 당겨짐
    const b = c.renderAt(2016);
    expect(b - a).toBeGreaterThanOrEqual(16 * 0.9 - 1e-9);
    expect(b - a).toBeLessThanOrEqual(16 * 1.1 + 1e-9);
    // 계속 그리면 결국 새 기준을 따라잡음
    let t = 2016;
    let r = b;
    for (let i = 0; i < 100; i++) r = c.renderAt((t += 16));
    expect(r).toBeCloseTo(t - 1000 - c.delay, 0);
  });

  it('다시 입장하면 처음부터', () => {
    const c = new ServerClock();
    c.observe(100, 5000, 0);
    c.reset();
    expect(c.renderAt(5000)).toBe(LONG_AGO);
    expect(c.delay).toBe(INTERP_DELAY_MS);
  });

  it('첫 위치(시각 모름) 다음 소식이 오면 그 자리에서 출발', () => {
    const b = new InterpBuffer();
    const out = { x: 0, z: 0, yaw: 0 };
    b.reset(LONG_AGO, 0, 0, 0);
    b.push(70000, 40, 0, 0);
    b.sample(69950, out);
    expect(out.x).toBeCloseTo(20, 3);
  });
});

describe('기도원 HUD·주소', () => {
  it('기도 단계 게이지 (TODO 080)', () => {
    const p = (level: number, count: number, goal: number, windowS: number, maxed = false) => ({ level, maxed, count, goal, windowS, celebrate: 0 });
    expect(prayerLabel(p(2, 37, 100, 30))).toBe('2단계 · 영차 37/100 (30초)');
    expect(prayerLabel(p(1, 0, 10, 10))).toBe('1단계 · 영차 0/10 (10초)');
    expect(prayerLabel(p(3, 700, 1000, 60, true))).toBe('3단계 달성! 영차 폭발');
    expect(prayerFill(p(2, 37, 100, 30))).toBe(0.37);
    expect(prayerFill(p(1, 0, 10, 10))).toBe(0);
    expect(prayerFill(p(1, 15, 10, 10))).toBe(1);
    expect(prayerFill(p(3, 700, 1000, 60, true))).toBe(1); // 달성 뒤 가득 유지
    expect(prayerFill(p(1, 5, 0, 10))).toBe(0);
    // 단계를 아직 모름: 10초 영차를 1단계로
    expect(prayerFromGauge(4)).toEqual(p(1, 4, 10, 10));
    expect(prayerFill(prayerFromGauge(5))).toBe(0.5);
    // 축포 알림
    expect(prayerBanner(1)).toBe('🎆 2단계! 30초에 영차 100번');
    expect(prayerBanner(2)).toBe('🎆 3단계! 60초에 영차 1000번');
    expect(prayerBanner(3)).toBe('🎆 3단계 달성! 영차 폭발');
    expect(prayerBanner(0)).toBeNull();
  });

  it('통 새기 (TODO 085)', () => {
    const p2 = { level: 2, maxed: false, count: 37, goal: 100, windowS: 30, celebrate: 0 };
    expect(leakedCount(p2, 0)).toBe(37);
    expect(leakedCount(p2, 3000)).toBeCloseTo(37 - (100 / 30) * 3, 9); // 초당 100/30
    expect(leakedCount(p2, 60_000)).toBe(0); // 0 아래로는 가지 않음
    expect(leakedCount(p2, -500)).toBe(37); // 시계가 거꾸로 가도 늘지 않음
    const p1 = { level: 1, maxed: false, count: 10, goal: 10, windowS: 10, celebrate: 0 };
    expect(leakedCount(p1, 2000)).toBeCloseTo(8, 9);
    const over = { level: 1, maxed: false, count: 12, goal: 10, windowS: 10, celebrate: 0 };
    expect(leakedCount(over, 0)).toBe(10); // 목표를 넘지 않음
    expect(prayerLabel({ ...p2, count: 36.7 })).toBe('2단계 · 영차 36/100 (30초)');
  });

  it('롱:숏', () => {
    expect(longShortPct(0, 0)).toBeNull();
    expect(longShortPct(3, 1)).toEqual({ long: 75, short: 25 });
    expect(longShortPct(1, 2)).toEqual({ long: 33, short: 67 });
  });

  it('실시간 주소', () => {
    expect(realtimeUrl('wss://api.rsindicatortracker.xyz/ws/temple', { protocol: 'https:', host: 'x' })).toBe('wss://api.rsindicatortracker.xyz/ws/temple');
    expect(realtimeUrl(undefined, { protocol: 'http:', host: 'localhost:5173' })).toBe('ws://localhost:5173/ws/temple');
    expect(realtimeUrl('  ', { protocol: 'https:', host: 'a.b' })).toBe('wss://a.b/ws/temple');
    expect(statusUrl('wss://api.rsindicatortracker.xyz/ws/temple')).toBe('https://api.rsindicatortracker.xyz/ws/temple/status');
    expect(statusUrl('ws://localhost:5173/ws/temple')).toBe('http://localhost:5173/ws/temple/status');
  });
});
