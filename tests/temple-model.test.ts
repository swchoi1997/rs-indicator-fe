/**
 * 주식 기도원 통신 규칙·보간·이동 (TODO 066)
 * 바이트 예시는 실시간 서버 rs-indicator/realtime/src/rules.rs 테스트와 같다.
 */

import { describe, it, expect } from './harness.ts';
import {
  BOW_CODE,
  BOW_DONE_CODE,
  BOW_GOAL,
  bowTagText,
  encodeBow,
  CHAT_MAX_CHARS,
  ChatLimiter,
  ChatRing,
  checkChat,
  cleanChat,
  hasLink,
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
  GAUGE_BYTES,
  isFinalError,
  jumpHeight,
  lerpAngle,
  LONG_SHORT_BYTES,
  LS_MAX_PER_PLAYER,
  longShortBar,
  longShortMax,
  moveVector,
  OP_LONG_SHORT,
  pressLongShort,
  parseServerText,
  queueText,
  waitingText,
  prayerBanner,
  prayerFill,
  prayerFromGauge,
  prayerLabel,
  realtimeUrl,
  shirtSizeOk,
  statusUrl,
  validateNick,
  yawToByte,
  HAND_KEY,
  STICK_ZONE_TOP,
  TOUCH_ACTIONS,
  TOUCH_ACTIONS_BOX,
  inStickZone,
  parseHand,
  LANDSCAPE_HINT_KEY,
  LOW_LANDSCAPE_QUERY,
  landscapeHintVisible,
  SIGN_KEY,
  SIGN_MIN_INTERVAL_S,
  SIGN_SEND_MARGIN_MS,
  SignLimiter,
  encodeJoin,
  encodeTp,
  encodeSign,
  parseStoredSign,
  signOf,
  signWaitText,
  splitSign,
  validSign,
} from '../src/components/fun/temple/templeModel.ts';
import {
  PICKET_BOARD_UV,
  PICKET_H,
  PICKET_TEX_H,
  PICKET_TEX_W,
  PICKET_TOP_Y,
  PICKET_W,
  PRICE_STRIP_H,
  PRICE_STRIP_TOP,
  PicketCache,
  fitFontPx,
  formatSignChange,
  formatSignPrice,
  layoutPriceStrip,
  picketPriceKey,
} from '../src/components/fun/temple/templeAnt.ts';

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
      bows: [],
    });
    // 한 세계 (TODO 101 B): [op][room][영차][롱][숏], room 0 = 국내관, 1 = 미국관
    expect(GAUGE_BYTES).toBe(8);
    expect(decodeServerBinary(buf([0x03, 0x00, 0x0c, 0x00, 0x03, 0x00, 0xff, 0xff]))).toEqual({ type: 'gauge', room: 'kr', yeongcha: 12, long: 3, short: 65535 });
    expect(decodeServerBinary(buf([0x03, 0x01, 0x0c, 0x00, 0x03, 0x00, 0xff, 0xff]))).toEqual({ type: 'gauge', room: 'us', yeongcha: 12, long: 3, short: 65535 });
    // 모르는 방·예전 길이(방 바이트 없음)는 버림
    expect(decodeServerBinary(buf([0x03, 0x02, 0x0c, 0x00, 0x03, 0x00, 0xff, 0xff]))).toBeNull();
    expect(decodeServerBinary(buf([0x03, 0x0c, 0x00, 0x03, 0x00, 0xff, 0xff]))).toBeNull();
  });

  it('기도 단계 (TODO 080): rules.rs prayer_bytes 와 같은 예시', () => {
    expect(OP_PRAYER).toBe(5);
    expect(PRAYER_BYTES).toBe(10);
    // 국내관 · 2단계 · 37/100 (60초) · 축포 1
    expect(decodeServerBinary(buf([0x05, 0x00, 0x02, 0x00, 0x25, 0x00, 0x64, 0x00, 0x3c, 0x01]))).toEqual({
      type: 'prayer',
      room: 'kr',
      level: 2,
      maxed: false,
      count: 37,
      goal: 100,
      windowS: 60,
      celebrate: 1,
    });
    // 미국관 · 3단계 달성 · 65535(상한)/1000 (180초)
    expect(decodeServerBinary(buf([0x05, 0x01, 0x03, 0x01, 0xff, 0xff, 0xe8, 0x03, 0xb4, 0x00]))).toEqual({
      type: 'prayer',
      room: 'us',
      level: 3,
      maxed: true,
      count: 65535,
      goal: 1000,
      windowS: 180,
      celebrate: 0,
    });
    // 길이가 틀리거나 단계가 1~3 밖이거나 모르는 방이면 버림
    expect(decodeServerBinary(buf([0x05, 0x00, 0x02, 0x00, 0x25, 0x00, 0x64, 0x00, 0x3c]))).toBeNull();
    expect(decodeServerBinary(buf([0x05, 0x00, 0x02, 0x00, 0x25, 0x00, 0x64, 0x00, 0x3c, 0x01, 0x00]))).toBeNull();
    expect(decodeServerBinary(buf([0x05, 0x00, 0x00, 0x00, 0x00, 0x00, 0x0a, 0x00, 0x0a, 0x00]))).toBeNull();
    expect(decodeServerBinary(buf([0x05, 0x00, 0x04, 0x00, 0x00, 0x00, 0x0a, 0x00, 0x0a, 0x00]))).toBeNull();
    expect(decodeServerBinary(buf([0x05, 0x02, 0x02, 0x00, 0x25, 0x00, 0x64, 0x00, 0x3c, 0x01]))).toBeNull();
  });

  it('롱·숏 전체 합계 (TODO 115): rules.rs long_short_encoding 과 같은 예시', () => {
    expect(OP_LONG_SHORT).toBe(7);
    expect(LONG_SHORT_BYTES).toBe(7);
    expect(decodeServerBinary(buf([0x07, 0x07, 0x00, 0x02, 0x01, 0x0c, 0x00]))).toEqual({ type: 'longShort', players: 7, long: 258, short: 12 });
    // 길이가 틀리면 버림. 옛 줄다리기(op 6)도 모르는 프레임이라 버림
    expect(decodeServerBinary(buf([0x07, 0, 0, 0, 0, 0]))).toBeNull();
    expect(decodeServerBinary(buf([0x07, 0, 0, 0, 0, 0, 0, 0]))).toBeNull();
    expect(decodeServerBinary(buf([0x06, 0x01, 0xdb, 0x02, 0x01, 0x03, 0x00, 0x02, 0x01]))).toBeNull();
  });

  it('내 롱·숏 개수: 합쳐서 10개, 다 쓰면 반대쪽에서 하나 옮겨 옴', () => {
    expect(LS_MAX_PER_PLAYER).toBe(10);
    let own = { long: 0, short: 0 };
    for (let i = 0; i < 12; i++) own = pressLongShort(own, true);
    expect(own).toEqual({ long: 10, short: 0 });
    for (let i = 0; i < 3; i++) own = pressLongShort(own, false);
    expect(own).toEqual({ long: 7, short: 3 });
    own = pressLongShort(own, true);
    expect(own).toEqual({ long: 8, short: 2 });
    expect(pressLongShort({ long: 2, short: 1 }, false)).toEqual({ long: 2, short: 2 });
  });

  it('옛 화면 (080 이전): op 5 를 모르는 해석기는 null 로 건너뜀', () => {
    // 080 이전 decodeServerBinary 의 분기(op 1·2·3 만)를 그대로 흉내: 모르는 op 는 null
    const oldDecode = (data: ArrayBuffer) => {
      const op = new DataView(data).getUint8(0);
      return op === 1 || op === 2 || op === 3 ? decodeServerBinary(data) : null;
    };
    expect(oldDecode(buf([0x05, 0x00, 0x02, 0x00, 0x25, 0x00, 0x64, 0x00, 0x1e, 0x01]))).toBeNull();
    // 게이지(op 3)는 그대로 읽힘
    expect(oldDecode(buf([0x03, 0x00, 0x0c, 0x00, 0x03, 0x00, 0xff, 0xff]))).toEqual({ type: 'gauge', room: 'kr', yeongcha: 12, long: 3, short: 65535 });
  });

  it('점프 (TODO 070): 보내는 바이트, 묶음에서 외침과 나눔, 모르는 번호는 버림', () => {
    // 065 rules.rs 와 같은 바이트 [op=2][code=4]
    expect(bytes(encodeJump())).toEqual([0x02, 0x04]);
    expect(JUMP_CODE).toBe(4);
    // (1, 영), (300, 점프), (7, 점프), (9, 7=모르는 번호. 5·6 은 절: TODO 109)
    expect(decodeServerBinary(buf([0x02, 0x04, 0x01, 0x00, 0x00, 0x2c, 0x01, 0x04, 0x07, 0x00, 0x04, 0x09, 0x00, 0x07]))).toEqual({
      type: 'shouts',
      items: [{ id: 1, code: 0 }],
      jumps: [300, 7],
      bows: [],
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
    // 한 세계 (TODO 101 B): world 2, room 칸 없음
    const m = parseServerText(
      JSON.stringify({ t: 'welcome', id: 7, world: 2, hall: 2, players: [{ id: 7, nick: '개미', shirt: 'AA==', x: 1, z: 2, yaw: 192, stance: 'long' }, { id: 8 }] })
    );
    // chat 칸이 없는 옛 서버면 채팅 켜짐 (TODO 093)
    expect(m).toEqual({ t: 'welcome', id: 7, world: 2, hall: 2, players: [{ id: 7, nick: '개미', shirt: 'AA==', x: 1, z: 2, yaw: 192, stance: 'long' }], chat: true });
    // world 칸이 없으면 1 (예전 서버)
    expect(parseServerText('{"t":"welcome","id":1,"hall":1,"players":[]}')).toEqual({ t: 'welcome', id: 1, world: 1, hall: 1, players: [], chat: true });
  });

  it('순간이동 (TODO 101 B5): 요청·소식 JSON', () => {
    expect(JSON.parse(encodeTp('kr_room'))).toEqual({ t: 'tp', to: 'kr_room' });
    expect(parseServerText('{"t":"tp","id":7,"to":"us_room","x":3100,"z":-1200}')).toEqual({ t: 'tp', id: 7, to: 'us_room', x: 3100, z: -1200 });
    expect(parseServerText('{"t":"tp","id":7,"to":"moon","x":0,"z":0}')).toBeNull();
    expect(parseServerText('{"t":"tp","id":7,"to":"yard","x":"0","z":0}')).toBeNull();
    expect(parseServerText('{"t":"tp","to":"yard","x":0,"z":4200}')).toBeNull();
  });

  it('join / leave / error / 잘못된 값', () => {
    expect(parseServerText('{"t":"join","id":3,"nick":"a","shirt":"b","x":0,"z":0,"yaw":0}')).toEqual({
      t: 'join',
      player: { id: 3, nick: 'a', shirt: 'b', x: 0, z: 0, yaw: 0, stance: null },
    });
    expect(parseServerText('{"t":"leave","id":3}')).toEqual({ t: 'leave', id: 3 });
    expect(parseServerText('{"t":"error","code":"full_all"}')).toEqual({ t: 'error', code: 'full_all' });
    expect(parseServerText('{"t":"welcome","id":"1","hall":1,"players":[]}')).toBeNull();
    expect(parseServerText('{"t":"welcome","id":1,"hall":1}')).toBeNull();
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
    expect(clampToBounds(-9000, 9000)).toEqual({ x: X_MIN, z: Z_MAX });
    expect(clampToBounds(X_MAX + 1, Z_MIN - 1)).toEqual({ x: X_MAX, z: Z_MIN });
    expect(clampToBounds(10, 20)).toEqual({ x: 10, z: 20 });
    // 한 세계 (TODO 101 B → 103): 세계 네모 x ±70m, z −50..80m (서버와 같음)
    expect([X_MIN, X_MAX, Z_MIN, Z_MAX]).toEqual([-7000, 7000, -5000, 8000]);
    expect(clampToBounds(0, 7900)).toEqual({ x: 0, z: 7900 });
    expect(clampToBounds(0, 8100)).toEqual({ x: 0, z: 8000 });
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
    expect(prayerLabel(p(2, 37, 100, 60))).toBe('2단계 · 37/100 줄어드는 중');
    expect(prayerLabel(p(2, 37, 100, 0))).toBe('2단계 · 영차 37/100');
    expect(prayerLabel(p(1, 0, 10, 10))).toBe('1단계 · 영차 0/10');
    expect(prayerLabel(p(3, 700, 1000, 180, true))).toBe('3단계 달성! 영차 폭발');
    expect(prayerFill(p(2, 37, 100, 60))).toBe(0.37);
    expect(prayerFill(p(1, 0, 10, 10))).toBe(0);
    expect(prayerFill(p(1, 15, 10, 10))).toBe(1);
    expect(prayerFill(p(3, 700, 1000, 180, true))).toBe(1); // 달성 뒤 가득 유지
    expect(prayerFill(p(1, 5, 0, 10))).toBe(0);
    // 단계를 아직 모름: 10초 영차를 1단계로
    expect(prayerFromGauge(4)).toEqual(p(1, 4, 10, 0));
    expect(prayerFill(prayerFromGauge(5))).toBe(0.5);
    // 축포 알림
    expect(prayerBanner(1)).toBe('🎆 2단계! 다음은 영차 100번');
    expect(prayerBanner(2)).toBe('🎆 3단계! 다음은 영차 1000번');
    expect(prayerBanner(3)).toBe('🎆 3단계 달성! 영차 폭발');
    expect(prayerBanner(0)).toBeNull();
  });

  it('통 새기 (TODO 085)', () => {
    const p2 = { level: 2, maxed: false, count: 37, goal: 100, windowS: 60, celebrate: 0 };
    expect(leakedCount(p2, 0)).toBe(37);
    expect(leakedCount(p2, 3000)).toBeCloseTo(37 - (100 / 60) * 3, 9); // 초당 100/60
    expect(leakedCount(p2, 120_000)).toBe(0); // 0 아래로는 가지 않음
    expect(leakedCount({ ...p2, windowS: 0 }, 60_000)).toBe(37); // 외치는 동안은 안 샘
    expect(leakedCount(p2, -500)).toBe(37); // 시계가 거꾸로 가도 늘지 않음
    const p1 = { level: 1, maxed: false, count: 10, goal: 10, windowS: 10, celebrate: 0 };
    expect(leakedCount(p1, 2000)).toBeCloseTo(8, 9);
    const over = { level: 1, maxed: false, count: 12, goal: 10, windowS: 10, celebrate: 0 };
    expect(leakedCount(over, 0)).toBe(10); // 목표를 넘지 않음
    expect(prayerLabel({ ...p2, count: 36.7 })).toBe('2단계 · 36/100 줄어드는 중');
  });

  it('롱·숏 막대: 입장 인원 × 10 대비 너비, 합은 100 이하', () => {
    expect(longShortMax({ players: 7, long: 0, short: 0 })).toBe(70);
    expect(longShortBar({ players: 0, long: 0, short: 0 })).toEqual({ long: 0, short: 0 });
    expect(longShortBar({ players: 10, long: 25, short: 10 })).toEqual({ long: 25, short: 10 });
    expect(longShortBar({ players: 1, long: 10, short: 0 })).toEqual({ long: 100, short: 0 });
    // 막 나간 사람 때문에 잠깐 최대를 넘어도 넘치지 않음
    const over = longShortBar({ players: 1, long: 15, short: 5 });
    expect(over.long + over.short).toBe(100);
  });

  it('실시간 주소', () => {
    expect(realtimeUrl('wss://api.rsindicatortracker.xyz/ws/temple', { protocol: 'https:', host: 'x' })).toBe('wss://api.rsindicatortracker.xyz/ws/temple');
    expect(realtimeUrl(undefined, { protocol: 'http:', host: 'localhost:5173' })).toBe('ws://localhost:5173/ws/temple');
    expect(realtimeUrl('  ', { protocol: 'https:', host: 'a.b' })).toBe('wss://a.b/ws/temple');
    expect(statusUrl('wss://api.rsindicatortracker.xyz/ws/temple')).toBe('https://api.rsindicatortracker.xyz/ws/temple/status');
    expect(statusUrl('ws://localhost:5173/ws/temple')).toBe('http://localhost:5173/ws/temple/status');
  });
});

