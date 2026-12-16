// vite.config.ts 의 define 으로 빌드할 때 넣는 값
// 관리자 화면 주소(ADMIN_PATH)의 첫 경로 조각 SHA-256 hex, 주소 설정이 없으면 ''
declare const __ADMIN_PATH_HASH__: string;

// Google AdSense 광고 요청 큐 (TODO 035, adsbygoogle.js 가 채움)
interface Window {
  adsbygoogle?: unknown[];
  // 카카오 애드핏 (TODO 112, ba.min.js 가 채움). destroy 는 문서에 없어 선택 항목
  adfit?: { destroy?: (ins: Element) => void };
  [onFail: `adfitOnFail_${string}`]: ((ins: Element) => void) | undefined;
}

// 광고 환경변수 (TODO 035, .env.example 참고). 모두 공개 번들에 들어가는 값 (게시자 ID·광고 단위 ID는 원래 공개)
interface ImportMetaEnv {
  readonly VITE_AD_PROVIDER?: string;
  readonly VITE_ADFIT_UNIT_PC?: string;
  readonly VITE_ADFIT_UNIT_MOBILE?: string;
  readonly VITE_ADFIT_UNIT_SIDE?: string;
  readonly VITE_ADSENSE_CLIENT?: string;
  readonly VITE_ADSENSE_SLOT_VIEW?: string;
  readonly VITE_ADSENSE_SLOT_HOME?: string;
  readonly VITE_ADS_PREVIEW?: string;
  /** 개인정보 처리방침의 문의처 이메일 (없으면 문의처 줄을 숨김) */
  readonly VITE_CONTACT_EMAIL?: string;
}
