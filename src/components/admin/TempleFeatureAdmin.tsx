// 관리자 '투표' 화면 위: 주식 기도원 켜기/끄기 (TODO 065·066), 기도원 채팅 켜기/끄기 (TODO 093)
// 기도원을 끄면 메뉴가 숨겨지고, 실시간 서버가 30초 안에 새 입장을 막는다 (이미 들어온 사람은 그대로)
// 채팅을 끄면 30초 안에 채팅만 막히고 화면에 '채팅이 잠시 꺼져 있어요'가 보인다 (입장·외치기는 그대로)
// 봇 (TODO 119): 켜면 30초 안에 1관에 봇 15~20명이 들어온다 (정원·인원에 듦, 사람이 오면 자리를 내줌). 행이 없으면 꺼짐
import React, { useCallback, useState } from 'react';
import { adminGetFunFeatures, adminSetTempleBotsFeature, adminSetTempleChatFeature, adminSetTempleFeature } from '../../api/client';
import { FeedbackLine, SectionCard, Toggle, useAdminAction, useAdminList } from './adminUi';
import { BTN_DANGER, BTN_SECONDARY } from './adminStyles';

export const TempleFeatureAdmin: React.FC<{ onUnauthorized: () => void }> = ({ onUnauthorized }) => {
  const fetcher = useCallback(async () => {
    const features = await adminGetFunFeatures();
    // 행(항목)이 없으면 켜진 것으로 봄 (서버와 같음). 봇만 꺼진 것으로
    const on = (code: string, fallback = true) => features.items.find((f) => f.feature_code === code)?.is_enabled ?? fallback;
    return { temple: on('TEMPLE'), chat: on('TEMPLE_CHAT'), bots: on('TEMPLE_BOTS', false) };
  }, []);
  const { data, error, reload } = useAdminList(fetcher, onUnauthorized, '주식 기도원 상태를 불러오지 못했습니다.');
  const { feedback, busyKey, run } = useAdminAction(onUnauthorized);
  const [confirmOff, setConfirmOff] = useState(false);
  const enabled = data ? data.temple : null;

  const setEnabled = async (next: boolean) => {
    setConfirmOff(false);
    const res = await run(
      'temple',
      () => adminSetTempleFeature(next),
      next ? '주식 기도원을 켰습니다. 메뉴가 다시 보이고 30초 안에 입장이 열립니다.' : '주식 기도원을 껐습니다. 메뉴가 숨겨지고 30초 안에 새 입장이 막힙니다.',
      '켜기/끄기를 바꾸지 못했습니다.'
    );
    if (res.ok) reload();
  };

  const setChat = async (next: boolean) => {
    const res = await run(
      'temple_chat',
      () => adminSetTempleChatFeature(next),
      next ? '기도원 채팅을 켰습니다. 30초 안에 다시 채팅할 수 있습니다.' : '기도원 채팅을 껐습니다. 30초 안에 채팅이 막힙니다.',
      '채팅 켜기/끄기를 바꾸지 못했습니다.'
    );
    if (res.ok) reload();
  };

  const setBots = async (next: boolean) => {
    const res = await run(
      'temple_bots',
      () => adminSetTempleBotsFeature(next),
      next ? '기도원 봇을 켰습니다. 30초 안에 1관에 봇이 들어옵니다.' : '기도원 봇을 껐습니다. 30초 안에 봇이 모두 나갑니다.',
      '봇 켜기/끄기를 바꾸지 못했습니다.'
    );
    if (res.ok) reload();
  };

  return (
    <SectionCard
      title="주식 기도원"
      description="사원 하나에 국내관(코스피·코스닥)·미국관(나스닥·S&P500)·지표 회랑, 24시간 운영, 한 관 100명 × 최대 2관 (+ 대기 30명). 끄면 '주식 기도원' 메뉴가 숨겨지고, 실시간 서버가 30초 안에 새 입장을 막습니다. 이미 들어와 있는 사람은 나갈 때까지 그대로입니다."
      actions={
        enabled !== null && (
          <div className="flex items-center">
            <span className="text-sm">{enabled ? '켜짐' : '꺼짐'}</span>
            <Toggle
              checked={enabled}
              disabled={busyKey !== null}
              label={enabled ? '주식 기도원 끄기' : '주식 기도원 켜기'}
              onChange={(next) => (next ? setEnabled(true) : setConfirmOff(true))}
            />
          </div>
        )
      }
    >
      <div className="px-4 py-3 space-y-2">
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        {confirmOff && (
          <div role="group" aria-label="주식 기도원을 끌까요?" className="flex flex-wrap items-center gap-2 p-3 rounded-md border border-hairline bg-surface-soft">
            <p className="text-sm flex-1 min-w-[12rem]">주식 기도원을 끌까요? 메뉴가 숨겨지고 새로 들어올 수 없게 됩니다.</p>
            <button type="button" className={BTN_DANGER} onClick={() => setEnabled(false)}>
              끄기
            </button>
            <button type="button" className={BTN_SECONDARY} onClick={() => setConfirmOff(false)}>
              취소
            </button>
          </div>
        )}
        {data && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-medium">채팅</p>
              <p className="text-[11px] text-muted">같은 관 사람끼리 자유 채팅 (저장 없음, 줄마다 말한 사람의 구역 표시). 끄면 30초 안에 채팅만 막히고 입장·외치기는 그대로입니다.</p>
            </div>
            <div className="flex items-center">
              <span className="text-sm">{data.chat ? '켜짐' : '꺼짐'}</span>
              <Toggle checked={data.chat} disabled={busyKey !== null} label={data.chat ? '기도원 채팅 끄기' : '기도원 채팅 켜기'} onChange={(next) => setChat(next)} />
            </div>
          </div>
        )}
        {data && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-medium">봇</p>
              <p className="text-[11px] text-muted">1관에 봇 15~20명(새벽 15, 국장·미장 20, 그 밖 17)이 역할을 하나씩 맡아 움직입니다: 108배, 영차 응원, 팻말, 롱/숏, 산책. 정원과 현재 인원에 들고, 관이 차면 봇이 자리를 내줍니다. 기도원이 꺼져 있으면 돌지 않습니다.</p>
            </div>
            <div className="flex items-center">
              <span className="text-sm">{data.bots ? '켜짐' : '꺼짐'}</span>
              <Toggle checked={data.bots} disabled={busyKey !== null} label={data.bots ? '기도원 봇 끄기' : '기도원 봇 켜기'} onChange={(next) => setBots(next)} />
            </div>
          </div>
        )}
        <FeedbackLine feedback={feedback} />
      </div>
    </SectionCard>
  );
};