describe('기도원 채팅 (TODO 093, 서버 rules.rs 와 같은 예시)', () => {
  it('chat·chat_off·chat_on 읽기, welcome 의 chat', () => {
    expect(parseServerText('{"id":3,"t":"chat","text":"영차"}')).toEqual({ t: 'chat', id: 3, text: '영차' });
    expect(parseServerText('{"t":"chat","id":3}')).toBeNull();
    expect(parseServerText('{"t":"chat","id":3,"text":""}')).toBeNull();
    expect(parseServerText('{"t":"chat_off"}')).toEqual({ t: 'chat_off' });
    expect(parseServerText('{"t":"chat_on"}')).toEqual({ t: 'chat_on' });
    const w = parseServerText('{"t":"welcome","id":1,"room":"KOSDAQ","hall":1,"players":[],"chat":false}');
    expect(w && w.t === 'welcome' ? w.chat : null).toBe(false);
  });

  it('정리: 공백 모으기·제어·보이지 않는 문자', () => {
    expect(cleanChat('  영차   가즈아\n ')).toBe('영차 가즈아');
    expect(cleanChat('a\n\tb\u0007c')).toBe('a b c');
    expect(cleanChat('롱\u202E숏\u200B')).toBe('롱 숏');
    expect(cleanChat('\u200B ')).toBe('');
  });

  it('길이는 문자 수 (80자까지)', () => {
    expect(checkChat('가'.repeat(CHAT_MAX_CHARS))).toEqual({ ok: true, text: '가'.repeat(CHAT_MAX_CHARS) });
    expect(checkChat('가'.repeat(CHAT_MAX_CHARS + 1))).toEqual({ ok: false, reason: 'long' });
    // 이모지 하나 = 1자
    expect(checkChat('🐂'.repeat(CHAT_MAX_CHARS)).ok).toBe(true);
    expect(checkChat('   ')).toEqual({ ok: false, reason: 'empty' });
  });

  it('링크 막기', () => {
    for (const t of ['http://abc.com', 'HTTPS://x.y', 'www.naver', '여기로 abc.co/kr 와', 'abc.xyz/123', 'spam.com', '놀러와 site.kr', 'open.kakao.com 들어와']) {
      expect(hasLink(t)).toBe(true);
    }
    for (const t of ['3.5% 올랐다', 'e.g. 롱', '삼성전자 가즈아', 'a.b', '1.25x', 'ok.computer']) {
      expect(hasLink(t)).toBe(false);
    }
    expect(checkChat('spam.com')).toEqual({ ok: false, reason: 'link' });
  });

  it('제한: 몰아서 3번, 초당 1번, 같은 말 5초', () => {
    const g = new ChatLimiter(0);
    expect(g.take('a', 0)).toBe('ok');
    expect(g.take('b', 0)).toBe('ok');
    expect(g.take('c', 0)).toBe('ok');
    expect(g.take('d', 0)).toBe('rate');
    expect(g.take('d', 1000)).toBe('ok');
    expect(g.take('d', 3000)).toBe('repeat');
    expect(g.take('e', 3000)).toBe('ok');
    expect(g.take('d', 6500)).toBe('ok');
  });

  it('원형 버퍼: 101번째가 들어오면 가장 오래된 것이 빠진다', () => {
    const r = new ChatRing<number>(100);
    expect(r.toArray()).toEqual([]);
    for (let i = 1; i <= 100; i++) r.push(i);
    expect(r.size).toBe(100);
    expect(r.toArray()[0]).toBe(1);
    r.push(101);
    expect(r.size).toBe(100);
    const all = r.toArray();
    expect(all[0]).toBe(2);
    expect(all[99]).toBe(101);
    for (let i = 102; i <= 350; i++) r.push(i);
    expect(r.toArray()[0]).toBe(251);
    expect(r.toArray()[99]).toBe(350);
    r.clear();
    expect(r.size).toBe(0);
    expect(r.toArray()).toEqual([]);
  });
});

