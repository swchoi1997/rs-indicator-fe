// 국내관 수급 알림판 (TODO 111 → 114): 판 하나에 한 시장 (왼쪽 코스피, 오른쪽 코스닥). 오늘 주체별 누적 순매수 장중 선 + 큰 숫자 셋.
// 위쪽은 순수 함수 (시험에서 바로 부름), 아래 noticeBoardTexture 만 캔버스를 쓴다. 판 색은 창호 위 시세판과 같음
import * as THREE from 'three';
import { INVESTOR_FLOW_SUBJECTS } from '../../../constants/investor.ts';
import { flowNumbers, type FlowNetRow } from './templeChartTexture.ts';
import type { NoticeId } from './templeWorld.ts';
import { BOARD_BG, BOARD_EDGE, BOARD_INK, BOARD_MUTED, boardColor, fitText } from './templeDecor.ts';

export interface NoticeRow extends FlowNetRow {
  sync_at: string;
}

/** 한 시장의 하루 수급 (items 는 장중 누적, 마지막 수집 시각까지) */
export interface NoticeMarket {
  /** YYYYMMDD */
  dt: string;
  lastSync?: string;
  items: readonly NoticeRow[];
}

export type NoticeBoardData =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; market: NoticeMarket };

export const NOTICE_TITLE: Record<NoticeId, string> = { kospi: '코스피 당일 주체별 수급', kosdaq: '코스닥 당일 주체별 수급' };

type Sign = 'up' | 'down' | 'zero';
type SubjectKey = 'foreigner' | 'individual' | 'institution';
const ORDER: readonly SubjectKey[] = ['foreigner', 'individual', 'institution'];
const OPEN_MIN = 9 * 60;
const CLOSE_MIN = 15 * 60 + 30;

