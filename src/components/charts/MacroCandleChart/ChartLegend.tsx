import React, { type ReactNode } from 'react';
import { ChevronDown, ChevronUp, Eye, EyeOff, X } from 'lucide-react';
import { formatVal } from '../../../utils/formatters';

export interface LegendIndicator {
  key: string;
  name: string;
  visible: boolean;
  // 평소엔 label(기간·구성), 차트에 포인터가 있으면 value를 표시. 글씨 색 = 선 색
  items: { label: string; value: number | null | undefined; color: string }[];
  onToggleVisible: () => void;
  onRemove: () => void;
}

interface ChartLegendProps {
  symbol: string;
  // 값 표시 형식 (없으면 심볼별 기본 규칙)
  formatValue?: (v: number | null | undefined) => string;
  isMobile: boolean;
  isHovering: boolean;
  indicators: LegendIndicator[];
  // 접힘 상태는 차트가 위쪽 여백 계산에 쓰므로 부모가 관리
  collapsed: boolean;
  onToggleCollapsed: () => void;
  // 범례 맨 아래에 붙일 상태 표시 (예: 가격축 뒤집힘) — 범례와 겹치지 않게 같은 세로 흐름에 배치
  footer?: ReactNode;
}

// TradingView식 차트 범례: 왼쪽 위 오버레이 (지표 줄 + 접기)
// 빈 공간은 pointer-events-none 이라 차트 드래그·십자선을 막지 않음
export const ChartLegend: React.FC<ChartLegendProps> = ({
  symbol,
  formatValue,
  isMobile,
  isHovering,
  indicators,
  collapsed,
  onToggleCollapsed,
  footer,
}) => {
  if (indicators.length === 0 && !footer) return null;

  const rowBase =
    'inline-flex items-center gap-2 h-5 px-1.5 rounded bg-surface/90 whitespace-nowrap leading-none';

  return (
    <div className="absolute top-1 left-1 z-10 flex flex-col items-start gap-0.5 text-[11px] font-mono num pointer-events-none max-w-[calc(100%-5rem)]">
      {/* 지표 줄: 줄에 마우스를 올리면(모바일은 항상) 값 뒤에 눈·X 버튼 노출 (TradingView와 같은 위치) */}
      {!collapsed &&
        indicators.map((ind) => (
          <div key={ind.key} className={`${rowBase} group pointer-events-auto max-w-full overflow-hidden`}>
            <span className={`inline-flex items-center gap-2 ${ind.visible ? '' : 'opacity-40'}`}>
              <span className="font-sans text-ink">{ind.name}</span>
              {ind.items.map((item) => (
                <span key={item.label} style={{ color: item.color }}>
                  {isHovering ? (formatValue ? formatValue(item.value) : formatVal(item.value, symbol)) : item.label}
                </span>
              ))}
            </span>
            <span
              className={`${isMobile ? 'inline-flex' : 'hidden group-hover:inline-flex'} items-center gap-0.5`}
            >
              <button
                type="button"
                onClick={ind.onToggleVisible}
                title={ind.visible ? `${ind.name} 숨기기` : `${ind.name} 보이기`}
                aria-label={ind.visible ? `${ind.name} 숨기기` : `${ind.name} 보이기`}
                className="w-4 h-4 flex items-center justify-center rounded text-muted hover:text-ink hover:bg-surface-soft cursor-pointer"
              >
                {ind.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              </button>
              <button
                type="button"
                onClick={ind.onRemove}
                title={`${ind.name} 제거`}
                aria-label={`${ind.name} 제거`}
                className="w-4 h-4 flex items-center justify-center rounded text-muted hover:text-ink hover:bg-surface-soft cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          </div>
        ))}

      {/* 지표 줄 접기·펼치기 */}
      {indicators.length > 0 && (
      <button
        type="button"
        onClick={onToggleCollapsed}
        title={collapsed ? '보조지표 펼치기' : '보조지표 접기'}
        aria-label={collapsed ? '보조지표 펼치기' : '보조지표 접기'}
        className="pointer-events-auto w-5 h-5 flex items-center justify-center rounded bg-surface/90 border border-hairline text-muted hover:text-ink cursor-pointer"
      >
        {collapsed ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
      </button>
      )}
      {footer}
    </div>
  );
};