describe('기도원 휴대폰 조작 배치 (TODO 095)', () => {
  it('저장된 손: left 만 왼손잡이, 나머지(없음·이상한 값)는 오른손잡이', () => {
    expect(parseHand('left')).toBe('left');
    expect(parseHand('right')).toBe('right');
    expect(parseHand(null)).toBe('right');
    expect(parseHand('')).toBe('right');
    expect(parseHand('LEFT')).toBe('right');
    expect(HAND_KEY).toBe('temple_hand_v1');
  });

  it('조이스틱 자리: 오른손잡이는 왼쪽 아래, 왼손잡이는 오른쪽 아래, 위쪽은 늘 카메라', () => {
    expect(inStickZone(0.2, 0.8, 'right')).toBe(true);
    expect(inStickZone(0.8, 0.8, 'right')).toBe(false);
    expect(inStickZone(0.8, 0.8, 'left')).toBe(true);
    expect(inStickZone(0.2, 0.8, 'left')).toBe(false);
    // 위 40% 는 어느 쪽이든 조이스틱이 아님
    expect(inStickZone(0.2, 0.1, 'right')).toBe(false);
    expect(inStickZone(0.8, 0.1, 'left')).toBe(false);
    expect(inStickZone(0.2, STICK_ZONE_TOP, 'right')).toBe(true);
    expect(inStickZone(0.2, STICK_ZONE_TOP - 0.01, 'right')).toBe(false);
    // 가운데 줄은 한쪽에만 속함
    expect(inStickZone(0.5, 0.9, 'right')).toBe(false);
    expect(inStickZone(0.5, 0.9, 'left')).toBe(true);
  });

  it('행동 버튼: 5개 (절 포함), 영차가 가장 크고 모서리, 손가락 크기(44px) 이상', () => {
    expect(TOUCH_ACTIONS.map((a) => a.id)).toEqual(['yeongcha', 'jump', 'long', 'short', 'bow']); // 절: TODO 109
    const yc = TOUCH_ACTIONS[0];
    expect(yc.side).toBe(0);
    expect(yc.bottom).toBe(0);
    for (const a of TOUCH_ACTIONS) {
      expect(a.size).toBeGreaterThanOrEqual(44);
      if (a.id !== 'yeongcha') expect(a.size).toBeLessThan(yc.size);
    }
  });

  it('행동 버튼끼리 8px 이상 떨어지고 모두 묶음 상자 안', () => {
    const c = TOUCH_ACTIONS.map((a) => ({ x: a.side + a.size / 2, y: a.bottom + a.size / 2, r: a.size / 2 }));
    for (let i = 0; i < c.length; i++) {
      for (let j = i + 1; j < c.length; j++) {
        const gap = Math.hypot(c[i].x - c[j].x, c[i].y - c[j].y) - c[i].r - c[j].r;
        expect(gap).toBeGreaterThanOrEqual(8);
      }
    }
    for (const a of TOUCH_ACTIONS) {
      expect(a.side + a.size).toBeLessThanOrEqual(TOUCH_ACTIONS_BOX.width);
      expect(a.bottom + a.size).toBeLessThanOrEqual(TOUCH_ACTIONS_BOX.height);
    }
    // 360px 화면에서 조이스틱 쪽 절반을 넘지 않음 (여백 16px 포함)
    expect(TOUCH_ACTIONS_BOX.width + 16).toBeLessThanOrEqual(180);
  });
});

