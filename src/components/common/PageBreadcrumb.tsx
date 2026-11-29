import React from 'react';
import { ChevronRight } from 'lucide-react';
import { getPageBreadcrumb } from '../../constants/menu';
import { useMenuItemName } from '../../hooks/useMenuItemName';

interface PageBreadcrumbProps {
  categoryCode: string;
  itemCode: string;
}

// 페이지 제목 한 줄: "대주제 > 소주제" (소주제가 페이지 제목)
export const PageBreadcrumb: React.FC<PageBreadcrumbProps> = ({ categoryCode, itemCode }) => {
  const { category, item: staticItem } = getPageBreadcrumb(categoryCode, itemCode);
  // 고정 메뉴에 없는 항목(예: 관리자가 공개한 사용자 지표)은 DB 메뉴 이름 사용
  const dbItemName = useMenuItemName(staticItem === itemCode ? categoryCode : null, itemCode);
  const item = dbItemName ?? staticItem;

  return (
    <h1 className="flex items-center gap-1 min-w-0 text-xs sm:text-sm">
      <span className="text-muted shrink-0">{category}</span>
      <ChevronRight className="w-3.5 h-3.5 text-subtle shrink-0" aria-hidden />
      <span className="font-display font-semibold text-ink truncate">{item}</span>
    </h1>
  );
};
