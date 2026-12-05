export const toApiDate = (d: string): string => d.replace(/-/g, '');

export const toInputDate = (d: string): string =>
  d.length === 8 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : d;

export const formatDateShort = (dStr: string): string => {
  if (!dStr) return '';
  const clean = dStr.replace(/-/g, '');
  if (clean.length === 8) {
    return `${clean.slice(2, 4)}.${clean.slice(4, 6)}.${clean.slice(6, 8)}`;
  }
  return dStr;
};

export const formatTableDate = (dt: string | undefined): string => {
  if (!dt) return '-';
  const clean = dt.replace(/-/g, '');
  if (clean.length === 8) {
    return `${clean.slice(2, 4)}.${clean.slice(4, 6)}.${clean.slice(6, 8)}`;
  }
  return dt;
};

export const formatUpdateTime = (item: {
  sync_at?: string;
  updated_at?: string;
  date?: string;
  dt?: string;
  last_sync_at?: string;
} | null | undefined): string => {
  if (!item) return '';
  const raw =
    item.sync_at ||
    item.updated_at ||
    item.date ||
    item.dt ||
    item.last_sync_at ||
    '';
  if (!raw) return '';
  const str = String(raw).trim();

  // 1. 순수 8자리 날짜 (YYYYMMDD)
  if (str.length === 8 && !str.includes('-') && !str.includes(':')) {
    return `${str.slice(0, 4)}-${str.slice(4, 6)}-${str.slice(6, 8)}`;
  }

  // 2. 순수 10자리 날짜 (YYYY-MM-DD)
  if (str.length === 10 && str.includes('-') && !str.includes(':')) {
    return str;
  }

  // 3. 서버에서 전달된 UTC 일시 문자열을 브라우저의 현지 시간대로 변환
  try {
    let isoStr = str;
    if (isoStr.includes(' ') && !isoStr.includes('T')) {
      isoStr = isoStr.replace(' ', 'T');
    }
    if (!isoStr.endsWith('Z') && !isoStr.includes('+')) {
      isoStr += 'Z';
    }
    const date = new Date(isoStr);
    if (!isNaN(date.getTime())) {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      const hours = String(date.getHours()).padStart(2, '0');
      const minutes = String(date.getMinutes()).padStart(2, '0');
      return `${year}-${month}-${day} ${hours}:${minutes}`;
    }
  } catch {
    // fallback
  }

  if (str.includes('T')) {
    const parts = str.split('T');
    return `${parts[0]} ${parts[1].slice(0, 5)}`;
  }
  if (str.length > 10) {
    return str.slice(0, 16);
  }
  return str;
};

const normalizeZero = (val: number | null | undefined, decimals: number): number => {
  if (val == null || !Number.isFinite(val)) return 0;
  const num = Object.is(val, -0) ? 0 : val;
  if (Math.abs(num) < Math.pow(10, -decimals) / 2) return 0;
  if (Number(num.toFixed(decimals)) === 0) return 0;
  return num;
};

export const formatYAxisCurrency = (val: number): string => {
  if (val == null || !Number.isFinite(val) || val === 0) return '0';
  const absVal = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  const roundedEok = Math.round(absVal / 1e8);

  if (absVal >= 1e12 || roundedEok >= 10000) {
    return `${sign}${(absVal / 1e12).toFixed(1)}조`;
  } else if (absVal >= 1e8) {
    return `${sign}${roundedEok.toFixed(0)}억`;
  }
  return `${sign}${absVal}`;
};

export const formatTooltipCurrency = (val: number): string => {
  if (val == null || !Number.isFinite(val) || val === 0) return '0원';
  const absVal = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  const roundedEok = Math.round(absVal / 1e8);

  if (absVal >= 1e12 || roundedEok >= 10000) {
    return `${sign}${(absVal / 1e12).toFixed(2)} 조원`;
  } else if (absVal >= 1e8) {
    return `${sign}${(absVal / 1e8).toLocaleString()} 억원`;
  } else if (absVal >= 1e4) {
    return `${sign}${(absVal / 1e4).toLocaleString()} 만원`;
  }
  const wonStr = absVal.toLocaleString();
  if (wonStr === '0' || Number(wonStr.replace(/,/g, '')) === 0) return '0원';
  return `${sign}${wonStr}원`;
};