/** "YYYY-MM-DD HH:MM:SS" / ISO / "HH:MM" → 자정부터 분 (못 읽으면 null) */
export function minuteOf(raw: string | undefined): number | null {
  const m = /(?:^|[ T])(\d{2}):(\d{2})/.exec(raw ?? '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** 기준 글: 오늘이면 "HH:mm 기준", 지난 거래일이면 "MM/DD 마감" */
export function noticeTime(market: NoticeMarket, today: string): string {
  if (market.dt !== today) return `${market.dt.slice(4, 6)}/${market.dt.slice(6, 8)} 마감`;
  const min = minuteOf(market.lastSync) ?? minuteOf(market.items[market.items.length - 1]?.sync_at);
  if (min === null) return '오늘';
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')} 기준`;
}

export interface NoticeLine {
  key: SubjectKey;
  color: string;
  /** 0..1 (왼쪽 → 오른쪽), 0..1 (아래 → 위) */
  points: [number, number][];
}

/** 장중 선: 가로는 시각(09:00~15:30, 더 이르거나 늦은 값이 있으면 늘림), 세로는 0 을 꼭 담음. 그릴 값이 없으면 null */
export function noticeLines(items: readonly NoticeRow[]): { zero: number; lines: NoticeLine[] } | null {
  const rows = items.flatMap((row) => {
    const t = minuteOf(row.sync_at);
    return t === null ? [] : [{ t, row }];
  });
  if (rows.length === 0) return null;
  let t0 = OPEN_MIN;
  let t1 = CLOSE_MIN;
  let lo = 0;
  let hi = 0;
  for (const { t, row } of rows) {
    t0 = Math.min(t0, t);
    t1 = Math.max(t1, t);
    for (const k of ORDER) {
      lo = Math.min(lo, row[`${k}_net`]);
      hi = Math.max(hi, row[`${k}_net`]);
    }
  }
  const span = hi - lo;
  const y = (v: number) => (span === 0 ? 0.5 : (v - lo) / span);
  return {
    zero: y(0),
    lines: ORDER.map((key) => ({
      key,
      color: INVESTOR_FLOW_SUBJECTS.find((s) => s.key === key)?.color.dark ?? BOARD_INK,
      points: rows.map(({ t, row }): [number, number] => [(t - t0) / (t1 - t0), y(row[`${key}_net`])]),
    })),
  };
}

export interface NoticeNumber {
  key: SubjectKey;
  label: string;
  text: string;
  sign: Sign;
}

/** 큰 숫자 셋: 외국인·개인·기관 순서 (마지막 수집 값) */
export function noticeNumbers(market: NoticeMarket): NoticeNumber[] {
  const nums = flowNumbers(market.items);
  return ORDER.flatMap((key) => nums.filter((n) => n.key === key));
}

/** 그림 대신 쓸 글 (그릴 게 있으면 null) */
export function noticeMessage(data: NoticeBoardData | null): string | null {
  if (!data || data.status === 'loading') return '불러오는 중…';
  if (data.status === 'error') return '수급을 불러오지 못했어요';
  return data.market.items.length === 0 ? '데이터가 없습니다.' : null;
}

/** 알림판 그림 (가로 1200, 세로는 판 비율) */
export function noticeBoardTexture(id: NoticeId, data: NoticeBoardData | null, aspect: number, today: string): THREE.CanvasTexture {
  const W = 1200;
  const H = Math.round(W / aspect);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D 캔버스를 만들 수 없습니다.');
  ctx.fillStyle = BOARD_BG;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = BOARD_EDGE;
  ctx.lineWidth = 12;
  ctx.strokeRect(12, 12, W - 24, H - 24);
  ctx.textBaseline = 'middle';
  const PAD = 56;
  const inner = W - PAD * 2;

  ctx.textAlign = 'left';
  fitText(ctx, NOTICE_TITLE[id], PAD, 82, 76, 800, BOARD_INK, inner * 0.76);
  const message = noticeMessage(data);
  if (message !== null || data?.status !== 'ready') {
    ctx.textAlign = 'center';
    fitText(ctx, message ?? '', W / 2, H / 2 + 30, 60, 600, BOARD_MUTED, inner);
  } else {
    const main = data.market;
    ctx.textAlign = 'right';
    fitText(ctx, noticeTime(main, today), W - PAD, 86, 42, 700, BOARD_MUTED, inner * 0.22);
    // 장중 선
    const top = 150;
    const bottom = H * 0.62;
    const plot = noticeLines(main.items);
    if (plot) {
      const px = (u: number) => PAD + u * inner;
      const py = (v: number) => bottom - v * (bottom - top);
      ctx.strokeStyle = BOARD_EDGE;
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.moveTo(PAD, py(plot.zero));
      ctx.lineTo(W - PAD, py(plot.zero));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineWidth = 7;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      for (const line of plot.lines) {
        ctx.strokeStyle = line.color;
        ctx.fillStyle = line.color;
        ctx.beginPath();
        line.points.forEach(([u, v], i) => (i === 0 ? ctx.moveTo(px(u), py(v)) : ctx.lineTo(px(u), py(v))));
        ctx.stroke();
        const [u, v] = line.points[line.points.length - 1];
        ctx.beginPath();
        ctx.arc(px(u), py(v), 11, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // 세 칸: 주체 이름 (앞 점 = 선 색) 위, 순매수 아래 크게
    const colW = inner / ORDER.length;
    noticeNumbers(main).forEach((num, i) => {
      const cx = PAD + colW * (i + 0.5);
      ctx.textAlign = 'center';
      fitText(ctx, num.label, cx + 20, H * 0.73, 52, 700, BOARD_INK, colW * 0.7);
      const half = ctx.measureText(num.label).width / 2;
      ctx.fillStyle = INVESTOR_FLOW_SUBJECTS.find((s) => s.key === num.key)?.color.dark ?? BOARD_INK;
      ctx.beginPath();
      ctx.arc(cx - half - 12, H * 0.73, 14, 0, Math.PI * 2);
      ctx.fill();
      fitText(ctx, num.text, cx, H * 0.87, 88, 800, boardColor(num.sign), colW * 0.88);
    });
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
