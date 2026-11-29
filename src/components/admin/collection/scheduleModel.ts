// 수집 일정(cron 요일·시·분) 계산: 그날 도는 시각, 프리셋 해석·생성 (순수 함수, tests/admin-collection-dashboard.test.ts)
// 백엔드 APScheduler CronTrigger 문법 중 이 프로젝트가 쓰는 것: '*', '*/n', 'a', 'a-b', 'a-b/n', 쉼표 목록, 요일 이름(mon~sun)

const DAY_INDEX: Record<string, number> = { mon: 0, tue: 1, wed: 2, thu: 3, fri: 4, sat: 5, sun: 6 };

// 필드 하나 → 정렬된 숫자 목록 (해석 못 하면 null)
const parseField = (field: string, min: number, max: number, names?: Record<string, number>): number[] | null => {
  const out = new Set<number>();
  const num = (v: string): number | null => {
    if (names && v in names) return names[v];
    if (!/^\d{1,2}$/.test(v)) return null;
    const n = Number(v);
    return n >= min && n <= max ? n : null;
  };
  for (const raw of field.trim().toLowerCase().split(',')) {
    const [range, stepText] = raw.split('/');
    const step = stepText === undefined ? 1 : Number(stepText);
    if (!Number.isInteger(step) || step < 1) return null;
    let a: number | null;
    let b: number | null;
    if (range === '*') {
      a = min;
      b = max;
    } else if (range.includes('-')) {
      const [x, y] = range.split('-');
      a = num(x);
      b = num(y);
    } else {
      a = num(range);
      b = stepText === undefined ? a : max;
    }
    if (a === null || b === null || b < a) return null;
    for (let v = a; v <= b; v += step) out.add(v);
  }
  return out.size ? [...out].sort((x, y) => x - y) : null;
};

/** 그날(date의 요일) 수집이 도는 시각 목록 (0시부터의 분). 그 요일이 아니면 [], 해석 못 하면 null */
export function runsOnDay(dayOfWeek: string, hour: string, minute: string, date: Date): number[] | null {
  const days = parseField(dayOfWeek, 0, 6, DAY_INDEX);
  const hours = parseField(hour, 0, 23);
  const minutes = parseField(minute, 0, 59);
  if (!days || !hours || !minutes) return null;
  const weekday = (date.getDay() + 6) % 7; // JS 일=0 → mon=0
  if (!days.includes(weekday)) return [];
  return hours.flatMap((h) => minutes.map((m) => h * 60 + m));
}

// ---------------- 프리셋 ----------------
export type PresetDays = 'mon-fri' | 'mon-sat' | '*';
export const PRESET_DAYS: { value: PresetDays; label: string }[] = [
  { value: 'mon-fri', label: '평일' },
  { value: 'mon-sat', label: '월–토' },
  { value: '*', label: '매일' },
];
export const EVERY_OPTIONS = [5, 10, 15, 20, 30, 60];

export type SchedulePreset =
  // every분마다 (시작 분 offset), from시~to시 (from > to 면 밤을 넘김, 예: 22시~06시)
  | { kind: 'every'; days: PresetDays; every: number; offset: number; from: number; to: number }
  // 하루 몇 번: 정해진 시각(hours)의 minute분
  | { kind: 'times'; days: PresetDays; hours: number[]; minute: number }
  | { kind: 'custom' };

const presetDays = (dow: string): PresetDays | null => {
  const v = dow.trim().toLowerCase();
  if (v === 'mon-fri' || v === 'mon-sat') return v;
  if (v === '*' || v === 'mon-sun') return '*';
  return null;
};

// 시간 목록이 한 구간인지 (밤을 넘는 구간 포함) → [from, to]
const hourSpan = (hours: number[]): [number, number] | null => {
  const isRun = (xs: number[]) => xs.every((x, i) => i === 0 || x === xs[i - 1] + 1);
  if (isRun(hours)) return [hours[0], hours[hours.length - 1]];
  if (!hours.includes(0) || !hours.includes(23)) return null;
  const gap = Array.from({ length: 24 }, (_, i) => i).filter((h) => !hours.includes(h));
  if (!isRun(gap)) return null;
  return [gap[gap.length - 1] + 1, gap[0] - 1];
};

/** cron → 프리셋 (프리셋으로 못 나타내면 custom) */
export function schedulePreset(dayOfWeek: string, hour: string, minute: string): SchedulePreset {
  const days = presetDays(dayOfWeek);
  const hours = parseField(hour, 0, 23);
  const minutes = parseField(minute, 0, 59);
  if (!days || !hours || !minutes) return { kind: 'custom' };
  if (minutes.length === 1) {
    if (hours.length <= 4) return { kind: 'times', days, hours, minute: minutes[0] };
    const span = hourSpan(hours);
    return span ? { kind: 'every', days, every: 60, offset: minutes[0], from: span[0], to: span[1] } : { kind: 'custom' };
  }
  const gap = minutes[1] - minutes[0];
  const even = minutes.every((m, i) => i === 0 || m - minutes[i - 1] === gap) && minutes.length * gap === 60;
  const span = hourSpan(hours);
  if (!even || !EVERY_OPTIONS.includes(gap) || !span) return { kind: 'custom' };
  return { kind: 'every', days, every: gap, offset: minutes[0], from: span[0], to: span[1] };
}

/** 프리셋 → cron 세 칸 (백엔드 PUT /admin/batch/schedules/{job} 입력) */
export function presetToCron(p: Exclude<SchedulePreset, { kind: 'custom' }>): { day_of_week: string; hour: string; minute: string } {
  if (p.kind === 'times') {
    const hours = [...new Set(p.hours)].sort((a, b) => a - b);
    return { day_of_week: p.days, hour: hours.join(','), minute: String(p.minute) };
  }
  const start = p.offset % p.every;
  const minute = Array.from({ length: 60 / p.every }, (_, i) => start + i * p.every).join(',');
  let hour: string;
  if (p.from === p.to) hour = String(p.from);
  else if (p.from < p.to) hour = `${p.from}-${p.to}`;
  else hour = `${p.from === 23 ? '23' : `${p.from}-23`},${p.to === 0 ? '0' : `0-${p.to}`}`;
  return { day_of_week: p.days, hour, minute };
}