describe('기도원 시간 제한 없음 · 팻말 (TODO 096 → 101)', () => {
  it('096 닫기 소식(closing)은 읽지 않고, closed_hours 는 모르는 오류 (서버가 더 보내지 않음)', () => {
    expect(parseServerText('{"t":"closing","in_s":300}')).toBeNull();
    expect(errorMessage('closed_hours')).toBe('실시간 서버와 연결이 끊겼어요.');
  });

  it('가로 휴대폰 전체화면 안내: 터치 · 낮은 가로 · 전체화면 아님 · 입장 · 안 봤을 때만 (TODO 101 D5)', () => {
    const on = { touch: true, lowLandscape: true, full: false, inside: true, seen: false };
    expect(landscapeHintVisible(on)).toBe(true);
    expect(landscapeHintVisible({ ...on, touch: false })).toBe(false);
    expect(landscapeHintVisible({ ...on, lowLandscape: false })).toBe(false);
    expect(landscapeHintVisible({ ...on, full: true })).toBe(false);
    expect(landscapeHintVisible({ ...on, inside: false })).toBe(false);
    expect(landscapeHintVisible({ ...on, seen: true })).toBe(false);
    expect(LOW_LANDSCAPE_QUERY).toBe('(orientation: landscape) and (max-height: 500px)');
    expect(LANDSCAPE_HINT_KEY).toBe('temple.landscapeHint');
  });

  it('welcome 팻말 칸, join 팻말', () => {
    const w = parseServerText(
      JSON.stringify({
        t: 'welcome',
        id: 1,
        world: 2,
        hall: 1,
        players: [
          { id: 1, nick: 'a', shirt: 'A', x: 0, z: 0, yaw: 0, stance: null, sign: 'NASDAQ:AAPL' },
          { id: 2, nick: 'b', shirt: 'B', x: 0, z: 0, yaw: 0, stance: null, sign: null },
        ],
        chat: true,
      })
    );
    expect(w).toEqual({
      t: 'welcome',
      id: 1,
      world: 2,
      hall: 1,
      players: [
        { id: 1, nick: 'a', shirt: 'A', x: 0, z: 0, yaw: 0, stance: null, sign: 'NASDAQ:AAPL' },
        { id: 2, nick: 'b', shirt: 'B', x: 0, z: 0, yaw: 0, stance: null },
      ],
      chat: true,
    });
    expect(parseServerText('{"t":"join","id":3,"nick":"a","shirt":"b","x":0,"z":0,"yaw":0,"sign":"NYSE:BRK.B"}')).toEqual({
      t: 'join',
      player: { id: 3, nick: 'a', shirt: 'b', x: 0, z: 0, yaw: 0, stance: null, sign: 'NYSE:BRK.B' },
    });
  });

  it('팻말 모양: 서버 validate_sign 과 같음 (시장 1~10 A-Z, 티커 1~12 A-Z0-9.-)', () => {
    expect(validSign('NASDAQ:AAPL')).toBe(true);
    expect(validSign('NYSE:BRK.B')).toBe(true);
    expect(validSign('NYSE:BF-B')).toBe(true);
    expect(validSign('A:1')).toBe(true);
    expect(validSign('ABCDEFGHIJ:ABCDEFGHIJ12')).toBe(true);
    expect(validSign('ABCDEFGHIJK:A')).toBe(false); // 시장 11자
    expect(validSign('NASDAQ:ABCDEFGHIJ123')).toBe(false); // 티커 13자
    expect(validSign('nasdaq:AAPL')).toBe(false);
    expect(validSign('NASDAQ:aapl')).toBe(false);
    expect(validSign('NASDAQ1:AAPL')).toBe(false);
    expect(validSign('NASDAQ:')).toBe(false);
    expect(validSign(':AAPL')).toBe(false);
    expect(validSign('AAPL')).toBe(false);
    expect(validSign('NASDAQ:AA:PL')).toBe(false);
    expect(validSign('NASDAQ:AA PL')).toBe(false);
    expect(validSign('NASDAQ:AAPL\n')).toBe(false);
    expect(validSign(null)).toBe(false);
    expect(validSign(5)).toBe(false);
    expect(signOf(' nasdaq ', 'aapl')).toBe('NASDAQ:AAPL');
    expect(signOf('NYSE', 'brk.b')).toBe('NYSE:BRK.B');
    expect(signOf('', 'AAPL')).toBeNull();
    expect(signOf('NASDAQ', 'TOO/LONG')).toBeNull();
    expect(splitSign('NYSE:BRK.B')).toEqual({ market: 'NYSE', ticker: 'BRK.B' });
    expect(parseStoredSign('AMEX:SPY')).toBe('AMEX:SPY');
    expect(parseStoredSign('junk')).toBeNull();
    expect(parseStoredSign(null)).toBeNull();
    expect(SIGN_KEY).toBe('temple_sign_v1');
  });

  it('입장·팻말 JSON: 사원(room) 칸 없음 (TODO 101), 팻말은 모양이 맞을 때만', () => {
    expect(JSON.parse(encodeJoin({ nick: 'a', shirt: 'S', sign: 'NASDAQ:AAPL' }))).toEqual({ t: 'join', nick: 'a', shirt: 'S', sign: 'NASDAQ:AAPL' });
    expect(JSON.parse(encodeJoin({ nick: 'a', shirt: 'S', sign: null }))).toEqual({ t: 'join', nick: 'a', shirt: 'S' });
    expect(JSON.parse(encodeJoin({ nick: 'a', shirt: 'S' }))).toEqual({ t: 'join', nick: 'a', shirt: 'S' });
    expect(JSON.parse(encodeJoin({ nick: 'a', shirt: 'S', sign: 'bad' }))).toEqual({ t: 'join', nick: 'a', shirt: 'S' });
    expect(encodeSign('NASDAQ:AAPL')).toBe('{"t":"sign","sign":"NASDAQ:AAPL"}');
    expect(encodeSign(null)).toBe('{"t":"sign","sign":null}');
    expect(encodeSign('bad')).toBe('{"t":"sign","sign":null}');
  });

  it('팻말 소식 읽기: id + 팻말 또는 null, 틀린 글은 버림', () => {
    expect(parseServerText('{"t":"sign","id":7,"sign":"NASDAQ:AAPL"}')).toEqual({ t: 'sign', id: 7, sign: 'NASDAQ:AAPL' });
    expect(parseServerText('{"t":"sign","id":7,"sign":null}')).toEqual({ t: 'sign', id: 7, sign: null });
    expect(parseServerText('{"t":"sign","id":7}')).toEqual({ t: 'sign', id: 7, sign: null });
    expect(parseServerText('{"t":"sign","id":7,"sign":"<b>"}')).toBeNull();
    expect(parseServerText('{"t":"sign","id":7,"sign":3}')).toBeNull();
    expect(parseServerText('{"t":"sign","sign":"NASDAQ:AAPL"}')).toBeNull();
    // 입장 소식의 틀린 팻말은 없는 것으로
    const j = parseServerText('{"t":"join","id":3,"nick":"a","shirt":"b","x":0,"z":0,"yaw":0,"sign":"x y"}');
    expect(j).toEqual({ t: 'join', player: { id: 3, nick: 'a', shirt: 'b', x: 0, z: 0, yaw: 0, stance: null } });
  });

  it('SignLimiter: 서버 SignGuard 와 같음 (입장 팻말은 세지 않음, 같은 팻말은 몫을 쓰지 않음, 5초 + 여유)', () => {
    const gap = SIGN_MIN_INTERVAL_S * 1000 + SIGN_SEND_MARGIN_MS;
    expect(SIGN_MIN_INTERVAL_S).toBe(5);
    const l = new SignLimiter(null);
    l.reset('NASDAQ:AAPL'); // 입장 때 든 팻말
    expect(l.sign).toBe('NASDAQ:AAPL');
    expect(l.check('NASDAQ:AAPL', 0)).toEqual({ kind: 'same' });
    expect(l.take('NASDAQ:MSFT', 1000)).toEqual({ kind: 'ok' }); // 입장 바로 뒤에도 첫 바꾸기는 됨
    expect(l.sign).toBe('NASDAQ:MSFT');
    expect(l.take('NASDAQ:MSFT', 1100)).toEqual({ kind: 'same' }); // 같은 것: 기다릴 필요 없이 버림
    expect(l.take('NYSE:KO', 1000 + gap - 1)).toEqual({ kind: 'wait', waitMs: 1 });
    expect(l.waitMs(1000 + 2000)).toBe(gap - 2000);
    expect(l.take(null, 1000 + gap)).toEqual({ kind: 'ok' }); // 내리기도 바꾸기로 셈
    expect(l.sign).toBeNull();
    expect(l.check(null, 1000 + gap + 10)).toEqual({ kind: 'same' });
    expect(l.check('NYSE:KO', 1000 + gap + 10).kind).toBe('wait');
    // 서버가 알린 내 팻말로 맞춤 (몫은 그대로)
    l.confirm('AMEX:SPY');
    expect(l.sign).toBe('AMEX:SPY');
    expect(l.check('AMEX:SPY', 0)).toEqual({ kind: 'same' });
    // 다시 입장하면 몫도 처음부터
    l.reset(null);
    expect(l.waitMs(1000 + gap + 10)).toBe(0);
    expect(l.check('NYSE:KO', 1000 + gap + 10)).toEqual({ kind: 'ok' });
    expect(signWaitText(gap)).toBe('잠시 후 다시 바꿀 수 있어요 (5초)');
    expect(signWaitText(4200 + SIGN_SEND_MARGIN_MS)).toBe('잠시 후 다시 바꿀 수 있어요 (5초)');
    expect(signWaitText(4000 + SIGN_SEND_MARGIN_MS)).toBe('잠시 후 다시 바꿀 수 있어요 (4초)');
    expect(signWaitText(10)).toBe('잠시 후 다시 바꿀 수 있어요 (1초)');
  });

  it('팻말 그림 배치: 판·가격 띠는 이름표 위, 글자 크기 맞추기', () => {
    expect(PICKET_H).toBeCloseTo(1.875, 5);
    expect(PICKET_W).toBe(1.25);
    expect(PICKET_TOP_Y - PICKET_H * (1 - PICKET_BOARD_UV)).toBeGreaterThan(2.2); // 판 아래 끝이 이름표(~2.19) 위
    // 가격 띠 (TODO 104): 판 바로 아래, 아래 끝도 이름표 위
    expect(PRICE_STRIP_TOP).toBeGreaterThan(PICKET_TEX_H * (1 - PICKET_BOARD_UV) - 1);
    expect(PICKET_TOP_Y - (PICKET_H * (PRICE_STRIP_TOP + PRICE_STRIP_H)) / PICKET_TEX_H).toBeGreaterThan(2.2);
    expect(fitFontPx(100, 200, 76, 30)).toBe(76);
    expect(fitFontPx(400, 200, 76, 30)).toBe(38);
    expect(fitFontPx(4000, 200, 76, 30)).toBe(30);
    expect(fitFontPx(0, 200, 76, 30)).toBe(76);
  });
});

