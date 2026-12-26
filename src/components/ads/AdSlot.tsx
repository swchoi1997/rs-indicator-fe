// 광고 칸 (TODO 035, 112): 지표 화면·전체 요약 아래, 홈 맨 위에 가로 광고 1개. 넓은 PC 의 지표 화면·전체 요약은 오른쪽 세로 광고. 광고사는 adConfig 가 하나만 고름
// - 애드핏은 KakaoAdFit.tsx, 아래 설명은 AdSense
// - 위에 작은 '광고' 표기, 높이를 미리 잡아 레이아웃이 밀리지 않게
// - 광고가 안 채워지면(data-ad-status="unfilled") 칸 전체를 접음 (index.css .ad-slot)
// - 스크립트를 못 받으면(광고 차단기) 칸을 숨김. 설정이 없으면(off) 아무것도 그리지 않음
// - 화면을 바꿀 때 부모가 key 를 바꿔 다시 마운트 → 사용자가 이동했을 때만 새 광고 요청 (시간마다 새로 고치지 않음)
import React, { useEffect, useRef } from 'react';
import { useIsMobile } from '../../hooks/useIsMobile';
import { adConfig, showsAd, showsSideAd, SIDE_AD_MIN_WIDTH, type AdPlace } from './adConfig';
import { AdFitSideSlot, AdFitSlot } from './AdFitSlot';
import { useAdSenseScript } from './useAdSenseScript';

const CONFIG = adConfig(import.meta.env);

// 같은 ins 에 두 번 요청하면 AdSense 오류 (StrictMode 의 effect 두 번 실행 대비)
const requested = new WeakSet<Element>();

const Frame: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <aside aria-label="광고" className="ad-slot w-full min-w-0 mt-4 sm:mt-5">
    <div className="text-[11px] text-muted mb-1">광고</div>
    <div className="w-full min-w-0 overflow-hidden rounded-input border border-hairline bg-surface min-h-[100px] sm:min-h-[90px]">{children}</div>
  </aside>
);

const AdSenseSlot: React.FC<{ place: AdPlace }> = ({ place }) => {
  const show = showsAd(CONFIG, place);
  const client = show && CONFIG.mode === 'live' ? CONFIG.client : null;
  const slot = CONFIG.slots[place];
  const status = useAdSenseScript(client);
  const insRef = useRef<HTMLModElement>(null);

  useEffect(() => {
    const ins = insRef.current;
    if (!ins || status !== 'ready' || requested.has(ins)) return;
    requested.add(ins);
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch (err: unknown) {
      console.error('광고 요청 실패:', err);
    }
  }, [status]);

  if (!show) return null;
  if (CONFIG.mode === 'preview') {
    return (
      <Frame>
        <div className="h-[100px] sm:h-[90px] flex items-center justify-center text-xs text-muted border border-dashed border-hairline rounded-input m-1.5">
          광고 자리 (미리보기)
        </div>
      </Frame>
    );
  }
  if (status === 'failed' || !client || !slot) return null;
  return (
    <Frame>
      <ins
        ref={insRef}
        className="adsbygoogle"
        style={{ display: 'block' }}
        data-ad-client={client}
        data-ad-slot={slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </Frame>
  );
};

// 지표 화면 광고는 오른쪽 세로와 차트 아래 가로 중 하나만 마운트 (두 칸이 같은 기준으로 판단)
const useSideAd = (): boolean => {
  const narrow = useIsMobile(SIDE_AD_MIN_WIDTH);
  return showsSideAd(CONFIG, narrow ? 0 : SIDE_AD_MIN_WIDTH);
};

/** 넓은 PC 지표 화면 오른쪽 세로 광고 칸 (애드핏만) */
export const AdSideSlot: React.FC = () =>
  useSideAd() ? <AdFitSideSlot unit={CONFIG.adfit.side} preview={CONFIG.mode === 'preview'} /> : null;

/** sideAllowed: 이 화면에 AdSideSlot 도 있는지. 세로가 나오면 이 칸은 비움 */
export const AdSlot: React.FC<{ place: AdPlace; sideAllowed?: boolean }> = ({ place, sideAllowed = false }) => {
  const side = useSideAd();
  if (!showsAd(CONFIG, place) || (sideAllowed && side)) return null;
  return CONFIG.provider === 'adfit' ? (
    <AdFitSlot units={CONFIG.adfit} preview={CONFIG.mode === 'preview'} />
  ) : (
    <AdSenseSlot place={place} />
  );
};
