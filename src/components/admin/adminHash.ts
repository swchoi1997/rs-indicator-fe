// 관리자 화면 주소(#) 해석 (순수 함수, tests/admin-collection-screen.test.ts)
// 예전 '수집 대상'(#targets/...)과 '배치 관리'(#batch/...) 링크는 합친 '데이터 수집'(#collect/...)으로 이어 줌
export type AdminSection = 'stats' | 'custom' | 'menu' | 'collect' | 'notice' | 'vote';
export type CollectionTab = 'status' | 'runs';

export interface AdminLocation {
  section: AdminSection;
  focus: string | null;
  tab: CollectionTab;
}

export function resolveAdminHash(rawHash: string): AdminLocation {
  const raw = rawHash.replace(/^#/, '');
  const slash = raw.indexOf('/');
  const head = slash >= 0 ? raw.slice(0, slash) : raw;
  let rest: string | null = null;
  if (slash >= 0) {
    try {
      rest = decodeURIComponent(raw.slice(slash + 1)) || null;
    } catch {
      rest = null;
    }
  }
  const at = (section: AdminSection, focus: string | null = null, tab: CollectionTab = 'status'): AdminLocation => ({ section, focus, tab });

  switch (head) {
    case 'stats':
      return at('stats');
    case 'menu':
      return at('menu', rest);
    case 'notice':
      return at('notice');
    case 'vote':
      return at('vote');
    case 'collect':
      return rest === 'runs' ? at('collect', null, 'runs') : at('collect', rest);
    case 'targets':
      return at('collect', rest);
    case 'batch':
      return at('collect', rest ? `job:${rest}` : null);
    default:
      return at('custom');
  }
}