export const formatTableCurrency = (val: number): string => {
  if (val == null || !Number.isFinite(val) || val === 0) return '0원';
  const absVal = Math.abs(val);
  const sign = val < 0 ? '-' : '';

  const roundedEok = Math.round(absVal / 1e8);
  if (absVal >= 1e12 || roundedEok >= 10000) {
    return `${sign}${(absVal / 1e12).toFixed(2)} 조원`;
  }
  const roundedMan = Math.round(absVal / 1e4);
  if (absVal >= 1e8 || roundedMan >= 10000) {
    return `${sign}${roundedEok.toLocaleString()} 억원`;
  }
  const roundedWon = Math.round(absVal);
  if (roundedWon === 0) return '0원';
  if (absVal >= 1e4 || roundedWon >= 10000) {
    return `${sign}${roundedMan.toLocaleString()} 만원`;
  }
  return `${sign}${roundedWon.toLocaleString()}원`;
};

export const formatCurrencyCompact = (val: number): string => {
  if (val === undefined || val === null || !Number.isFinite(val) || val === 0) return '0원';
  const absVal = Math.abs(val);
  const roundedEok = Math.round(absVal / 1e8);
  if (roundedEok === 0) return '0원';
  const isNegative = val < 0;
  const jo = Math.floor(roundedEok / 1e4);

  let text = '';
  if (jo >= 1) {
    text = `${(absVal / 1e12).toFixed(1)}조원`;
  } else {
    text = `${roundedEok.toLocaleString()}억원`;
  }
  return `${isNegative ? '-' : '+'}${text}`;
};

export const formatCurrencyDetail = (val: number): string => {
  if (val === undefined || val === null || !Number.isFinite(val) || val === 0) return '0원';
  const absVal = Math.abs(val);
  const roundedEok = Math.round(absVal / 1e8);
  if (roundedEok === 0) return '0원';
  const isNegative = val < 0;
  const jo = Math.floor(roundedEok / 1e4);
  const remainEok = roundedEok % 1e4;

  let str = '';
  if (jo > 0) {
    str += `${jo}조 `;
  }
  if (remainEok > 0 || jo === 0) {
    str += `${remainEok.toLocaleString()}억`;
  }
  return `${isNegative ? '-' : '+'}${str.trim()}원`;
};

export const formatMacroTooltip = (val: number, symbol: string): string => {
  if (val == null || !Number.isFinite(val)) return '0';
  const rawNum = Object.is(val, -0) ? 0 : val;
  if (symbol === 'USDKRW') {
    const num = Object.is(rawNum, -0) ? 0 : rawNum;
    return `${num.toLocaleString()} 원`;
  } else if (symbol === 'USDJPY') {
    const rounded = Math.round(rawNum * 1000) / 1000;
    const num = Object.is(rounded, -0) || rounded === 0 ? 0 : rounded;
    return `${num.toLocaleString(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 3 })} 엔`;
  } else if (symbol === 'US10Y' || symbol === 'KR_BOND_3Y' || symbol === 'KR3Y') {
    const rounded = Math.round(rawNum * 1000) / 1000;
    const num = Object.is(rounded, -0) || rounded === 0 ? 0 : rounded;
    return `${num.toLocaleString(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 3 })} %`;
  } else if (symbol === 'WTI') {
    const rounded = Math.round(rawNum * 1000) / 1000;
    const num = Object.is(rounded, -0) || rounded === 0 ? 0 : rounded;
    return `$ ${num.toLocaleString(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 3 })} / bbl`;
  }
  const rounded = Math.round(rawNum * 100) / 100;
  const num = Object.is(rounded, -0) || rounded === 0 ? 0 : rounded;
  return `${num.toLocaleString()}`;
};

