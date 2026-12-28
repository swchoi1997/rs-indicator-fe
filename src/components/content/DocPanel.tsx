// 화면 아래 접히는 설명 상자 (TODO 061). 기본은 접힘, 머리글을 눌러 펼칠 수 있음
import React, { useState } from 'react';
import { BookOpen, ChevronDown } from 'lucide-react';
import type { ContentDoc } from '../../content/indicatorDocs';
import { DocSections } from './DocBody';

export const DocPanel: React.FC<{ doc: ContentDoc }> = ({ doc }) => {
  const [open, setOpen] = useState(false);

  return (
    <section aria-label={doc.title} className="bg-surface rounded-panel border border-hairline">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="w-full flex items-center gap-2 min-h-11 px-3 sm:px-5 py-2.5 text-left cursor-pointer"
      >
        <BookOpen className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
        <h2 className="flex-1 min-w-0 text-sm sm:text-base font-semibold text-ink">{doc.title}</h2>
        <ChevronDown className={`w-4 h-4 text-muted shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div className="px-3 sm:px-5 pb-4 sm:pb-5 space-y-3 sm:space-y-4 max-w-3xl">
          <p className="text-sm leading-relaxed text-muted">{doc.summary}</p>
          <DocSections sections={doc.sections} />
        </div>
      )}
    </section>
  );
};
