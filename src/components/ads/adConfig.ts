// 광고 설정 (TODO 035, 112): 환경변수 → 광고사·광고 모드·광고 단위 (순수 함수, 테스트 대상)
// vite.config.ts(사이트 확인 meta 태그·ads.txt)와 AdSlot 이 함께 씀
// - 게시자 ID(VITE_ADSENSE_CLIENT)가 없거나 형식이 틀리면 off: 스크립트도 광고 칸도 없음 (승인 전 배포해도 안전)
// - 광고사는 한 번에 하나만 (VITE_AD_PROVIDER, 기본 adsense). 애드핏 정책상 다른 광고사 광고와 동시에 노출하면 안 됨
//   adfit 이어도 AdSense 심사용 meta 태그와 ads.txt 는 VITE_ADSENSE_CLIENT 가 있으면 계속 만듦
// - VITE_ADS_PREVIEW=1 이면 preview: 실제 광고 대신 회색 자리 표시 칸 (로컬 레이아웃 확인용)

export type AdPlace = 'view' | 'home';
export type AdProvider = 'adsense' | 'adfit';
export type AdMode = 'off' | 'preview' | 'live';

export interface AdEnv {
  VITE_AD_PROVIDER?: string;
  VITE_ADFIT_UNIT_PC?: string;
  VITE_ADFIT_UNIT_MOBILE?: string;
  VITE_ADFIT_UNIT_SIDE?: string;
  VITE_ADSENSE_CLIENT?: string;
  VITE_ADSENSE_SLOT_VIEW?: string;
  VITE_ADSENSE_SLOT_HOME?: string;
  VITE_ADS_PREVIEW?: string;
}

export interface AdfitUnits {
  /** 728x90 */
  pc: string | null;
  /** 320x100 */
  mobile: string | null;
  /** 160x600 (넓은 PC 지표 화면 오른쪽) */
  side: string | null;
}

export interface AdfitBanner {
  unit: string;
  width: number;
  height: number;
}

export interface AdConfig {
  provider: AdProvider;
  mode: AdMode;
  /** 'ca-pub-' + 숫자 16자리 (off·preview·adfit 이면 null) */
  client: string | null;
  slots: Record<AdPlace, string | null>;
  adfit: AdfitUnits;
}

const CLIENT_RE = /^ca-pub-\d{16}$/;
const SLOT_RE = /^\d{6,20}$/;
const ADFIT_RE = /^DAN-[A-Za-z0-9]{8,32}$/;

/** 게시자 ID (형식이 맞을 때만, 앞뒤 공백 제거) */
export function adClient(env: AdEnv): string | null {
  const v = (env.VITE_ADSENSE_CLIENT ?? '').trim();
  return CLIENT_RE.test(v) ? v : null;
}

const slot = (raw: string | undefined): string | null => {
  const v = (raw ?? '').trim();
  return SLOT_RE.test(v) ? v : null;
};

const adfitUnit = (raw: string | undefined): string | null => {
  const v = (raw ?? '').trim();
  return ADFIT_RE.test(v) ? v : null;
};

export function adConfig(env: AdEnv): AdConfig {
  const slots = { view: slot(env.VITE_ADSENSE_SLOT_VIEW), home: slot(env.VITE_ADSENSE_SLOT_HOME) };
  const adfit = { pc: adfitUnit(env.VITE_ADFIT_UNIT_PC), mobile: adfitUnit(env.VITE_ADFIT_UNIT_MOBILE), side: adfitUnit(env.VITE_ADFIT_UNIT_SIDE) };
  const provider: AdProvider = (env.VITE_AD_PROVIDER ?? '').trim().toLowerCase() === 'adfit' ? 'adfit' : 'adsense';
  const base = { provider, client: null, slots, adfit };
  if ((env.VITE_ADS_PREVIEW ?? '').trim() === '1') return { ...base, mode: 'preview' };
  if (provider === 'adfit') return { ...base, mode: adfit.pc || adfit.mobile ? 'live' : 'off' };
  const client = adClient(env);
  return client ? { ...base, mode: 'live', client } : { ...base, mode: 'off' };
}

/** 그 자리에 광고 칸을 그릴지: preview·adfit 은 항상, adsense 는 그 자리 광고 단위가 있을 때만 */
export function showsAd(config: AdConfig, place: AdPlace): boolean {
  if (config.mode === 'preview') return true;
  if (config.mode !== 'live') return false;
  return config.provider === 'adfit' || config.slots[place] !== null;
}

/** 오른쪽 세로 광고를 둘 수 있는 최소 화면 폭 (이보다 좁으면 차트가 너무 좁아져 차트 아래 가로 광고를 씀) */
export const SIDE_AD_MIN_WIDTH = 1440;

/** 지표 화면 광고를 오른쪽 세로(160x600)로 둘지. 참이면 차트 아래 가로 광고는 그리지 않음 */
export function showsSideAd(config: AdConfig, viewportWidth: number): boolean {
  if (config.provider !== 'adfit' || viewportWidth < SIDE_AD_MIN_WIDTH) return false;
  return config.mode === 'preview' || (config.mode === 'live' && config.adfit.side !== null);
}

/** 자리 폭(px)에 잘리지 않고 들어가는 애드핏 배너 하나 (들어가는 것이 없으면 null) */
export function adfitBanner(units: AdfitUnits, slotWidth: number): AdfitBanner | null {
  if (units.pc && slotWidth >= 728) return { unit: units.pc, width: 728, height: 90 };
  if (units.mobile && slotWidth >= 320) return { unit: units.mobile, width: 320, height: 100 };
  return null;
}

/** ads.txt 내용 (게시자 ID가 없으면 null → 파일을 만들지 않음) */
export function adsTxt(env: AdEnv): string | null {
  const client = adClient(env);
  return client ? `google.com, ${client.replace(/^ca-/, '')}, DIRECT, f08c47fec0942fa0\n` : null;
}

/** AdSense 사이트 확인 meta 태그 (게시자 ID가 없으면 null) */
export function adsenseMetaTag(env: AdEnv): string | null {
  const client = adClient(env);
  return client ? `<meta name="google-adsense-account" content="${client}" />` : null;
}

/** AdSense 스크립트 주소 */
export const adsenseScriptSrc = (client: string): string =>
  `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
