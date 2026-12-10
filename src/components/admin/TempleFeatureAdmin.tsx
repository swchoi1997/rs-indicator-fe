// 관리자 '투표' 화면 위: 주식 기도원 켜기/끄기 (TODO 065·066)
// 끄면 메뉴가 숨겨지고, 실시간 서버가 30초 안에 새 입장을 막는다 (이미 들어온 사람은 그대로)
import React, { useCallback, useState } from 'react';
import { adminGetFunFeatures, adminSetTempleFeature } from '../../api/client';
import { FeedbackLine, SectionCard, Toggle, useAdminAction, useAdminList } from './adminUi';
import { BTN_DANGER, BTN_SECONDARY } from './adminStyles';

export const TempleFeatureAdmin: React.FC<{ onUnauthorized: () => void }> = ({ onUnauthorized }) => {
  const fetcher = useCallback(async () => {
    const features = await adminGetFunFeatures();
    const temple = features.items.find((f) => f.feature_code === 'TEMPLE');
    return temple ? temple.is_enabled : true;
  }, []);
  const { data: enabled, error, reload } = useAdminList(fetcher, onUnauthorized, '주식 기도원 상태를 불러오지 못했습니다.');
  const { feedback, busyKey, run } = useAdminAction(onUnauthorized);
  const [confirmOff, setConfirmOff] = useState(false);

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

  return (
    <SectionCard
      title="주식 기도원"
      description="끄면 '주식 기도원' 메뉴가 숨겨지고, 실시간 서버가 30초 안에 새 입장을 막습니다. 이미 들어와 있는 사람은 나갈 때까지 그대로입니다."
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
        <FeedbackLine feedback={feedback} />
      </div>
    </SectionCard>
  );
};
