// 광고 설정 (TODO 035): 환경변수 → 광고 모드·광고 단위 (순수 함수, 테스트 대상)
// vite.config.ts(사이트 확인 meta 태그·ads.txt)와 AdSlot 이 함께 씀
// - 게시자 ID(VITE_ADSENSE_CLIENT)가 없거나 형식이 틀리면 off: 스크립트도 광고 칸도 없음 (승인 전 배포해도 안전)
// - VITE_ADS_PREVIEW=1 이면 preview: 실제 광고 대신 회색 자리 표시 칸 (로컬 레이아웃 확인용)

export type AdPlace = 'view' | 'home';
export type AdMode = 'off' | 'preview' | 'live';

export interface AdEnv {
  VITE_ADSENSE_CLIENT?: string;
  VITE_ADSENSE_SLOT_VIEW?: string;
  VITE_ADSENSE_SLOT_HOME?: string;
  VITE_ADS_PREVIEW?: string;
}

export interface AdConfig {
  mode: AdMode;
  /** 'ca-pub-' + 숫자 16자리 (off·preview 면 null) */
  client: string | null;
  slots: Record<AdPlace, string | null>;
}

const CLIENT_RE = /^ca-pub-\d{16}$/;
const SLOT_RE = /^\d{6,20}$/;

/** 게시자 ID (형식이 맞을 때만, 앞뒤 공백 제거) */
export function adClient(env: AdEnv): string | null {
  const v = (env.VITE_ADSENSE_CLIENT ?? '').trim();
  return CLIENT_RE.test(v) ? v : null;
}

const slot = (raw: string | undefined): string | null => {
  const v = (raw ?? '').trim();
  return SLOT_RE.test(v) ? v : null;
};

export function adConfig(env: AdEnv): AdConfig {
  const slots = { view: slot(env.VITE_ADSENSE_SLOT_VIEW), home: slot(env.VITE_ADSENSE_SLOT_HOME) };
  if ((env.VITE_ADS_PREVIEW ?? '').trim() === '1') return { mode: 'preview', client: null, slots };
  const client = adClient(env);
  if (!client) return { mode: 'off', client: null, slots };
  return { mode: 'live', client, slots };
}

/** 그 자리에 광고 칸을 그릴지: preview 는 항상, live 는 그 자리 광고 단위가 있을 때만 */
export function showsAd(config: AdConfig, place: AdPlace): boolean {
  if (config.mode === 'preview') return true;
  return config.mode === 'live' && config.slots[place] !== null;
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
