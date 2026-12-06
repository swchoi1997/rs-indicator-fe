// 글 위주 단독 페이지 (TODO 061): /about, /guide. main.tsx 가 주소를 보고 그림 (개인정보 처리방침과 같은 틀)
import React from 'react';
import { ChevronLeft } from 'lucide-react';
import type { ContentDoc } from '../../content/indicatorDocs';
import { ABOUT_PATH, GUIDE_PATH } from '../../content/sitePages';
import { DocSections } from './DocBody';

const FOOTER_LINKS = [
  { href: ABOUT_PATH, label: '사이트 소개' },
  { href: GUIDE_PATH, label: '이용 가이드' },
  { href: '/privacy', label: '개인정보 처리방침' },
];

export const InfoPage: React.FC<{ doc: ContentDoc; path: string }> = ({ doc, path }) => (
  <div className="min-h-screen bg-canvas text-ink font-sans">
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6 sm:space-y-8">
      <a href="/" className="inline-flex items-center gap-1 min-h-11 text-sm text-muted hover:text-ink transition-colors">
        <ChevronLeft className="w-4 h-4" aria-hidden="true" />
        대시보드로 돌아가기
      </a>

      <header className="space-y-2">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{doc.title}</h1>
        <p className="text-sm leading-relaxed text-muted">{doc.summary}</p>
      </header>

      <DocSections sections={doc.sections} level="h2" />

      <nav className="pt-4 border-t border-hairline flex flex-wrap gap-x-4">
        {FOOTER_LINKS.filter((l) => l.href !== path).map((l) => (
          <a key={l.href} href={l.href} className="inline-flex items-center min-h-11 text-sm text-notion-blue underline underline-offset-2">
            {l.label}
          </a>
        ))}
      </nav>
    </div>
  </div>
);
