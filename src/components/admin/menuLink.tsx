import React from 'react';
import type { CustomIndicatorMenuLink } from '../../types';

export type MenuLinkState = 'visible' | 'hidden' | 'none';

// 대시보드 노출은 메뉴 항목과 그 카테고리가 둘 다 보이기 상태일 때만
export const menuLinkState = (link: CustomIndicatorMenuLink | null): MenuLinkState => {
  if (!link) return 'none';
  return link.item_is_active && link.category_is_active ? 'visible' : 'hidden';
};

const LABELS: Record<MenuLinkState, string> = {
  visible: '메뉴 보임',
  hidden: '메뉴 숨김',
  none: '메뉴 없음',
};

export const MenuLinkBadge: React.FC<{ link: CustomIndicatorMenuLink | null }> = ({ link }) => {
  const state = menuLinkState(link);
  return (
    <span
      className={`shrink-0 h-5 px-2 inline-flex items-center rounded-pill text-[11px] ${
        state === 'visible'
          ? 'bg-primary text-on-primary dark:bg-ink dark:text-canvas'
          : 'border border-hairline text-muted'
      }`}
    >
      {LABELS[state]}
    </span>
  );
};
