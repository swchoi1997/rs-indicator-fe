/**
 * 국내관 수급 알림판 (TODO 111): 기준 글, 장중 선 배율, 숫자 표, 세운 자리
 */

import { describe, it, expect } from './harness.ts';
import { minuteOf, noticeLines, noticeMessage, noticeNumbers, noticeTime, type NoticeMarket, type NoticeRow } from '../src/components/fun/temple/templeNoticeBoard.ts';
import { KR_NOTICES, KR_NOTICE_SIZE, KR_ROOM, ROOM_ORIGIN, TP_ARRIVE, noticeAxes, noticeFootBoxes, worldObstacles } from '../src/components/fun/temple/templeWorld.ts';

const row = (hm: string, f: number, p: number, i: number): NoticeRow => ({ sync_at: `2026-12-11 ${hm}:00`, foreigner_net: f, individual_net: p, institution_net: i });
const market = (over: Partial<NoticeMarket> = {}): NoticeMarket => ({
  dt: '20261211',
  lastSync: '2026-12-11 12:15:00',
  items: [row('09:00', 0, 0, 0), row('12:15', -300e8, 100e8, 200e8)],
  ...over,
});

describe('수급 알림판: 내용', () => {
  it('기준 글: 오늘은 시각, 지난 거래일은 날짜 + 마감', () => {
    expect(minuteOf('2026-12-11T09:05:00')).toBe(545);
    expect(minuteOf('')).toBe(null);
    expect(noticeTime(market(), '20261211')).toBe('12:15 기준');
    expect(noticeTime(market({ lastSync: undefined }), '20261211')).toBe('12:15 기준');
    expect(noticeTime(market(), '20261212')).toBe('12/11 마감');
  });

  it('장중 선: 09:00~15:30 가로, 0 을 담은 세로', () => {
    const plot = noticeLines(market().items);
    if (!plot) throw new Error('선이 있어야 함');
    expect(plot.lines.map((l) => l.key)).toEqual(['foreigner', 'individual', 'institution']);
    expect(plot.zero).toBeCloseTo(0.6, 6);
    expect(plot.lines[0].points[1]).toEqual([0.5, 0]);
    expect(plot.lines[2].points[1]).toEqual([0.5, 1]);
    expect(noticeLines([])).toBe(null);
    // 모두 0 이어도 나누기 오류 없이 가운데
    expect(noticeLines([row('09:00', 0, 0, 0)])?.zero).toBe(0.5);
  });

  it('큰 숫자: 외국인·개인·기관 순서, 마지막 수집 값', () => {
    const n = noticeNumbers(market());
    expect(n.map((r) => r.label)).toEqual(['외국인', '개인', '기관']);
    expect(n.map((r) => r.text)).toEqual(['-300억', '+100억', '+200억']);
    expect(n.map((r) => r.sign)).toEqual(['down', 'up', 'up']);
    expect(noticeNumbers(market({ items: [] }))).toEqual([]);
  });

  it('불러오는 중·오류·빈 값 글', () => {
    expect(noticeMessage(null)).toBe('불러오는 중…');
    expect(noticeMessage({ status: 'error' })).toBe('수급을 불러오지 못했어요');
    expect(noticeMessage({ status: 'ready', market: market({ items: [] }) })).toBe('데이터가 없습니다.');
    expect(noticeMessage({ status: 'ready', market: market() })).toBe(null);
  });
});

describe('수급 알림판: 자리', () => {
  const center = ROOM_ORIGIN.kr.x;

  it('왼쪽 코스피·오른쪽 코스닥, 방 가운데 기준 거울 자리', () => {
    const [a, b] = KR_NOTICES;
    expect([a.id, b.id]).toEqual(['kospi', 'kosdaq']);
    expect(a.x < center && b.x > center).toBe(true);
    expect(a.x + b.x).toBeCloseTo(center * 2, 9);
    expect(a.z).toBe(b.z);
  });

  it('국내관 안, 도착 자리에서 앞면이 보이고 뒷벽 화면을 가리지 않음', () => {
    const [ax, az] = TP_ARRIVE.kr_room.map((v) => v / 100);
    for (const p of KR_NOTICES) {
      const { ux, uz, nx, nz } = noticeAxes(p);
      for (const s of [-1, 1]) {
        // 덮개 끝까지 (판 반폭 + 0.45)
        const x = p.x + s * ux * (KR_NOTICE_SIZE.w / 2 + 0.45);
        const z = p.z + s * uz * (KR_NOTICE_SIZE.w / 2 + 0.45);
        expect(x * 100 > KR_ROOM.x0 && x * 100 < KR_ROOM.x1).toBe(true);
        expect(z * 100 > KR_ROOM.z0 && z * 100 < KR_ROOM.z1).toBe(true);
        // 도착 자리에서 판 끝을 지나는 선이 뒷벽(방 기준 z −11.2)에 닿는 곳은 화면 줄(±15 m) 밖
        const wallZ = ROOM_ORIGIN.kr.z - 11.2;
        const hitX = ax + ((x - ax) * (wallZ - az)) / (z - az);
        expect(Math.abs(hitX - center) > 15).toBe(true);
      }
      const dx = ax - p.x;
      const dz = az - p.z;
      // 앞면 방향과 도착 자리 방향 사이가 30° 안
      expect((dx * nx + dz * nz) / Math.hypot(dx, dz)).toBeGreaterThan(Math.cos(Math.PI / 6));
    }
  });

  it('발 자리 상자는 부딪힘에 들어가고 사이로 빠져나가지 못함', () => {
    const rects = worldObstacles().rects;
    for (const p of KR_NOTICES) {
      const boxes = noticeFootBoxes(p);
      expect(boxes.length).toBe(28);
      for (let i = 4; i < boxes.length; i += 4) expect(Math.abs(boxes[i + 1] - boxes[i - 1]) < 0.5).toBe(true);
      const cx = p.x * 100;
      const cz = p.z * 100;
      let hit = false;
      for (let i = 0; i < rects.length; i += 4) if (cx > rects[i] && cx < rects[i + 2] && cz > rects[i + 1] && cz < rects[i + 3]) hit = true;
      expect(hit).toBe(true);
    }
  });
});
