// 지표 화면의 팝업 순서 관리 (TODO 056·055). 기도원은 공지만 띄우므로 useNoticePopup 을 바로 씀 (TODO 133). 한 번에 하나만 띄운다: 이어하기 링크 → 공지 → 오늘의 투표
// 불러오기에 실패한 팝업은 건너뛴다 (화면 이용에는 영향 없음, 콘솔에만 기록)
import React, { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import { funGetToday } from '../../api/client';
import type { VoteToday } from '../../api/types';
import { useNoticePopup } from './useNoticePopup';
import { LinkDevicePopup, VotePopup } from '../fun/VotePopups';
import { readPlayerKey } from '../fun/playerKey';
import { VOTE_POPUP_SHOWN_KEY, readLinkToken, shouldShowVotePopup } from '../fun/voteModel';

const todayIso = () => dayjs().format('YYYY-MM-DD');

const readVoteShownOn = (): string | null => {
  try {
    return localStorage.getItem(VOTE_POPUP_SHOWN_KEY);
  } catch (err) {
    console.error('투표 팝업 기록을 읽지 못했습니다:', err);
    return null;
  }
};

const rememberVoteShown = () => {
  try {
    localStorage.setItem(VOTE_POPUP_SHOWN_KEY, todayIso());
  } catch (err) {
    console.error('투표 팝업 기록을 저장하지 못했습니다:', err);
  }
};

export const PopupHost: React.FC = () => {
  // 이어하기 링크(?link=토큰)는 첫 렌더에서 읽음 (화면 이동 코드가 곧 주소의 쿼리를 지움)
  const [linkToken, setLinkToken] = useState<string | null>(() => readLinkToken(window.location.search));
  const noticePopup = useNoticePopup();
  const [vote, setVote] = useState<VoteToday | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    funGetToday(readPlayerKey(), signal)
      .then((t) => {
        if (!signal.aborted && shouldShowVotePopup(t, readVoteShownOn(), todayIso())) setVote(t);
      })
      .catch((err: unknown) => {
        if (!signal.aborted) console.error('오늘의 투표를 불러오지 못했습니다:', err);
      });
    return () => controller.abort();
  }, []);

  if (linkToken) {
    return <LinkDevicePopup token={linkToken} onClose={() => setLinkToken(null)} />;
  }

  if (noticePopup) return noticePopup;

  if (vote) {
    return (
      <VotePopup
        today={vote}
        onClose={() => {
          rememberVoteShown();
          setVote(null);
        }}
      />
    );
  }

  return null;
};
