import React, { useMemo } from 'react';
import dayjs from 'dayjs';
import type { PolicyRateTimelineItem, ThemeMode } from '../../types';
import { POLICY_RATE_COUNTRIES, type PolicyRateCountry } from '../../constants/policyRates';

type RateCode = 'RATE_US' | 'RATE_KR' | 'RATE_JP' | 'RATE_EU' | 'RATE_GB' | 'RATE_CN';

interface RateChange {
  delta: number;
  date: string;
}

interface PolicyRateBoardProps {
  timeline: PolicyRateTimelineItem[];
  latestRates: Record<string, { value: number }>;
  selectedCountries: string[];
  onToggle: (code: string) => void;
  theme: ThemeMode;
}

export const getLineColor = (c: PolicyRateCountry, theme: ThemeMode) =>
  theme === 'light' ? c.lineLight : c.lineDark;

// 이 일수 이하로 잠깐 다른 값이 끼었다가 원래 값으로 돌아오면 노이즈로 간주 (월초 평균값 혼입 등)
// 장기 조회는 서버가 행을 주 단위로 줄여 보내므로 행 개수가 아닌 실제 날짜 차이로 판정
const MAX_BLIP_DAYS = 7;

const daysBetween = (from: string, to: string) => dayjs(to).diff(dayjs(from), 'day');

// 조회 기간 내 마지막 금리 변경 (튀는 값 구간은 앞뒤 구간에 합쳐서 무시)
const findLastChange = (timeline: PolicyRateTimelineItem[], code: RateCode): RateChange | null => {
  const segments: { value: number; date: string }[] = [];
  for (const item of timeline) {
    const v = item[code];
    if (v == null) continue;
    const last = segments[segments.length - 1];
    if (!last || last.value !== v) segments.push({ value: v, date: item.date });
  }

  // A → X(7일 이내) → A 패턴을 A 하나로 합침
  for (let i = 1; i < segments.length - 1; ) {
    const blipDays = daysBetween(segments[i].date, segments[i + 1].date);
    if (blipDays <= MAX_BLIP_DAYS && segments[i - 1].value === segments[i + 1].value) {
      segments.splice(i, 2);
      i = Math.max(1, i - 1);
    } else {
      i += 1;
    }
  }

  if (segments.length < 2) return null;
  const curr = segments[segments.length - 1];
  const prev = segments[segments.length - 2];
  return { delta: curr.value - prev.value, date: curr.date };
};

// 차트 선 모양을 그대로 보여주는 범례용 선 샘플
export const LineSwatch: React.FC<{ country: PolicyRateCountry; theme: ThemeMode; active?: boolean }> = ({
  country,
  theme,
  active = true,
}) => (
  <svg width="16" height="6" className="shrink-0" aria-hidden="true">
    <line
      x1="0"
      y1="3"
      x2="16"
      y2="3"
      stroke={active ? getLineColor(country, theme) : 'var(--text-subtle)'}
      strokeWidth="2.5"
      strokeDasharray={country.dash}
      strokeLinecap="round"
    />
  </svg>
);

export const PolicyRateBoard: React.FC<PolicyRateBoardProps> = ({
  timeline,
  latestRates,
  selectedCountries,
  onToggle,
  theme,
}) => {
  const lastChanges = useMemo(() => {
    const map: Record<string, RateChange | null> = {};
    for (const c of POLICY_RATE_COUNTRIES) {
      map[c.code] = findLastChange(timeline, c.code as RateCode);
    }
    return map;
  }, [timeline]);

  return (
    <div className="grid grid-cols-3 lg:grid-cols-6 gap-1.5 sm:gap-2">
      {POLICY_RATE_COUNTRIES.map((c) => {
        const isSelected = selectedCountries.includes(c.code);
        const rateVal = latestRates[c.code]?.value;
        const change = lastChanges[c.code];
        return (
          <button
            key={c.code}
            type="button"
            onClick={() => onToggle(c.code)}
            aria-pressed={isSelected}
            title={isSelected ? `${c.shortName} 차트에서 숨기기` : `${c.shortName} 차트에 표시`}
            className={`min-h-11 px-2 py-1.5 sm:p-3 rounded-input border text-left transition cursor-pointer active:scale-[0.99] ${
              isSelected
                ? 'bg-surface border-hairline hover:border-ink'
                : 'bg-surface-soft border-hairline-soft opacity-55 hover:opacity-100'
            }`}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <LineSwatch country={c} theme={theme} active={isSelected} />
              <span className="font-mono text-[11px] font-bold text-muted">{c.isoCode}</span>
              {/* 모바일은 국가명·중앙은행 생략, 금리를 같은 줄 오른쪽에 (카드를 두 줄로 유지, TODO 051) */}
              <span className="hidden sm:inline text-xs font-semibold text-ink truncate">{c.shortName}</span>
              <span className="hidden sm:inline text-[11px] text-muted ml-auto shrink-0">{c.bank}</span>
              <span className="sm:hidden ml-auto text-sm font-bold text-ink font-mono num leading-tight">
                {rateVal !== undefined ? `${rateVal.toFixed(2)}%` : '-'}
              </span>
            </div>
            <div className="hidden sm:block mt-1.5 text-xl font-bold text-ink font-mono num leading-tight">
              {rateVal !== undefined ? `${rateVal.toFixed(2)}%` : '-'}
            </div>
            <div className="mt-0.5 text-[11px] text-muted truncate max-sm:text-right">
              {change ? (
                <>
                  <span className="font-mono num text-ink">
                    {change.delta > 0 ? '▲' : '▼'}
                    {Math.abs(change.delta).toFixed(2)}
                    <span className="hidden sm:inline">%p</span>
                  </span>
                  {/* 변경 날짜는 PC만 (모바일은 카드 높이를 줄이려고 생략) */}
                  <span className="hidden sm:inline font-mono num"> · {change.date.slice(2, 4)}.{change.date.slice(4, 6)}</span>
                </>
              ) : (
                <>
                  <span className="sm:hidden">변동 없음</span>
                  <span className="hidden sm:inline">기간 내 변동 없음</span>
                </>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
};
