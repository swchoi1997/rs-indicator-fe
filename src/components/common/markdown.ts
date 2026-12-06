// 작은 마크다운 해석기 (TODO 056 공지). 순수 함수, tests/markdown.test.ts
// HTML 은 해석하지 않는다: 모든 글자는 React 텍스트로 그려져 그대로 보인다 (스크립트 실행 없음).
// 지원: 제목(#~######), 문단(줄바꿈 유지), 목록(-, *, +, 1.), 인용(>), 구분선(---), 코드 블록(```),
//       굵게(**), 기울임(* 또는 _), 취소선(~~), 인라인 코드(`), 링크([글](주소), http·https·mailto·/ 만)

export type MdInline =
  | { t: 'text'; v: string }
  | { t: 'strong'; c: MdInline[] }
  | { t: 'em'; c: MdInline[] }
  | { t: 'del'; c: MdInline[] }
  | { t: 'code'; v: string }
  | { t: 'link'; href: string; c: MdInline[] }
  | { t: 'br' };

export type MdBlock =
  | { t: 'h'; level: number; c: MdInline[] }
  | { t: 'p'; c: MdInline[] }
  | { t: 'ul'; items: MdInline[][] }
  | { t: 'ol'; start: number; items: MdInline[][] }
  | { t: 'quote'; c: MdBlock[] }
  | { t: 'hr' }
  | { t: 'code'; v: string };

// 링크로 허용하는 주소: 외부 http(s), 메일, 사이트 안 경로. 그 밖(javascript: 등)은 글자로만 보여준다
export function safeHref(raw: string): string | null {
  const href = raw.trim();
  if (/^(https?:\/\/|mailto:)/i.test(href)) return href;
  if (href.startsWith('/') && !href.startsWith('//')) return href;
  return null;
}

const pushText = (out: MdInline[], v: string) => {
  if (!v) return;
  const last = out[out.length - 1];
  if (last && last.t === 'text') last.v += v;
  else out.push({ t: 'text', v });
};

// 짝이 되는 닫는 표시를 찾는다 (여는 표시 바로 뒤가 공백이면 강조로 보지 않음)
const findClose = (s: string, from: number, mark: string): number => {
  if (from >= s.length || s[from] === ' ') return -1;
  const end = s.indexOf(mark, from);
  return end > from ? end : -1;
};

export function parseInline(src: string): MdInline[] {
  const out: MdInline[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    const rest = src.slice(i);

    if (ch === '\\' && i + 1 < src.length && /[\\`*_~[\]()#>+\-.!]/.test(src[i + 1])) {
      pushText(out, src[i + 1]);
      i += 2;
      continue;
    }
    if (ch === '\n') {
      out.push({ t: 'br' });
      i += 1;
      continue;
    }
    if (ch === '`') {
      const end = src.indexOf('`', i + 1);
      if (end > i + 1) {
        out.push({ t: 'code', v: src.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }
    if (rest.startsWith('**') || rest.startsWith('__')) {
      const mark = rest.slice(0, 2);
      const end = findClose(src, i + 2, mark);
      if (end > 0) {
        out.push({ t: 'strong', c: parseInline(src.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
    }
    if (rest.startsWith('~~')) {
      const end = findClose(src, i + 2, '~~');
      if (end > 0) {
        out.push({ t: 'del', c: parseInline(src.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
    }
    if (ch === '*' || ch === '_') {
      // 단어 중간의 _ (snake_case) 는 강조로 보지 않음
      const prev = i > 0 ? src[i - 1] : ' ';
      const wordInside = ch === '_' && /[0-9A-Za-z가-힣]/.test(prev);
      const end = wordInside ? -1 : findClose(src, i + 1, ch);
      if (end > 0) {
        out.push({ t: 'em', c: parseInline(src.slice(i + 1, end)) });
        i = end + 1;
        continue;
      }
    }
    if (ch === '[') {
      const m = /^\[([^\]\n]+)\]\(([^)\s]+)\)/.exec(rest);
      if (m) {
        const href = safeHref(m[2]);
        if (href) out.push({ t: 'link', href, c: parseInline(m[1]) });
        else pushText(out, m[1]);
        i += m[0].length;
        continue;
      }
    }
    pushText(out, ch);
    i += 1;
  }
  return out;
}

const HR = /^ {0,3}([-*_])( *\1){2,} *$/;
const HEADING = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const UL_ITEM = /^ {0,3}[-*+]\s+(.*)$/;
const OL_ITEM = /^ {0,3}(\d{1,9})[.)]\s+(.*)$/;
const QUOTE = /^ {0,3}>\s?(.*)$/;
const FENCE = /^ {0,3}```/;

const isBlockStart = (line: string) =>
  HR.test(line) || HEADING.test(line) || UL_ITEM.test(line) || OL_ITEM.test(line) || QUOTE.test(line) || FENCE.test(line);

export function parseMarkdown(src: string): MdBlock[] {
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  const blocks: MdBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
      continue;
    }

    if (FENCE.test(line)) {
      const body: string[] = [];
      i += 1;
      while (i < lines.length && !FENCE.test(lines[i])) {
        body.push(lines[i]);
        i += 1;
      }
      i += 1; // 닫는 ``` (없으면 끝까지)
      blocks.push({ t: 'code', v: body.join('\n') });
      continue;
    }

    if (HR.test(line)) {
      blocks.push({ t: 'hr' });
      i += 1;
      continue;
    }

    const h = HEADING.exec(line);
    if (h) {
      blocks.push({ t: 'h', level: h[1].length, c: parseInline(h[2]) });
      i += 1;
      continue;
    }

    if (QUOTE.test(line)) {
      const body: string[] = [];
      while (i < lines.length && QUOTE.test(lines[i])) {
        body.push(QUOTE.exec(lines[i])![1]);
        i += 1;
      }
      blocks.push({ t: 'quote', c: parseMarkdown(body.join('\n')) });
      continue;
    }

    if (UL_ITEM.test(line) || OL_ITEM.test(line)) {
      const ordered = !UL_ITEM.test(line);
      const pattern = ordered ? OL_ITEM : UL_ITEM;
      const start = ordered ? Number(OL_ITEM.exec(line)![1]) : 1;
      const items: string[] = [];
      while (i < lines.length && lines[i].trim()) {
        const m = pattern.exec(lines[i]);
        if (m) {
          items.push(ordered ? m[2] : m[1]);
        } else if (isBlockStart(lines[i])) {
          break;
        } else {
          // 들여쓴 이어지는 줄은 앞 항목에 붙임
          items[items.length - 1] += `\n${lines[i].trim()}`;
        }
        i += 1;
      }
      const parsed = items.map(parseInline);
      blocks.push(ordered ? { t: 'ol', start, items: parsed } : { t: 'ul', items: parsed });
      continue;
    }

    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) {
      para.push(lines[i].trim());
      i += 1;
    }
    blocks.push({ t: 'p', c: parseInline(para.join('\n')) });
  }
  return blocks;
}
