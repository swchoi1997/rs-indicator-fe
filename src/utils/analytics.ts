/**
 * Indicator Tracker 클라이언트 사용자 활동 (DAU / WAU / MAU) 추적 유틸리티
 */

export const getOrCreateVisitorId = (): string => {
  try {
    const STORAGE_KEY = 'app_visitor_id';
    let visitorId = localStorage.getItem(STORAGE_KEY);
    if (!visitorId) {
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        visitorId = `usr_${crypto.randomUUID().replace(/-/g, '')}`;
      } else {
        visitorId = `usr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 11)}`;
      }
      localStorage.setItem(STORAGE_KEY, visitorId);
    }
    return visitorId;
  } catch {
    return 'usr_anonymous';
  }
};

export const getDeviceType = (): 'MOBILE' | 'PC' => {
  try {
    const isMobileUserAgent =
      /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    const isSmallScreen = window.innerWidth <= 640;
    return isMobileUserAgent || isSmallScreen ? 'MOBILE' : 'PC';
  } catch {
    return 'PC';
  }
};

/**
 * 접속 및 페이지 전환 시 백엔드로 비동기 통계 핑(Ping) 전송
 */
export const sendAnalyticsPing = (path?: string) => {
  try {
    const visitorId = getOrCreateVisitorId();
    const deviceType = getDeviceType();
    const currentPath = path || `${window.location.pathname}${window.location.search}`;

    const payload = JSON.stringify({
      visitor_id: visitorId,
      device_type: deviceType,
      path: currentPath,
    });

    const apiUrl = '/api/v1/analytics/ping';

    // 1. sendBeacon 우선 시도
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' });
      const success = navigator.sendBeacon(apiUrl, blob);
      if (success) return;
    }

    // 2. fetch 폴백
    fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    }).catch(() => {
      // 통계 전송 실패는 무시
    });
  } catch {
    // 무시
  }
};
