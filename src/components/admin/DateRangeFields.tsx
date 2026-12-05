import { twMerge } from 'tailwind-merge';
import React, { useState } from 'react';
import dayjs from 'dayjs';
import { DownloadCloud, X } from 'lucide-react';
import type { InitDateRange } from '../../types';
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, LABEL } from './adminStyles';

// 과거 데이터 초기 수집 구간 입력 (시작일 필수·종료일 선택, 비우면 기본 개수만큼 수집)
export type RangeDraft = { start: string; end: string }; // input[type=date] 값 (YYYY-MM-DD)
export const EMPTY_RANGE: RangeDraft = { start: '', end: '' };

const toYmd = (v: string) => (v ? dayjs(v).format('YYYYMMDD') : '');

// 입력값 → API 구간 (시작일이 없으면 undefined = 기본 동작). 잘못된 구간은 error
export const toInitRange = (draft: RangeDraft): { range?: InitDateRange; error?: string } => {
  if (!draft.start) return draft.end ? { error: '종료일만 지정할 수 없습니다. 시작일을 함께 고르세요.' } : {};
  const today = dayjs().format('YYYYMMDD');
  const start = toYmd(draft.start);
  const end = draft.end ? toYmd(draft.end) : '';
  if (start > (end || today) || (end && end > today)) return { error: '시작일 ≤ 종료일 ≤ 오늘이어야 합니다.' };
  return { range: end ? { start_date: start, end_date: end } : { start_date: start } };
};

export const rangeLabel = (range?: InitDateRange) =>
  range ? `${dayjs(range.start_date).format('YYYY-MM-DD')} ~ ${range.end_date ? dayjs(range.end_date).format('YYYY-MM-DD') : '오늘'}` : '기본 기간';

export const DateRangeFields: React.FC<{
  value: RangeDraft;
  onChange: (next: RangeDraft) => void;
  disabled?: boolean;
  idPrefix: string;
}> = ({ value, onChange, disabled, idPrefix }) => {
  const today = dayjs().format('YYYY-MM-DD');
  return (
    <>
      <label className="block space-y-1" htmlFor={`${idPrefix}-start`}>
        <span className={LABEL}>시작일 (선택)</span>
        <input
          id={`${idPrefix}-start`}
          type="date"
          value={value.start}
          max={value.end || today}
          disabled={disabled}
          onChange={(e) => onChange({ ...value, start: e.target.value })}
          className={twMerge(INPUT, 'num')}
        />
      </label>
      <label className="block space-y-1" htmlFor={`${idPrefix}-end`}>
        <span className={LABEL}>종료일 (비우면 오늘)</span>
        <input
          id={`${idPrefix}-end`}
          type="date"
          value={value.end}
          min={value.start || undefined}
          max={today}
          disabled={disabled || !value.start}
          onChange={(e) => onChange({ ...value, end: e.target.value })}
          className={twMerge(INPUT, 'num')}
        />
      </label>
    </>
  );
};

// 목록 줄의 '과거 데이터' 버튼: 누르면 구간 입력 줄이 펼쳐지고, 비우고 요청하면 기본 기간
export const BackfillButton: React.FC<{
  label: string;
  disabled: boolean;
  title?: string;
  onRequest: (range?: InitDateRange) => void;
}> = ({ label, disabled, title, onRequest }) => {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<RangeDraft>(EMPTY_RANGE);
  const { range, error } = toInitRange(draft);
  if (!open) {
    return (
      <button type="button" disabled={disabled} onClick={() => setOpen(true)} className={BTN_SECONDARY} title={title}>
        <DownloadCloud className="w-4 h-4" />
        과거 데이터
      </button>
    );
  }
  return (
    <div className="basis-full w-full mt-1 p-2 rounded-md border border-hairline grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto] items-end">
      <DateRangeFields value={draft} onChange={setDraft} disabled={disabled} idPrefix={`bf-${label}`} />
      <button
        type="button"
        disabled={disabled || !!error}
        onClick={() => {
          onRequest(range);
          setOpen(false);
          setDraft(EMPTY_RANGE);
        }}
        className={BTN_PRIMARY}
      >
        <DownloadCloud className="w-4 h-4" />
        {range ? '구간 수집' : '기본 기간 수집'}
      </button>
      <button type="button" onClick={() => setOpen(false)} aria-label={`${label} 과거 데이터 닫기`} className={twMerge(BTN_SECONDARY, 'px-3')}>
        <X className="w-4 h-4" />
      </button>
      {error && <p className="sm:col-span-4 text-[11px] text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
};