describe('팻말 아래 가격 (TODO 104)', () => {
  it('가격 글자: 자릿수·쉼표', () => {
    expect(formatSignPrice(189.32)).toBe('$189.32');
    expect(formatSignPrice(189.3)).toBe('$189.30');
    expect(formatSignPrice(1234.567)).toBe('$1,234.57');
    expect(formatSignPrice(0.51234)).toBe('$0.5123');
    expect(formatSignPrice(712345.6)).toBe('$712,346');
    expect(formatSignPrice(Number.NaN)).toBe('');
  });

  it('등락률 글자와 방향 (오름 ▲ · 내림 ▼ · 보합)', () => {
    expect(formatSignChange(1.2406)).toEqual({ text: '▲1.24%', dir: 'up' });
    expect(formatSignChange(-0.5)).toEqual({ text: '▼0.50%', dir: 'down' });
    expect(formatSignChange(0.001)).toEqual({ text: '0.00%', dir: 'flat' });
    expect(formatSignChange(-0.004)).toEqual({ text: '0.00%', dir: 'flat' });
    expect(formatSignChange(null)).toEqual({ text: '', dir: 'flat' });
  });

  it('같은 그림 판단: 보이는 글자가 같으면 같은 키', () => {
    expect(picketPriceKey(null)).toBe('');
    expect(picketPriceKey({ price: 189.321, changePct: 1.2401, closed: false })).toBe(picketPriceKey({ price: 189.324, changePct: 1.2449, closed: false }));
    expect(picketPriceKey({ price: 189.32, changePct: 1.24, closed: false })).not.toBe(picketPriceKey({ price: 189.32, changePct: 1.24, closed: true }));
    expect(picketPriceKey({ price: 189.32, changePct: 1.24, closed: false })).not.toBe(picketPriceKey({ price: 189.33, changePct: 1.24, closed: false }));
  });

  // 글자 폭 = 글자 수 × 글자 크기 × 0.6 으로 흉내
  const measure = (text: string, font: string) => text.length * Number(/ (\d+)px/.exec(font)?.[1] ?? 0) * 0.6;

  it('띠 배치: 짧으면 기본 크기, 길면 줄여서 그림 폭 안', () => {
    const short = layoutPriceStrip(measure, '$9.50', '▲1.00%', false);
    expect(short.size).toBe(28);
    expect(short.tagW).toBe(0);
    const long = layoutPriceStrip(measure, '$712,346', '▼12.34%', true);
    expect(long.size).toBeLessThan(28);
    expect(long.tagW).toBeGreaterThan(0);
    expect(long.stripW).toBeLessThanOrEqual(PICKET_TEX_W - 12);
    const huge = layoutPriceStrip(measure, '$123,456,789,012', '▲123.45%', true);
    expect(huge.size).toBe(16);
    expect(huge.stripW).toBeLessThanOrEqual(PICKET_TEX_W - 12);
    expect(huge.priceW + huge.changeW + huge.tagW + 8 * 2).toBeLessThanOrEqual(PICKET_TEX_W - 12 - 24 + 0.01);
  });

  it('PicketCache.setPrices: 가격이 달라진 팻말만 다시 그림', () => {
    const drawn: string[] = [];
    const ctx = {
      clearRect: () => drawn.push('clear'),
      fillRect: () => {},
      beginPath: () => {},
      moveTo: () => {},
      arcTo: () => {},
      closePath: () => {},
      fill: () => {},
      save: () => {},
      clip: () => {},
      restore: () => {},
      stroke: () => {},
      roundRect: () => drawn.push('strip'),
      fillText: () => {},
      measureText: (t: string) => ({ width: t.length * 14 }),
    };
    const g = globalThis as { document?: unknown };
    const prevDoc = g.document;
    g.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
    try {
      const cache = new PicketCache();
      cache.acquire('NASDAQ:AAPL', 'AAPL', 'NASDAQ');
      cache.acquire('NYSE:KO', 'KO', 'NYSE');
      expect(drawn.filter((d) => d === 'strip').length).toBe(0); // 가격 없으면 띠 없음
      const p1 = new Map([['AAPL', { price: 189.32, changePct: 1.24, closed: false }]]);
      expect(cache.setPrices(p1)).toBe(1);
      expect(cache.setPrices(new Map(p1))).toBe(0); // 같은 값이면 다시 안 그림
      const p2 = new Map([
        ['AAPL', { price: 189.32, changePct: 1.24, closed: true }],
        ['KO', { price: 60, changePct: -0.2, closed: true }],
      ]);
      expect(cache.setPrices(p2)).toBe(2);
      // 나중에 든 팻말도 지금 가격으로 그림
      drawn.length = 0;
      cache.acquire('NASDAQ:MSFT', 'MSFT', 'NASDAQ');
      expect(drawn.includes('strip')).toBe(false);
      expect(cache.setPrices(new Map([...p2, ['MSFT', { price: 410, changePct: 0, closed: true }]]))).toBe(1);
      // 값이 빠지면 띠 없는 그림으로 (다시 그림)
      expect(cache.setPrices(new Map())).toBe(3);
      cache.dispose();
    } finally {
      g.document = prevDoc;
    }
  });
});

