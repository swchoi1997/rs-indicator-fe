// 지표 화면 아래 "이 지표는?" 설명 (TODO 061)
// 차트를 가리지 않도록 화면 내용(차트·표) 다음에 일반 흐름으로 둔다. 글은 content/indicatorDocs.ts
import React from 'react';
import { getIndicatorDoc } from '../../content/indicatorDocs';
import { isCustomMenuItem } from '../../constants/menu';
import { menuItemName } from '../../seo/routeMeta';
import { DocPanel } from './DocPanel';

interface IndicatorDocProps {
  category: string;
  itemCode: string;
  /** 메뉴에 보이는 이름 ('카테고리 > 이름' 이면 이름만 씀) */
  menuTitle?: string | null;
}

export const IndicatorDoc: React.FC<IndicatorDocProps> = ({ category, itemCode, menuTitle }) => {
  // 사용자 지표는 MACRO 등 다른 카테고리 메뉴에도 붙을 수 있어 항목 코드로 구분
  const doc = getIndicatorDoc(isCustomMenuItem(itemCode) ? 'CUSTOM' : category, itemCode, menuItemName(menuTitle));
  return doc ? <DocPanel doc={doc} /> : null;
};
