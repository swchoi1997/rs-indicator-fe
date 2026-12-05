// AdSense 스크립트를 한 번만, 방문자 화면에서 광고 칸이 처음 그려질 때 불러옴 (TODO 035)
// index.html 에 넣지 않아 관리자 화면에서는 불리지 않음. 광고 차단기 등으로 실패하면 'failed' (칸을 숨김)
import { useEffect, useSyncExternalStore } from 'react';
import { adsenseScriptSrc } from './adConfig';

export type ScriptStatus = 'idle' | 'loading' | 'ready' | 'failed';

let status: ScriptStatus = 'idle';
const listeners = new Set<() => void>();
const setStatus = (next: ScriptStatus) => {
  status = next;
  listeners.forEach((l) => l());
};

function load(client: string) {
  if (status !== 'idle') return;
  setStatus('loading');
  const script = document.createElement('script');
  script.async = true;
  script.src = adsenseScriptSrc(client);
  script.crossOrigin = 'anonymous';
  script.onload = () => setStatus('ready');
  script.onerror = () => {
    console.error('광고 스크립트를 불러오지 못했습니다 (광고 차단기 또는 네트워크). 광고 칸을 숨깁니다.');
    setStatus('failed');
  };
  document.head.appendChild(script);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** client 가 있으면 스크립트를 불러오고 상태를 돌려줌 (null 이면 아무것도 안 함) */
export function useAdSenseScript(client: string | null): ScriptStatus {
  const current = useSyncExternalStore(subscribe, () => status, () => status);
  useEffect(() => {
    if (client) load(client);
  }, [client]);
  return current;
}
