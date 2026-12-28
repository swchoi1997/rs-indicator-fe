// 오늘의 투표 팝업 · 다른 기기에서 이어하기 팝업 (TODO 055)
import React, { useState } from 'react';
import { Link2, Vote } from 'lucide-react';
import { funLinkDevice, getApiErrorMessage } from '../../api/client';
import type { FunPlayerMe, VoteToday } from '../../api/types';
import { POPUP_BTN_PRIMARY, POPUP_BTN_SECONDARY, PopupShell } from '../common/PopupShell';
import { VoteCard } from './VoteCard';
import { generatePlayerKey, readPlayerKey, savePlayerKey } from './playerKey';

export const VOTE_PAGE_PATH = '/fun/vote';

export const VotePopup: React.FC<{ today: VoteToday; onClose: () => void }> = ({ today: initial, onClose }) => {
  const [today, setToday] = useState(initial);
  const [me, setMe] = useState<FunPlayerMe | null>(null);
  return (
    <PopupShell
      title="오늘의 오를까 내릴까"
      icon={<Vote className="w-5 h-5 mt-0.5 shrink-0 text-(--color-notion-blue)" aria-hidden="true" />}
      onClose={onClose}
      footer={
        <>
          <a href={VOTE_PAGE_PATH} className={POPUP_BTN_SECONDARY}>
            결과·순위 보기
          </a>
          <button type="button" onClick={onClose} className={POPUP_BTN_PRIMARY}>
            닫기
          </button>
        </>
      }
    >
      <VoteCard
        today={today}
        onVoted={(next, created) => {
          setToday(next);
          if (created) setMe(created);
        }}
      />
      {me && <p className="mt-3 text-xs text-muted">'{me.nickname}' 닉네임으로 참여했어요. 결과는 다음 장이 끝나면 채점돼요.</p>}
    </PopupShell>
  );
};

export const LinkDevicePopup: React.FC<{ token: string; onClose: () => void }> = ({ token, onClose }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [linked, setLinked] = useState<FunPlayerMe | null>(null);

  const link = async () => {
    setBusy(true);
    setError(null);
    try {
      // 이 브라우저에 이미 열쇠가 있으면 그것을, 없으면 새로 만들어 묶음
      const key = readPlayerKey() ?? generatePlayerKey();
      const me = await funLinkDevice(token, key);
      savePlayerKey(key);
      setLinked(me);
    } catch (err) {
      console.error('이어하지 못했습니다:', err);
      setError(getApiErrorMessage(err, '이어하지 못했습니다.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <PopupShell
      title="다른 기기에서 이어하기"
      icon={<Link2 className="w-5 h-5 mt-0.5 shrink-0 text-(--color-notion-blue)" aria-hidden="true" />}
      // 이은 뒤에는 어떻게 닫아도 투표 화면을 새로 엶: 뒤에 떠 있던 화면은 잇기 전 기록을 보여 줌 (TODO 133)
      onClose={linked ? () => window.location.assign(VOTE_PAGE_PATH) : onClose}
      footer={
        linked ? (
          <a href={VOTE_PAGE_PATH} className={POPUP_BTN_PRIMARY}>
            오늘의 투표로
          </a>
        ) : (
          <>
            <button type="button" onClick={onClose} className={POPUP_BTN_SECONDARY}>
              취소
            </button>
            <button type="button" onClick={link} disabled={busy} className={POPUP_BTN_PRIMARY}>
              {busy ? '잇는 중...' : '이 기기에서 이어하기'}
            </button>
          </>
        )
      }
    >
      {linked ? (
        <p className="text-sm">
          이제 이 기기에서도 <span className="font-semibold">'{linked.nickname}'</span> 닉네임으로 투표해요. 지금까지의 기록도 그대로예요.
        </p>
      ) : (
        <p className="text-sm text-muted">다른 기기에서 쓰던 오늘의 투표 닉네임과 기록을 이 브라우저로 가져옵니다. 링크는 한 번만, 10분 안에 쓸 수 있어요.</p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </PopupShell>
  );
};
