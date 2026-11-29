// 광고 칸 (TODO 035): 지표 화면 아래·홈 아래에 반응형 가로 광고 1개
// - 위에 작은 '광고' 표기, 높이를 미리 잡아 레이아웃이 밀리지 않게
// - 광고가 안 채워지면(data-ad-status="unfilled") 칸 전체를 접음 (index.css .ad-slot)
// - 스크립트를 못 받으면(광고 차단기) 칸을 숨김. 설정이 없으면(off) 아무것도 그리지 않음
// - 화면을 바꿀 때 부모가 key 를 바꿔 다시 마운트 → 사용자가 이동했을 때만 새 광고 요청 (시간마다 새로 고치지 않음)
import React, { useEffect, useRef } from 'react';
import { adConfig, showsAd, type AdPlace } from './adConfig';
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

export const AdSlot: React.FC<{ place: AdPlace }> = ({ place }) => {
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
