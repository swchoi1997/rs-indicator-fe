// 수집 일정 바꾸기: 프리셋(몇 분마다 / 하루 몇 번 + 요일 + 시간대), 프리셋으로 못 나타내면 직접 입력(cron 세 칸)
import { twMerge } from 'tailwind-merge';
import React, { useState } from 'react';
import type { AdminBatchSchedule } from '../../../types';
import { describeSchedule } from '../../../utils/schedule';
import { BTN_PRIMARY, BTN_SECONDARY, CHIP, INPUT, LABEL } from '../adminStyles';
import { EVERY_OPTIONS, PRESET_DAYS, presetToCron, runsOnDay, schedulePreset, type PresetDays, type SchedulePreset } from './scheduleModel';

export type ScheduleInput = { day_of_week: string; hour: string; minute: string; is_enabled: boolean };

type Mode = 'every' | 'times' | 'custom';
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const SELECT = twMerge(INPUT, 'pr-8 cursor-pointer');
const everyLabel = (n: number) => (n === 60 ? '1시간마다' : `${n}분마다`);

const chip = CHIP;

export const ScheduleEditor: React.FC<{
  s: AdminBatchSchedule;
  sharedNames: string[]; // 이 일정을 함께 쓰는 데이터 이름
  busy: boolean;
  onSave: (input: ScheduleInput) => void;
  onClose: () => void;
}> = ({ s, sharedNames, busy, onSave, onClose }) => {
  const initial = schedulePreset(s.day_of_week, s.hour, s.minute);
  const [mode, setMode] = useState<Mode>(initial.kind);
  const [days, setDays] = useState<PresetDays>(initial.kind === 'custom' ? 'mon-fri' : initial.days);
  const [every, setEvery] = useState(initial.kind === 'every' ? initial.every : 15);
  const [offset] = useState(initial.kind === 'every' ? initial.offset : 1);
  const [from, setFrom] = useState(initial.kind === 'every' ? initial.from : 8);
  const [to, setTo] = useState(initial.kind === 'every' ? initial.to : 20);
  const [hours, setHours] = useState<number[]>(initial.kind === 'times' ? initial.hours : [8, 20]);
  const [minute, setMinute] = useState(initial.kind === 'times' ? initial.minute : 0);
  const [raw, setRaw] = useState({ dow: s.day_of_week, hour: s.hour, minute: s.minute });

  const preset: Exclude<SchedulePreset, { kind: 'custom' }> | null =
    mode === 'every' ? { kind: 'every', days, every, offset, from, to } : mode === 'times' && hours.length ? { kind: 'times', days, hours, minute } : null;
  const next = mode === 'custom' ? { day_of_week: raw.dow.trim(), hour: raw.hour.trim(), minute: raw.minute.trim() } : preset ? presetToCron(preset) : null;
  const todayRuns = next ? runsOnDay(next.day_of_week, next.hour, next.minute, new Date()) : null;
  const valid = !!next && todayRuns !== null;
  const dirty = !!next && (next.day_of_week !== s.day_of_week || next.hour !== s.hour || next.minute !== s.minute);

  const toggleHour = (h: number) => setHours((prev) => (prev.includes(h) ? prev.filter((x) => x !== h) : [...prev, h].sort((a, b) => a - b)));

  return (
    <div className="space-y-4 p-4 rounded-md border border-hairline bg-surface">
      <div role="radiogroup" aria-label="수집 방식" className="flex flex-wrap gap-1.5">
        {(
          [
            ['every', '몇 분마다'],
            ['times', '하루 몇 번'],
            ['custom', '직접 입력'],
          ] as const
        ).map(([m, label]) => (
          <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className={chip(mode === m)}>
            {label}
          </button>
        ))}
      </div>

      {mode !== 'custom' && (
        <div className="space-y-1.5">
          <p className={LABEL}>요일</p>
          <div role="radiogroup" aria-label="요일" className="flex flex-wrap gap-1.5">
            {PRESET_DAYS.map((d) => (
              <button key={d.value} type="button" role="radio" aria-checked={days === d.value} onClick={() => setDays(d.value)} className={chip(days === d.value)}>
                {d.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {mode === 'every' && (
        <div className="grid grid-cols-3 gap-2 max-w-md">
          <label className="block space-y-1">
            <span className={LABEL}>간격</span>
            <select aria-label="간격" value={every} onChange={(e) => setEvery(Number(e.target.value))} className={SELECT}>
              {EVERY_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {everyLabel(n)}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className={LABEL}>시작</span>
            <select aria-label="시작 시" value={from} onChange={(e) => setFrom(Number(e.target.value))} className={SELECT}>
              {HOURS.map((h) => (
                <option key={h} value={h}>
                  {h}시
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className={LABEL}>끝</span>
            <select aria-label="끝 시" value={to} onChange={(e) => setTo(Number(e.target.value))} className={SELECT}>
              {HOURS.map((h) => (
                <option key={h} value={h}>
                  {h}시{h < from ? ' (다음 날)' : ''}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {mode === 'times' && (
        <div className="space-y-2">
          <p className={LABEL}>수집할 시각 (여러 개 고를 수 있음)</p>
          <div className="grid grid-cols-6 sm:grid-cols-12 gap-1">
            {HOURS.map((h) => (
              <button key={h} type="button" aria-pressed={hours.includes(h)} onClick={() => toggleHour(h)} className={twMerge(chip(hours.includes(h)), 'px-0 justify-center num')}>
                {h}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 max-w-xs">
            <span className={twMerge(LABEL, 'shrink-0')}>매번</span>
            <select aria-label="분" value={minute} onChange={(e) => setMinute(Number(e.target.value))} className={SELECT}>
              {Array.from(new Set([...Array.from({ length: 12 }, (_, i) => i * 5), minute]))
                .sort((a, b) => a - b)
                .map((m) => (
                  <option key={m} value={m}>
                    {m}분
                  </option>
                ))}
            </select>
          </label>
        </div>
      )}

      {mode === 'custom' && (
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-2 max-w-xl">
            {(
              [
                ['dow', '요일', 'mon-fri'],
                ['hour', '시', '8-20'],
                ['minute', '분', '*/10'],
              ] as const
            ).map(([k, label, ph]) => (
              <label key={k} className="block space-y-1 min-w-0">
                <span className={LABEL}>{label}</span>
                <input aria-label={`일정 ${label}`} value={raw[k]} onChange={(e) => setRaw({ ...raw, [k]: e.target.value })} spellCheck={false} placeholder={ph} className={twMerge(INPUT, 'font-mono min-w-0')} />
              </label>
            ))}
          </div>
          <p className="text-xs text-muted">
            예: 요일 <code className="font-mono">mon-fri</code>, 시 <code className="font-mono">8-20</code>, 분 <code className="font-mono">1,31</code> 또는 <code className="font-mono">*/10</code>
          </p>
        </div>
      )}

      <div className="rounded-md bg-surface-soft px-3 py-2.5 text-sm space-y-1" aria-live="polite">
        {valid && next ? (
          <>
            <p>
              바꾼 뒤: <span className="font-medium">{describeSchedule(next.day_of_week, next.hour, next.minute)}</span>
              <span className="text-muted"> · 오늘 {todayRuns?.length ?? 0}번</span>
            </p>
            <p className="text-xs text-muted font-mono">
              {next.day_of_week} · {next.hour}시 · {next.minute}분
            </p>
          </>
        ) : (
          <p className="text-red-600 dark:text-red-400">{mode === 'times' && hours.length === 0 ? '시각을 하나 이상 고르세요.' : '일정 형식을 확인하세요.'}</p>
        )}
        {sharedNames.length > 1 && (
          <p className="text-xs text-muted">
            이 일정은 데이터 {sharedNames.length}개가 함께 씁니다: {sharedNames.slice(0, 5).join(', ')}
            {sharedNames.length > 5 && ` 외 ${sharedNames.length - 5}개`}
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          disabled={busy || !valid || !dirty}
          onClick={() => next && onSave({ ...next, is_enabled: s.is_enabled })}
          className={BTN_PRIMARY}
        >
          일정 저장
        </button>
        <button type="button" onClick={onClose} className={BTN_SECONDARY}>
          닫기
        </button>
      </div>
    </div>
  );
};