describe('108배 통신 (TODO 109)', () => {
  it('절 보내기 [2, 5], 서버 SHOUT_BOW·SHOUT_BOW_DONE 과 같은 번호', () => {
    expect(Array.from(new Uint8Array(encodeBow().buffer))).toEqual([0x02, 0x05]);
    expect([BOW_CODE, BOW_DONE_CODE, BOW_GOAL]).toEqual([5, 6, 108]);
  });

  it('외침 묶음 속 절·마침은 bows 로 (외침·점프와 섞여도)', () => {
    // (1, 절), (2, 영), (3, 마침), (4, 점프)
    expect(decodeServerBinary(buf([0x02, 0x04, 0x01, 0x00, 0x05, 0x02, 0x00, 0x00, 0x03, 0x00, 0x06, 0x04, 0x00, 0x04]))).toEqual({
      type: 'shouts',
      items: [{ id: 2, code: 0 }],
      jumps: [4],
      bows: [
        { id: 1, done: false },
        { id: 3, done: true },
      ],
    });
  });

  it('welcome 의 bows: 1..107 만 담고, 없거나 이상하면 빼고', () => {
    const w = parseServerText(
      JSON.stringify({
        t: 'welcome',
        id: 1,
        world: 2,
        hall: 1,
        chat: true,
        players: [
          { id: 1, nick: 'a', shirt: '', x: 0, z: 0, yaw: 0, stance: null, sign: null, bows: 37 },
          { id: 2, nick: 'b', shirt: '', x: 0, z: 0, yaw: 0, stance: null, sign: null, bows: 0 },
          { id: 3, nick: 'c', shirt: '', x: 0, z: 0, yaw: 0, stance: null, sign: null },
          { id: 4, nick: 'd', shirt: '', x: 0, z: 0, yaw: 0, stance: null, sign: null, bows: 500 },
        ],
      }),
    );
    expect(w?.t).toBe('welcome');
    if (w?.t !== 'welcome') return;
    expect(w.players.map((p) => p.bows)).toEqual([37, undefined, undefined, undefined]);
  });

  it('머리 위 표: 진행 중 n/108, 마친 뒤 10초는 완료, 0 이면 없음', () => {
    expect(bowTagText(37, 0, 1000)).toBe('🙏 37/108');
    expect(bowTagText(0, 5000, 1000)).toBe('🎉 108배 완료');
    expect(bowTagText(0, 500, 1000)).toBe(null);
  });
});
