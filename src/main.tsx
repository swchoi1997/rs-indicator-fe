import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { SiteRoot } from './components/SiteRoot'
import { LoadingSpinner } from './components/common/LoadingSpinner'
import { PrivacyPolicy } from './components/PrivacyPolicy'
import { isAdminPath, isLegacyAdminPath } from './utils/adminPath'
import { setRobots } from './utils/documentMeta'
import { isIndexable, siteScreenOf } from './utils/siteRoute'

// 관리자 화면은 비밀 주소(ADMIN_PATH)에서만 따로 불러온다 (방문자 번들에 포함되지 않음)
// 주소는 번들에 넣지 않고 해시만 비교한다 (vite.config.ts), 예전 /admin 은 첫 화면으로
const AdminApp = lazy(() => import('./components/admin/AdminApp'))

const render = (admin: boolean) => {
  const { pathname, search } = window.location
  // 관리자 화면·지표 화면·모르는 주소는 검색엔진에 나오지 않게 (TODO 050, 133)
  setRobots(admin ? 'noindex,nofollow' : isIndexable(pathname, search) ? null : 'noindex')
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {admin ? (
        <Suspense fallback={<LoadingSpinner message="관리자 화면을 불러오는 중입니다..." />}>
          <AdminApp />
        </Suspense>
      ) : siteScreenOf(pathname, search) === 'PRIVACY' ? (
        // 개인정보 처리방침 (TODO 035)
        <PrivacyPolicy />
      ) : (
        <SiteRoot />
      )}
    </StrictMode>,
  )
}

if (isLegacyAdminPath(window.location.pathname)) {
  // 뒤로 가기에 남지 않게 replace
  window.location.replace('/')
} else {
  isAdminPath(window.location.pathname, __ADMIN_PATH_HASH__)
    .catch((err: unknown) => {
      // crypto.subtle 은 https·localhost 에서만 있음: 그 밖에서는 관리자 화면 없이 방문자 화면으로
      console.error('관리자 주소를 확인하지 못했습니다:', err)
      return false
    })
    .then(render)
}