export const formatVal = (v: number | null | undefined, symbol?: string): string => {
  if (v == null || !Number.isFinite(v)) return '-';
  const rawNum = Object.is(v, -0) ? 0 : v;
  if (symbol === 'US10Y' || symbol === 'KR_BOND_3Y' || symbol === 'KR3Y') {
    const roundedBond = Math.round(rawNum * 1000) / 1000;
    const numBond = Object.is(roundedBond, -0) || roundedBond === 0 ? 0 : roundedBond;
    return `${numBond.toLocaleString(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 3 })} %`;
  }
  if (symbol === 'USDJPY') {
    const roundedJpy = Math.round(rawNum * 1000) / 1000;
    const numJpy = Object.is(roundedJpy, -0) || roundedJpy === 0 ? 0 : roundedJpy;
    return `${numJpy.toLocaleString(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 3 })} 엔`;
  }
  const rounded = Math.round(rawNum * 100) / 100;
  const num = Object.is(rounded, -0) || rounded === 0 ? 0 : rounded;
  if (symbol === 'USDKRW' || (symbol && /^\d{6}$/.test(symbol))) {
    const roundedWon = Math.round(num);
    const safeWon = roundedWon === 0 ? 0 : roundedWon;
    return `${safeWon.toLocaleString()} 원`;
  }
  if (symbol === 'WTI') {
    const roundedWti = Math.round(rawNum * 1000) / 1000;
    const numWti = Object.is(roundedWti, -0) || roundedWti === 0 ? 0 : roundedWti;
    return `$ ${numWti.toLocaleString(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 3 })}`;
  }
  if (
    symbol === 'NASDAQ' ||
    symbol === 'S&P500' ||
    symbol === '^IXIC' ||
    symbol === '^GSPC' ||
    (symbol && ['NVDA', 'GOOGL', 'ORCL', 'AAPL', 'MSFT', 'TSLA'].includes(symbol.toUpperCase())) ||
    (symbol && !/^\d{6}$/.test(symbol) && symbol.length <= 5 && !['KOSPI', 'KOSDAQ'].includes(symbol))
  ) {
    return `$ ${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (symbol === 'KOSPI' || symbol === 'KOSDAQ') {
    return `${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} pt`;
  }
  return `${num.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
};

export const formatNumber = (
  val: number | null | undefined,
  decimals: number = 0
): string => {
  if (val == null || !Number.isFinite(val)) return '-';
  const num = normalizeZero(val, decimals);
  return num.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
};

export interface FormatKoreanAmountOptions {
  detail?: boolean;
  showSign?: boolean;
  unit?: string;
}

export const formatKoreanAmount = (
  val: number | null | undefined,
  options: FormatKoreanAmountOptions = {}
): string => {
  const { detail = false, showSign = false, unit = '원' } = options;
  if (val == null || !Number.isFinite(val) || val === 0) return `0${unit}`;

  const absVal = Math.abs(val);
  const roundedEok = Math.round(absVal / 1e8);
  if (roundedEok === 0) return `0${unit}`;

  const isNegative = val < 0;
  const sign = isNegative ? '-' : showSign ? '+' : '';
  const jo = Math.floor(roundedEok / 1e4);
  const remainEok = roundedEok % 1e4;

  if (detail) {
    let str = '';
    if (jo > 0) str += `${jo}조 `;
    if (remainEok > 0 || jo === 0) str += `${remainEok.toLocaleString()}억`;
    return `${sign}${str.trim()}${unit}`;
  }

  // Compact mode
  if (jo >= 1) {
    const joDec = (absVal / 1e12).toFixed(1);
    return `${sign}${joDec}조${unit}`;
  }
  return `${sign}${roundedEok.toLocaleString()}억${unit}`;
};

export const formatPercent = (
  val: number | null | undefined,
  decimals: number = 2,
  includeSign: boolean = false
): string => {
  if (val == null || !Number.isFinite(val)) return '-';
  const num = normalizeZero(val, decimals);
  const sign = num > 0 && includeSign ? '+' : '';
  return `${sign}${num.toFixed(decimals)}%`;
};

export const formatDate = (
  date: string | Date | null | undefined,
  format: 'YYYY-MM-DD' | 'YY.MM.DD' | 'YYYY.MM.DD' | 'YYYY-MM-DD HH:mm' | string = 'YYYY-MM-DD'
): string => {
  if (!date) return '-';
  if (typeof date === 'string') {
    const clean = date.replace(/[-.:\sT]/g, '');
    if (clean.length === 8) {
      const y = clean.slice(0, 4);
      const m = clean.slice(4, 6);
      const d = clean.slice(6, 8);
      if (format === 'YY.MM.DD') return `${y.slice(2, 4)}.${m}.${d}`;
      if (format === 'YYYY.MM.DD') return `${y}.${m}.${d}`;
      return `${y}-${m}-${d}`;
    }
  }
  const d = typeof date === 'string' ? new Date(date) : date;
  if (isNaN(d.getTime())) return typeof date === 'string' ? date : '-';
  const yyyy = String(d.getFullYear());
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');

  if (format === 'YY.MM.DD') return `${yyyy.slice(2, 4)}.${mm}.${dd}`;
  if (format === 'YYYY.MM.DD') return `${yyyy}.${mm}.${dd}`;
  if (format === 'YYYY-MM-DD HH:mm') return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
  return `${yyyy}-${mm}-${dd}`;
};

export const formatSpread = (
  val: number | null | undefined,
  decimals: number = 2
): string => {
  if (val == null || !Number.isFinite(val)) return '-';
  const num = normalizeZero(val, decimals);
  const sign = num > 0 ? '+' : '';
  return `${sign}${num.toFixed(decimals)}%p`;
};

export interface FormatDeltaOptions {
  decimals?: number;
  unit?: string;
}

export const formatDelta = (
  val: number | null | undefined,
  options: FormatDeltaOptions = {}
): string => {
  if (val == null || !Number.isFinite(val)) return '-';
  const { decimals = 2, unit = '' } = options;
  const num = normalizeZero(val, decimals);
  const sign = num > 0 ? '+' : '';
  const formatted = num.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${sign}${formatted}${unit ? ` ${unit}` : ''}`.trim();
};

