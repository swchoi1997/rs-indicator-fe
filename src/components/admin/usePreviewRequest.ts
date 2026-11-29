import { useCallback, useEffect, useRef, useState } from 'react';
import { adminPreviewTarget, getApiErrorMessage, getBatchRunRequest, isUnauthorizedError } from '../../api/client';
import type { AdminRunAccepted, TargetPreviewResult } from '../../types';

const POLL_MS = 1500;
const POLL_TIMEOUT_MS = 60_000;
const SLOW_WAIT_MS = 10_000;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export type WorkerRequestState<T> =
  | { state: 'idle' }
  | { state: 'waiting'; slow: boolean }
  | { state: 'done'; key: string; result: T }
  | { state: 'error'; message: string };

export type PreviewState = WorkerRequestState<TargetPreviewResult>;

export const previewKeyOf = (provider: string, code: string) => `${provider}:${code}`;

// 워커 조회 요청 → 배치 워커가 처리할 때까지 상태 조회 (저장하지 않음). 마지막 요청 결과만 반영
// slowMs: 이 시간이 지나면 '오래 걸림' 표시 (종목 확인은 미국 종목 목록을 처음 받을 때 10초 넘게 걸릴 수 있음)
export function useWorkerRequest<T>(onUnauthorized: () => void, slowMs: number = SLOW_WAIT_MS) {
  const [state, setState] = useState<WorkerRequestState<T>>({ state: 'idle' });
  const mountedRef = useRef(true);
  const seqRef = useRef(0);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const reset = useCallback(() => {
    seqRef.current += 1;
    setState({ state: 'idle' });
  }, []);

  const run = useCallback(
    async (key: string, request: () => Promise<AdminRunAccepted>) => {
      const seq = ++seqRef.current;
      const live = () => mountedRef.current && seq === seqRef.current;
      setState({ state: 'waiting', slow: false });
      try {
        const accepted = await request();
        const requestId = accepted.requests[0]?.request_id;
        if (!requestId) throw new Error('미리보기 요청 번호를 받지 못했습니다.');
        const startedAt = Date.now();
        while (live()) {
          await wait(POLL_MS);
          if (!live()) return;
          const req = await getBatchRunRequest(requestId);
          if (!live()) return;
          if (req.status === 'SUCCESS') {
            setState({ state: 'done', key, result: req.result as T });
            return;
          }
          if (req.status === 'FAILED') {
            setState({ state: 'error', message: req.error_message ?? '미리보기에 실패했습니다.' });
            return;
          }
          const elapsed = Date.now() - startedAt;
          if (elapsed > POLL_TIMEOUT_MS) {
            setState({ state: 'error', message: '1분이 지나도 처리되지 않았습니다. 배치 워커(python -m app.worker)가 켜져 있는지 확인하세요.' });
            return;
          }
          if (elapsed > slowMs) setState({ state: 'waiting', slow: true });
        }
      } catch (err) {
        if (isUnauthorizedError(err)) {
          onUnauthorized();
          return;
        }
        console.error('미리보기 실패:', err);
        if (live()) setState({ state: 'error', message: getApiErrorMessage(err, '미리보기를 요청하지 못했습니다.') });
      }
    },
    [onUnauthorized, slowMs]
  );

  return { state, run, reset };
}

// 수집 대상(지표·지수) 미리보기
export function usePreviewRequest(onUnauthorized: () => void) {
  const { state: preview, run, reset } = useWorkerRequest<TargetPreviewResult>(onUnauthorized);
  const runPreview = useCallback((provider: string, code: string) => run(previewKeyOf(provider, code), () => adminPreviewTarget(provider, code)), [run]);
  return { preview, runPreview, reset };
}
