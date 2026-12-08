// 지표 화면 아래 "이 지표는?" 설명 (TODO 061)
// 차트를 가리지 않도록 화면 내용(차트·표) 다음, 광고 칸 앞에 일반 흐름으로 둔다. 기본은 접힘, 머리글을 눌러 펼칠 수 있음
// 글은 content/indicatorDocs.ts (빌드 때 경로별 HTML 본문에도 같은 글이 들어감)
import React, { useState } from 'react';
import { BookOpen, ChevronDown } from 'lucide-react';
import { getIndicatorDoc } from '../../content/indicatorDocs';
import { isCustomMenuItem } from '../../constants/menu';
import { menuItemName } from '../../seo/routeMeta';
import { DocSections } from './DocBody';

interface IndicatorDocProps {
  category: string;
  itemCode: string;
  /** 메뉴에 보이는 이름 ('카테고리 > 이름' 이면 이름만 씀) */
  menuTitle?: string | null;
}

export const IndicatorDoc: React.FC<IndicatorDocProps> = ({ category, itemCode, menuTitle }) => {
  const [open, setOpen] = useState(false);
  // 사용자 지표는 MACRO 등 다른 카테고리 메뉴에도 붙을 수 있어 항목 코드로 구분
  const doc = getIndicatorDoc(isCustomMenuItem(itemCode) ? 'CUSTOM' : category, itemCode, menuItemName(menuTitle));
  if (!doc) return null;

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
