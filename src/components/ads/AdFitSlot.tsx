// 애드핏 광고 자리 (TODO 112): 자리의 실제 폭을 재서 들어가는 배너 하나만 마운트
// - 화면 폭이 아니라 자리 폭: PC 는 사이드바 때문에 본문이 화면보다 좁음
// - PC·모바일 배너를 CSS 로 숨기지 않음 (숨겨진 광고는 심사 보류 사유가 될 수 있음)
import React, { useLayoutEffect, useRef, useState } from 'react';
import { adfitBanner, type AdfitUnits } from './adConfig';
import { KakaoAdFit } from './KakaoAdFit';

// 미리보기는 광고단위가 없어도 크기를 볼 수 있게 자리 표시용 값을 씀 (실제 요청 없음)
const PREVIEW_UNITS: AdfitUnits = { pc: 'preview-pc', mobile: 'preview-mobile', side: 'preview-side' };

export const AdFitSlot: React.FC<{ units: AdfitUnits; preview: boolean }> = ({ units, preview }) => {
  const boxRef = useRef<HTMLElement>(null);
  const [slotWidth, setSlotWidth] = useState(0);

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const measure = () => setSlotWidth(box.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const banner = adfitBanner(preview ? PREVIEW_UNITS : units, slotWidth);

  return (
    <aside ref={boxRef} aria-label="광고" className="w-full min-w-0">
      {banner && preview && (
        <div
          className="my-4 mx-auto flex items-center justify-center text-xs text-muted border border-dashed border-hairline"
          style={{ width: banner.width, height: banner.height }}
        >
          광고 자리 {banner.width}×{banner.height} (미리보기)
        </div>
      )}
      {/* key: 크기가 바뀌면 새 ins 로 다시 마운트 (애드핏이 채운 ins 를 다시 쓰지 않음) */}
      {banner && !preview && <KakaoAdFit key={banner.unit} {...banner} className="my-4" />}
    </aside>
  );
};

// 다음 지표 버튼과 떨어뜨려 잘못 누르지 않게 왼쪽 여백을 둠
const SIDE_CLASS = 'ml-4 w-[160px]';

/** 넓은 PC 지표 화면 오른쪽 세로 광고 160x600 (TODO 112). 나올지는 showsSideAd 가 정함 */
export const AdFitSideSlot: React.FC<{ unit: string | null; preview: boolean }> = ({ unit, preview }) => (
  <aside aria-label="광고" className="shrink-0">
    {preview ? (
      <div className={`${SIDE_CLASS} h-[600px] flex items-center justify-center text-center text-xs text-muted border border-dashed border-hairline`}>
        광고 자리
        <br />
        160×600
        <br />
        (미리보기)
      </div>
    ) : (
      unit && <KakaoAdFit unit={unit} width={160} height={600} className={SIDE_CLASS} />
    )}
  </aside>
);
