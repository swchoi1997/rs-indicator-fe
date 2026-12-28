// 공지 팝업 (TODO 056): 지금 보여줄 공지가 있으면 팝업 요소, 없으면 null. 기도원과 지표 화면이 같이 씀
import React, { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import { getActiveNotice } from '../../api/client';
import type { ActiveNotice } from '../../api/types';
import { NoticePopup } from './NoticePopup';
import {
  readNoticeMemory,
  rememberClosedToday,
  rememberHiddenForever,
  rememberSeenSession,
  shouldShowNotice,
} from './noticeStorage';

const todayIso = () => dayjs().format('YYYY-MM-DD');

export function useNoticePopup(): React.ReactElement | null {
  const [notice, setNotice] = useState<ActiveNotice | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    getActiveNotice(signal)
      .then((n) => {
        if (signal.aborted || !n || !shouldShowNotice(n, readNoticeMemory(), todayIso())) return;
        // 이 방문(탭)에서는 한 번만 (TODO 092): 새로고침·링크 이동으로 다시 열려도 안 뜸
        rememberSeenSession(n);
        setNotice(n);
      })
      .catch((err: unknown) => {
        // 화면 이용에는 영향 없음
        if (!signal.aborted) console.error('공지를 불러오지 못했습니다:', err);
      });
    return () => controller.abort();
  }, []);

  if (!notice) return null;
  const closeForToday = () => {
    rememberClosedToday(notice, todayIso());
    setNotice(null);
  };
  return (
    <NoticePopup
      notice={notice}
      onClose={closeForToday}
      onHideForever={() => {
        rememberHiddenForever(notice);
        setNotice(null);
      }}
      // 링크를 누르면 '닫기'로 침 (그날은 다시 안 뜸). 링크 이동은 그대로 진행
      onLinkClick={closeForToday}
    />
  );
}
