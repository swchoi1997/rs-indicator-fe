// 설명 글 → 정적 HTML (TODO 061, 순수 함수)
// 빌드 때 경로별 HTML 의 <div id="root"> 안에 넣는다. React 가 뜨면 createRoot 가 이 내용을 지우고 화면을 그린다
// JavaScript 를 실행하지 않는 크롤러·검토 로봇도 본문 글을 읽을 수 있게 하려는 것
import type { ContentDoc } from './indicatorDocs.ts';

const escapeHtml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export interface StaticLink {
  href: string;
  label: string;
}

/** 글 하나를 <article> 로 (제목 h1, 요약, 섹션별 h2·문단·용어 목록) */
export function docToHtml(doc: ContentDoc): string {
  const parts: string[] = [`<h1>${escapeHtml(doc.title)}</h1>`, `<p>${escapeHtml(doc.summary)}</p>`];
  for (const section of doc.sections) {
    parts.push(`<section><h2>${escapeHtml(section.heading)}</h2>`);
    for (const p of section.paragraphs ?? []) parts.push(`<p>${escapeHtml(p)}</p>`);
    if (section.terms?.length) {
      parts.push('<dl>');
      for (const t of section.terms) parts.push(`<dt>${escapeHtml(t.term)}</dt><dd>${escapeHtml(t.desc)}</dd>`);
      parts.push('</dl>');
    }
    parts.push('</section>');
  }
  return `<article>${parts.join('')}</article>`;
}

/** 본문 + 사이트 공통 링크(소개·가이드·개인정보 처리방침 등) */
export function staticBodyHtml(doc: ContentDoc, links: StaticLink[]): string {
  const nav = links.map((l) => `<a href="${escapeHtml(l.href)}">${escapeHtml(l.label)}</a>`).join(' · ');
  return `<main>${docToHtml(doc)}${nav ? `<nav>${nav}</nav>` : ''}</main>`;
}

/** index.html 의 빈 root 에 본문을 넣음 (root 가 비어 있지 않거나 없으면 그대로) */
export function injectRootContent(html: string, body: string): string {
  return html.replace('<div id="root"></div>', () => `<div id="root">${body}</div>`);
}
