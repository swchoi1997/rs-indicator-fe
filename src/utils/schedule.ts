// 배치 스케줄(cron 요일·시·분)을 사람이 읽는 문장으로: "월–토 07:10, 19:10", "평일 09~16시 30분 간격"

const DAY_KO: Record<string, string> = { mon: '월', tue: '화', wed: '수', thu: '목', fri: '금', sat: '토', sun: '일' };
// 고정 시각을 나열할 최대 개수 (넘으면 '간격' 문장)
const MAX_LISTED_TIMES = 4;

const pad2 = (n: number) => String(n).padStart(2, '0');

const describeDays = (dow: string): string | null => {
  const v = dow.trim().toLowerCase();
  if (v === '*' || v === 'mon-sun') return '매일';
  if (v === 'mon-fri') return '평일';
  if (v === 'sat,sun' || v === 'sat-sun') return '주말';
  const parts = v.split(',').map((p) => {
    const [a, b] = p.split('-');
    if (!DAY_KO[a] || (b !== undefined && !DAY_KO[b])) return null;
    return b === undefined ? DAY_KO[a] : `${DAY_KO[a]}–${DAY_KO[b]}`;
  });
  if (parts.some((p) => p === null)) return null;
  return parts.join('·');
};

// "9-16" / "7,19" / "22-23,0-6" → 구간 목록 [[22,23],[0,6]] (숫자가 아니면 null)
const parseRanges = (field: string, max: number): [number, number][] | null => {
  const ranges: [number, number][] = [];
  for (const part of field.trim().split(',')) {
    const m = /^(\d{1,2})(?:-(\d{1,2}))?$/.exec(part);
    if (!m) return null;
    const a = Number(m[1]);
    const b = m[2] === undefined ? a : Number(m[2]);
    if (a > max || b > max || b < a) return null;
    ranges.push([a, b]);
  }
  return ranges;
};

const expand = (ranges: [number, number][]) => ranges.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i));

export const describeSchedule = (dayOfWeek: string, hour: string, minute: string): string => {
  const raw = `${dayOfWeek} · ${hour}시 · ${minute}분`;
  const days = describeDays(dayOfWeek);
  const everyHour = hour.trim() === '*';
  const hourRanges = everyHour ? [[0, 23] as [number, number]] : parseRanges(hour, 23);
  const minuteRanges = parseRanges(minute, 59);
  if (!days || !hourRanges || !minuteRanges) return raw;

  const hours = expand(hourRanges);
  const minutes = expand(minuteRanges);
  const allDay = hours.length === 24;

  if (!allDay && hours.length * minutes.length <= MAX_LISTED_TIMES) {
    const times = hours.flatMap((h) => minutes.map((m) => `${pad2(h)}:${pad2(m)}`));
    return `${days} ${times.join(', ')}`;
  }

  const hourText = allDay
    ? null
    : hourRanges.map(([a, b]) => (a === b ? `${pad2(a)}시` : `${pad2(a)}~${pad2(b)}시`)).join(', ');
  let minuteText: string;
  if (minutes.length === 1) {
    minuteText = `매시 ${minutes[0]}분`;
  } else {
    const gaps = minutes.slice(1).map((m, i) => m - minutes[i]);
    const wrapGap = minutes[0] + 60 - minutes[minutes.length - 1];
    const even = gaps.every((g) => g === gaps[0]) && wrapGap === gaps[0];
    minuteText = even ? `${gaps[0]}분 간격` : `매시 ${minutes.join('·')}분`;
  }
  if (allDay) return minutes.length === 1 ? `${days} ${minuteText}` : `${days} 24시간 ${minuteText}`;
  return `${days} ${hourText} ${minuteText}`;
};
