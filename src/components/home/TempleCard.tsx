// 첫 페이지 "3. 주식 기도원" 카드 (TODO 081)
// 메뉴 트리에서 FUN/TEMPLE 이 켜져 있을 때만 보이고, 실시간 서버 전체 인원(2관이 열리면 '2관 운영 중')을 30초마다 갱신 (TODO 101: 세계 하나, 24시간)
import React, { useEffect, useState } from 'react';
import { ArrowRight, Users } from 'lucide-react';
import { getMenuTree, getTempleStatus } from '../../api';
import type { TempleStatus } from '../../api/types';
import { realtimeUrl, statusUrl } from '../fun/temple/templeModel';
import { isTempleMenuActive, templeCountText } from './homeModel';

const STATUS_EVERY_MS = 30_000;

interface TempleCardProps {
  onOpen: () => void;
}

export const TempleCard: React.FC<TempleCardProps> = ({ onOpen }) => {
  // 메뉴 트리를 받기 전에는 숨김 (꺼진 기도원이 잠깐 보였다 사라지지 않게)
  const [visible, setVisible] = useState(false);
  const [status, setStatus] = useState<TempleStatus | null>(null);

  useEffect(() => {
    let cancelled = false;
    getMenuTree()
      .then((tree) => {
        if (!cancelled) setVisible(isTempleMenuActive(tree));
      })
      .catch((err: unknown) => {
        // 메뉴를 못 받으면 기도원이 켜져 있는지 알 수 없으므로 카드를 숨김
        console.error('Failed to load menu tree for temple card:', err);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 인원: 카드가 보일 때만, 탭이 보일 때만 30초마다
  useEffect(() => {
    if (!visible) return;
    const ctrl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const url = statusUrl(realtimeUrl(import.meta.env.VITE_REALTIME_URL, window.location));
    const schedule = () => {
      if (!ctrl.signal.aborted) timer = setTimeout(load, STATUS_EVERY_MS);
    };
    const load = () => {
      if (document.hidden) {
        schedule();
        return;
      }
      getTempleStatus(url, ctrl.signal)
        .then((s) => {
          if (!ctrl.signal.aborted) setStatus(s);
        })
        .catch((err: unknown) => {
          if (ctrl.signal.aborted) return;
          // 인원 줄만 빼고 카드는 그대로
          console.error('기도원 인원을 불러오지 못했습니다:', err);
          setStatus(null);
        })
        .finally(schedule);
    };
    load();
    return () => {
      ctrl.abort();
      if (timer) clearTimeout(timer);
    };
  }, [visible]);

  if (!visible) return null;
  const countText = templeCountText(status);

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group lg:col-span-2 w-full text-left rounded-panel block-coral p-6 sm:p-8 border border-hairline shadow-flat hover:border-black/30 dark:hover:border-white/30 transition-all duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-black dark:focus-visible:ring-white"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-5">
        <div className="space-y-1.5 sm:space-y-2 min-w-0">
          <span className="font-mono text-xs text-muted font-medium">Fun Path 03</span>
          <h2 className="text-2xl sm:text-3xl font-display font-medium tracking-tight text-ink">3. 주식 기도원</h2>
          <p className="text-sm text-muted leading-relaxed">큰 사원 하나에 모여 다 함께 영차! 국내관·미국관과 지표 회랑을 걸어 다녀요.</p>
          <p className="text-xs text-muted">국내관 코스피·코스닥 · 미국관 나스닥·S&amp;P500 · 24시간</p>
        </div>

        <div className="flex items-center justify-between lg:justify-end gap-3 shrink-0 pt-4 lg:pt-0 border-t border-hairline lg:border-t-0">
          {countText ? (
            <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-muted font-mono tabular-nums num">
              <Users className="w-4 h-4" aria-hidden="true" />
              {countText}
            </span>
          ) : (
            <span />
          )}
          <span className="h-[50px] px-6 rounded-pill bg-(--color-notion-blue) group-hover:bg-(--color-notion-blue-active) text-white font-sans font-medium text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-all shadow-flat group-active:scale-[0.98]">
            <span>기도원 들어가기</span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
          </span>
        </div>
      </div>
    </button>
  );
};
