// 카카오 애드핏 배너 1개 (TODO 112)
// - ins 는 애드핏이 발급한 코드 그대로. display:none 도 원본이며, 광고가 채워지면 애드핏 스크립트가 보이게 바꿈
// - 애드핏 스크립트는 실행될 때마다 페이지의 새 ins 를 찾음 → 마운트마다 넣고, 사라질 때 스크립트와 광고를 함께 정리
//   (StrictMode 의 두 번 실행·화면 이동에도 스크립트 태그는 하나만 남음)
// - 높이를 미리 잡아 레이아웃이 밀리지 않게 하고, 광고가 없거나 스크립트를 못 받으면 빈자리를 접음
import React, { useEffect, useId, useRef, useState } from 'react';

const SCRIPT_SRC = '//t1.kakaocdn.net/kas/static/ba.min.js';

interface KakaoAdFitProps {
  unit: string;
  width: number;
  height: number;
  /** 바깥 여백·폭 (광고가 없으면 함께 사라짐) */
  className: string;
}

export const KakaoAdFit: React.FC<KakaoAdFitProps> = ({ unit, width, height, className }) => {
  const insRef = useRef<HTMLModElement>(null);
  const [failed, setFailed] = useState(false);
  // data-ad-onfail 은 전역 함수 이름을 받음. 광고마다 달라야 해서 useId 로 만듦
  const onFailName = `adfitOnFail_${useId().replace(/\W/g, '')}` as const;

  useEffect(() => {
    const ins = insRef.current;
    if (!ins) return;
    window[onFailName] = () => setFailed(true);

    const script = document.createElement('script');
    script.async = true;
    script.src = SCRIPT_SRC;
    script.onerror = () => {
      console.error('애드핏 스크립트를 불러오지 못했습니다 (광고 차단기 또는 네트워크). 광고 자리를 접습니다.');
      setFailed(true);
    };
    document.body.appendChild(script);

    return () => {
      script.onerror = null;
      script.remove();
      // 문서에는 없는 기능이라 있을 때만 부름 (없어도 애드핏이 사라진 ins 를 스스로 정리함)
      window.adfit?.destroy?.(ins);
      delete window[onFailName];
    };
  }, [onFailName]);

  return (
    <div className={failed ? 'flex justify-center' : `flex justify-center ${className}`} style={failed ? undefined : { minHeight: height }}>
      <ins
        ref={insRef}
        className="kakao_ad_area"
        style={{ display: 'none' }}
        data-ad-unit={unit}
        data-ad-width={width}
        data-ad-height={height}
        data-ad-onfail={onFailName}
      />
    </div>
  );
};
