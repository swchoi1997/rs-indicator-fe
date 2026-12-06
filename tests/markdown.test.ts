/**
 * 공지 마크다운 해석 (TODO 056): 지원 문법, 안전한 링크, HTML 은 글자로
 */

import { describe, it, expect } from './harness.ts';
import { parseInline, parseMarkdown, safeHref } from '../src/components/common/markdown.ts';

describe('markdown: 블록', () => {
  it('제목·문단·목록·구분선·인용·코드', () => {
    const md = '# 안내\n첫 줄\n둘째 줄\n\n- 가\n- 나\n\n1. 하나\n2. 둘\n\n---\n> 인용\n\n```\n<b>코드</b>\n```';
    const b = parseMarkdown(md);
    expect(b.map((x) => x.t)).toEqual(['h', 'p', 'ul', 'ol', 'hr', 'quote', 'code']);
    expect(b[0]).toEqual({ t: 'h', level: 1, c: [{ t: 'text', v: '안내' }] });
    // 문단 안 줄바꿈은 유지
    expect(b[1]).toEqual({ t: 'p', c: [{ t: 'text', v: '첫 줄' }, { t: 'br' }, { t: 'text', v: '둘째 줄' }] });
    expect(b[2]).toEqual({ t: 'ul', items: [[{ t: 'text', v: '가' }], [{ t: 'text', v: '나' }]] });
    expect(b[3]).toEqual({ t: 'ol', start: 1, items: [[{ t: 'text', v: '하나' }], [{ t: 'text', v: '둘' }]] });
    expect(b[6]).toEqual({ t: 'code', v: '<b>코드</b>' });
  });

  it('빈 문자열이면 블록 없음, 윈도 줄바꿈도 처리', () => {
    expect(parseMarkdown('')).toEqual([]);
    expect(parseMarkdown('가\r\n\r\n나').length).toBe(2);
  });
});

describe('markdown: 인라인', () => {
  it('굵게·기울임·취소선·코드', () => {
    expect(parseInline('**굵게** *기울임* ~~취소~~ `x`')).toEqual([
      { t: 'strong', c: [{ t: 'text', v: '굵게' }] },
      { t: 'text', v: ' ' },
      { t: 'em', c: [{ t: 'text', v: '기울임' }] },
      { t: 'text', v: ' ' },
      { t: 'del', c: [{ t: 'text', v: '취소' }] },
      { t: 'text', v: ' ' },
      { t: 'code', v: 'x' },
    ]);
  });

  it('snake_case 의 _ 와 짝 없는 * 는 글자 그대로', () => {
    expect(parseInline('a_b_c 2 * 3')).toEqual([{ t: 'text', v: 'a_b_c 2 * 3' }]);
  });

  it('HTML 태그는 해석하지 않고 글자로 남김', () => {
    expect(parseInline('<script>alert(1)</script>')).toEqual([{ t: 'text', v: '<script>alert(1)</script>' }]);
  });

  it('링크: http(s)·mailto·사이트 안 경로만, 나머지는 글자만', () => {
    expect(parseInline('[홈](/market/kospi)')).toEqual([{ t: 'link', href: '/market/kospi', c: [{ t: 'text', v: '홈' }] }]);
    expect(parseInline('[외부](https://a.com/x)')[0]).toEqual({ t: 'link', href: 'https://a.com/x', c: [{ t: 'text', v: '외부' }] });
    expect(parseInline('[나쁨](javascript:alert)')).toEqual([{ t: 'text', v: '나쁨' }]);
    expect(parseInline('[나쁨](javascript:alert(1))').some((n) => n.t === 'link')).toBe(false);
    expect(safeHref('//evil.com')).toBeNull();
    expect(safeHref('mailto:a@b.c')).toBe('mailto:a@b.c');
  });
});
