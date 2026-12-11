/**
 * 주식 기도원 제단 화면: 서비스 차트 SVG → 캔버스 그림 도우미 (TODO 069)
 */

import { describe, it, expect } from './harness.ts';
import {
  CAPTION_H,
  CHART_VIEW_H,
  CHART_VIEW_W,
  SCREEN_ASPECT,
  SCREEN_H,
  SCREEN_W,
  SVG_STYLE_PROPS,
  flowNumbers,
  flowTitle,
  formatNetEok,
  indexChangeText,
  shortDate,
  styleText,
  svgDataUrl,
} from '../src/components/fun/temple/templeChartTexture.ts';

describe('제단 화면 크기', () => {
  it('차트 칸이 차트 좌표(1000×560)와 같은 비율이라 글자가 찌그러지지 않는다', () => {
    expect(SCREEN_W / (SCREEN_H - CAPTION_H)).toBe(CHART_VIEW_W / CHART_VIEW_H);
  });
  it('화면 판 비율 = 캔버스 비율', () => {
    expect(SCREEN_ASPECT).toBe(SCREEN_W / SCREEN_H);
    expect(SCREEN_W).toBe(1600);
    expect(SCREEN_H).toBe(984);
  });
});

describe('styleText (계산된 스타일 붙이기)', () => {
  it('값이 있는 속성만 순서대로 붙인다', () => {
    const vals: Record<string, string> = { fill: 'rgb(1, 2, 3)', stroke: ' none ', 'font-size': '', opacity: '1' };
    expect(styleText((p) => vals[p] ?? '', ['fill', 'stroke', 'font-size', 'opacity'])).toBe('fill:rgb(1, 2, 3);stroke:none;opacity:1');
  });
  it('기본 목록에 색·선·글꼴 속성이 들어 있다', () => {
    for (const p of ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'font-family', 'font-size', 'text-anchor', 'opacity']) {
      expect(SVG_STYLE_PROPS.includes(p as (typeof SVG_STYLE_PROPS)[number])).toBe(true);
    }
  });
});

describe('svgDataUrl', () => {
  it('# · < · 한글이 깨지지 않게 인코딩', () => {
    const url = svgDataUrl('<svg><text fill="#fff">코스피</text></svg>');
    expect(url.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
    expect(url.includes('#')).toBe(false);
    expect(url.includes('<')).toBe(false);
    expect(decodeURIComponent(url.split(',')[1])).toBe('<svg><text fill="#fff">코스피</text></svg>');
  });
});

describe('제목 줄 글', () => {
  it('수급: 오늘이면 (오늘), 아니면 그 거래일', () => {
    expect(flowTitle('코스피', '20261209', '20261209')).toBe('코스피 주체별 순매수 (오늘)');
    expect(flowTitle('코스닥', '20261208', '20261209')).toBe('코스닥 주체별 순매수 (12.08)');
    expect(flowTitle('코스피', undefined, '20261209')).toBe('코스피 주체별 순매수 (오늘)');
  });
  it('shortDate', () => {
    expect(shortDate('20260826')).toBe('08.26');
    expect(shortDate('2026-08')).toBe('2026-08');
  });
  it('지수 등락: 오르면 ▲, 내리면 ▼, 전일 없으면 값만', () => {
    expect(indexChangeText(6808.21, 6742.74)).toEqual({ value: '6,808.21', change: '▲ 65.47 (+0.97%)', up: true });
    expect(indexChangeText(826.87, 827.1)).toEqual({ value: '826.87', change: '▼ 0.23 (-0.03%)', up: false });
    expect(indexChangeText(1000, 1000)).toEqual({ value: '1,000.00', change: '▲ 0.00 (+0.00%)', up: true });
    expect(indexChangeText(1000, null)).toEqual({ value: '1,000.00', up: true });
  });
});

describe('수급 큰 숫자 (TODO 090)', () => {
  it('억 단위로 반올림하고 부호·천 단위 쉼표를 붙인다', () => {
    expect(formatNetEok(123_400_000_000).text).toBe('+1,234억');
    expect(formatNetEok(-123_400_000_000).text).toBe('-1,234억');
    expect(formatNetEok(149_999_999).text).toBe('+1억');
    expect(formatNetEok(-250_000_000).text).toBe('-3억');
    expect(formatNetEok(1_234_500_000_000).text).toBe('+12,345억');
  });
  it('부호 구분: 양수 up, 음수 down, 0 이나 반올림 0 이면 zero', () => {
    expect(formatNetEok(5e9).sign).toBe('up');
    expect(formatNetEok(-5e9).sign).toBe('down');
    expect(formatNetEok(0)).toEqual({ text: '0억', sign: 'zero' });
    expect(formatNetEok(-40_000_000)).toEqual({ text: '0억', sign: 'zero' });
    expect(formatNetEok(Number.NaN).text).toBe('-');
  });
  it('빈 목록이면 빈 배열', () => {
    expect(flowNumbers([]).length).toBe(0);
  });
  it('마지막 항목의 개인·외국인·기관 순서로, 차트 마지막 점과 같은 값', () => {
    const items = [
      { individual_net: 1e9, foreigner_net: 2e9, institution_net: 3e9 },
      { individual_net: 52_300_000_000, foreigner_net: -123_400_000_000, institution_net: 0 },
    ];
    const n = flowNumbers(items);
    expect(n.map((x) => x.label).join(',')).toBe('개인,외국인,기관');
    expect(n.map((x) => x.text).join(',')).toBe('+523억,-1,234억,0억');
    expect(n.map((x) => x.sign).join(',')).toBe('up,down,zero');
  });
});
