import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { LoadingSpinner } from './components/common/LoadingSpinner'
import { PrivacyPolicy } from './components/PrivacyPolicy'
import { isAdminPath, isLegacyAdminPath } from './utils/adminPath'
import { parseLocation } from './utils/routePath'

// 관리자 화면은 비밀 주소(ADMIN_PATH)에서만 따로 불러온다 (방문자 번들에 포함되지 않음)
// 주소는 번들에 넣지 않고 해시만 비교한다 (vite.config.ts), 예전 /admin 은 첫 화면으로
const AdminApp = lazy(() => import('./components/admin/AdminApp'))

// 개인정보 처리방침 (TODO 035): /privacy (Vercel rewrite 로 index.html 이 서빙됨)
const isPrivacyPath = (pathname: string) => /^\/privacy\/?$/.test(pathname)

const addRobotsMeta = (content: string) => {
  const meta = document.createElement('meta')
  meta.name = 'robots'
  meta.content = content
  document.head.appendChild(meta)
}

// 알 수 없는 주소 (TODO 050): 화면은 홈으로 열리지만 그 주소는 검색엔진에 색인되지 않게
const isUnknownPath = ({ pathname, search }: Location) =>
  pathname !== '/' && !isPrivacyPath(pathname) && parseLocation(pathname, search) === null

const render = (admin: boolean) => {
  if (admin) {
    // 관리자 화면은 검색엔진에 나오지 않게
    addRobotsMeta('noindex,nofollow')
  } else if (isUnknownPath(window.location)) {
    addRobotsMeta('noindex')
  }
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {admin ? (
        <Suspense fallback={<LoadingSpinner message="관리자 화면을 불러오는 중입니다..." />}>
          <AdminApp />
        </Suspense>
      ) : isPrivacyPath(window.location.pathname) ? (
        <PrivacyPolicy />
      ) : (
        <App />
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
      // crypto.subtle 은 https·localhost 에서만 있음: 그 밖에서는 관리자 화면 없이 대시보드로
      console.error('관리자 주소를 확인하지 못했습니다:', err)
      return false
    })
    .then(render)
}
