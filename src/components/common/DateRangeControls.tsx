import React, { useState } from 'react';
import dayjs from 'dayjs';
import { Calendar, RefreshCw, X } from 'lucide-react';
import type { PeriodType } from '../../types';
import { toApiDate, toInputDate } from '../../utils/formatters';
import { INVESTOR_CUM_ITEM_CODE, isCustomMenuItem } from '../../constants/menu';
import { PageBreadcrumb } from './PageBreadcrumb';
import { PresetDropdown } from './PresetDropdown';

interface DateRangeControlsProps {
  activeCategory: string;
  activeItemCode: string;
  startDate: string;
  endDate: string;
  onStartDateChange: (val: string) => void;
  onEndDateChange: (val: string) => void;
  onQuickPeriodSelect: (amount: number, unit: 'month' | 'year' | 'day') => void;
  periodType: PeriodType;
  onPeriodTypeChange: (val: PeriodType) => void;
  // 주체별 순매수 (1일) 단일 날짜 (YYYY-MM-DD)
  intradayDate: string;
  onIntradayDateChange: (val: string) => void;
  onRefresh: () => void;
  loading?: boolean;
}

type Preset = { label: string; amount: number; unit: 'month' | 'year' | 'day' };

export const DateRangeControls: React.FC<DateRangeControlsProps> = ({
  activeCategory,
  activeItemCode,
  startDate,
  endDate,
  onStartDateChange,
  onEndDateChange,
  onQuickPeriodSelect,
  periodType,
  onPeriodTypeChange,
  intradayDate,
  onIntradayDateChange,
  onRefresh,
  loading = false,
}) => {
  const [isMobileDateModalOpen, setIsMobileDateModalOpen] = useState(false);

  // 날짜 선택: 수급 누적·이력과 기준금리는 기간, 순매수(1일)는 단일 날짜. 그 외(봉차트) 화면은 새로고침만
  const isFixedWeekly = activeItemCode === INVESTOR_CUM_ITEM_CODE;
  const isIntradayDaily = activeItemCode === 'INVESTOR_DAILY_NET';
  const isPolicyRates = activeCategory === 'MACRO' && activeItemCode === 'POLICY_RATES';
  // 수급 카테고리 안에 넣은 사용자 지표는 봉차트라 새로고침만
  const isInvestorView = activeCategory === 'INVESTOR' && !isCustomMenuItem(activeItemCode);
  const isRangeMode = (isInvestorView && !isIntradayDaily) || isPolicyRates;
  const isSingleDateMode = isInvestorView && isIntradayDaily;

  const presets: Preset[] = isPolicyRates
    ? [
        { label: '1년', amount: 1, unit: 'year' },
        { label: '3년', amount: 3, unit: 'year' },
        { label: '5년', amount: 5, unit: 'year' },
        { label: '10년', amount: 10, unit: 'year' },
      ]
    : activeItemCode === 'INVESTOR_NET'
      ? [
          { label: '1주', amount: 7, unit: 'day' },
          { label: '1달', amount: 1, unit: 'month' },
          { label: '3달', amount: 3, unit: 'month' },
          { label: '6달', amount: 6, unit: 'month' },
        ]
      : [
          { label: '1달', amount: 1, unit: 'month' },
          { label: '3달', amount: 3, unit: 'month' },
          { label: '6달', amount: 6, unit: 'month' },
          { label: '1년', amount: 1, unit: 'year' },
          { label: '2년', amount: 2, unit: 'year' },
        ];

  // 현재 기간이 오늘 기준 프리셋과 같으면 그 프리셋, 아니면 null (직접 설정)
  const today = dayjs().format('YYYYMMDD');
  const activePreset =
    presets.find(
      (p) => endDate === today && startDate === dayjs().subtract(p.amount, p.unit).format('YYYYMMDD')
    )?.label ?? null;
  const presetOptions = presets.map((p) => ({ key: p.label, label: p.label }));
  const handlePresetSelect = (key: string) => {
    const preset = presets.find((p) => p.label === key);
    if (preset) onQuickPeriodSelect(preset.amount, preset.unit);
  };

  const dateInputClass =
    'h-7 px-2 rounded-input border border-hairline bg-surface text-ink text-xs font-mono focus:outline-none focus:border-ink cursor-pointer';

  const periodSwitch = isFixedWeekly ? (
    <div className="h-7 px-2.5 flex items-center rounded-pill block-lime border border-hairline text-black text-xs font-mono font-medium shrink-0">
      주봉 고정
    </div>
  ) : (
    <div className="h-7 flex items-center bg-surface p-0.5 rounded-pill border border-hairline shrink-0">
      {(['D', 'W'] as const).map((p) => (
        <button
          key={p}
          type="button"
          onClick={() => onPeriodTypeChange(p)}
          className={`h-6 px-2.5 rounded-pill text-xs font-medium transition-colors cursor-pointer ${
            periodType === p ? 'bg-primary text-on-primary' : 'text-muted hover:text-ink'
          }`}
        >
          {p === 'D' ? '일봉' : '주봉'}
        </button>
      ))}
    </div>
  );

  const refreshButton = (
    <button
      type="button"
      onClick={onRefresh}
      className="w-7 h-7 rounded-full bg-surface hover:bg-surface-soft text-ink transition border border-hairline flex items-center justify-center cursor-pointer shrink-0"
      title="새로고침"
      aria-label="새로고침"
    >
      <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
    </button>
  );

  return (
    <div className="bg-surface-soft border border-hairline rounded-panel p-2.5 sm:py-2 sm:px-4 transition-colors flex items-center justify-between gap-2 sm:gap-3">
      {/* 페이지 제목: 대주제 > 소주제 */}
      <PageBreadcrumb categoryCode={activeCategory} itemCode={activeItemCode} />

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* 순매수(1일): 단일 날짜 */}
        {isSingleDateMode && (
          <div className="flex items-center gap-1.5">
            <Calendar className="hidden sm:block w-3.5 h-3.5 text-muted shrink-0" />
            <input
              type="date"
              value={intradayDate}
              onChange={(e) => onIntradayDateChange(e.target.value)}
              className={dateInputClass}
              aria-label="조회 날짜"
            />
          </div>
        )}

        {/* 누적·이력: 기간 + 빠른 선택 드롭다운 (PC) */}
        {isRangeMode && (
          <div className="hidden xl:flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-muted shrink-0" />
            <input
              type="date"
              value={toInputDate(startDate)}
              onChange={(e) => onStartDateChange(toApiDate(e.target.value))}
              className={dateInputClass}
              aria-label="시작일"
            />
            <span className="text-muted font-mono text-xs">~</span>
            <input
              type="date"
              value={toInputDate(endDate)}
              onChange={(e) => onEndDateChange(toApiDate(e.target.value))}
              className={dateInputClass}
              aria-label="종료일"
            />
            <PresetDropdown options={presetOptions} value={activePreset} onSelect={handlePresetSelect} align="right" />
          </div>
        )}

        {/* 누적·이력: 모바일은 날짜 변경 모달 */}
        {isRangeMode && (
          <button
            type="button"
            onClick={() => setIsMobileDateModalOpen(true)}
            className="xl:hidden h-7 flex items-center gap-1.5 px-2.5 rounded-pill bg-surface hover:bg-surface-soft text-ink border border-hairline text-xs font-medium transition cursor-pointer"
            title="조회 날짜 변경"
          >
            <Calendar className="w-3.5 h-3.5 text-muted shrink-0" />
            <span>{activePreset ?? '날짜 변경'}</span>
          </button>
        )}

        {/* 기준금리는 일/주봉 구분 없음 */}
        {isRangeMode && !isPolicyRates && periodSwitch}
        {refreshButton}
      </div>

      {/* 모바일 전용 날짜 변경 팝업 모달 (누적·이력) */}
      {isRangeMode && isMobileDateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay-scrim/60 p-4 animate-fadeIn">
          <div className="bg-surface border border-hairline rounded-panel p-5 max-w-sm w-full space-y-4 relative text-ink shadow-flat">
            <div className="flex items-center justify-between border-b border-hairline pb-3">
              <div className="flex items-center space-x-2 text-sm font-medium font-display text-ink">
                <Calendar className="w-4 h-4 text-muted shrink-0" />
                <span>조회 날짜 변경</span>
              </div>
              <button
                type="button"
                onClick={() => setIsMobileDateModalOpen(false)}
                className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-surface-soft text-muted hover:text-ink transition cursor-pointer"
                aria-label="닫기"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted">빠른 기간 선택</label>
              <PresetDropdown options={presetOptions} value={activePreset} onSelect={handlePresetSelect} />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted">직접 날짜 지정</label>
              <div className="flex items-center space-x-1.5 bg-surface-soft p-2 rounded-input border border-hairline">
                <input
                  type="date"
                  value={toInputDate(startDate)}
                  onChange={(e) => onStartDateChange(toApiDate(e.target.value))}
                  className="bg-surface text-ink text-xs px-2 py-1.5 rounded-input border border-hairline font-mono focus:outline-none focus:border-ink flex-1 min-w-0 w-full text-center cursor-pointer"
                />
                <span className="text-muted font-mono">~</span>
                <input
                  type="date"
                  value={toInputDate(endDate)}
                  onChange={(e) => onEndDateChange(toApiDate(e.target.value))}
                  className="bg-surface text-ink text-xs px-2 py-1.5 rounded-input border border-hairline font-mono focus:outline-none focus:border-ink flex-1 min-w-0 w-full text-center cursor-pointer"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsMobileDateModalOpen(false)}
              className="w-full h-9 rounded-pill bg-primary text-on-primary hover:opacity-90 font-medium text-xs transition cursor-pointer"
            >
              닫기
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
