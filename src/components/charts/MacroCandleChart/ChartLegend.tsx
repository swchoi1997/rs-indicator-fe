import React from 'react';
import type { MacroCandleItem } from '../../../types';
import { formatDateShort } from '../../../utils/formatters';

export interface LegendItem {
  key: string;
  label: string;
  /** 화면 읽기 프로그램용 이름 */
  name: string;
  /** 색 견본 (CSS background 값) */
  swatch: string;
  value: string;
  visible: boolean;
  onToggle: () => void;
}

interface ChartLegendProps {
  items: LegendItem[];
  /** 봉을 가리키는 동안 지표 값도 보임 */
  showValues: boolean;
  /** 가리킨 봉 (없으면 보이는 마지막 봉) */
  candle: MacroCandleItem | undefined;
  formatValue: (v: number | null | undefined) => string;
  /** 상태 표시 (예: 가격축 뒤집힘) */
  note?: string;
}

// 차트 바로 위 두 줄: 봉의 시가·고가·저가·종가 / 지표 켜고 끄기 (좁으면 옆으로 밀어서 봄)
export const ChartLegend: React.FC<ChartLegendProps> = ({ items, showValues, candle, formatValue, note }) => (
  <div>
    {candle && (
      <div className="flex items-center gap-x-1.5 sm:gap-x-3.5 min-h-5 text-[11px] sm:text-[13px] tracking-tighter min-[380px]:tracking-normal text-muted num whitespace-nowrap overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <span>{formatDateShort(candle.date)}</span>
        {([
          ['시', candle.open],
          ['고', candle.high],
          ['저', candle.low],
          ['종', candle.close],
        ] as const).map(([label, v]) => (
          <span key={label}>
            {label}
            <span className="hidden sm:inline">가</span> <span className="font-semibold text-ink">{formatValue(v)}</span>
          </span>
        ))}
        {note && <span className="px-2 rounded-pill bg-primary text-on-primary text-[11px] leading-5">{note}</span>}
      </div>
    )}
    {items.length > 0 && (
      <div role="group" aria-label="차트에 그릴 지표" className="flex items-center -mx-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {items.map((item) => (
          <button
            key={item.key}
            type="button"
            aria-pressed={item.visible}
            aria-label={item.name}
            title={`${item.name} ${item.visible ? '숨기기' : '보이기'}`}
            onClick={item.onToggle}
            className={`h-11 sm:h-8 min-w-11 sm:min-w-0 px-2 sm:px-2.5 shrink-0 inline-flex items-center justify-center gap-1.5 rounded-pill text-xs whitespace-nowrap cursor-pointer transition-colors hover:bg-surface-soft ${
              item.visible ? 'text-ink' : 'text-muted line-through opacity-60'
            }`}
          >
            <span aria-hidden="true" className="w-3 h-1 rounded-full shrink-0" style={{ background: item.swatch }} />
            {item.label}
            {showValues && item.visible && <span className="num text-muted">{item.value}</span>}
          </button>
        ))}
      </div>
    )}
  </div>
);
