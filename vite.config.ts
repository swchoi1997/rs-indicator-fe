import { createHash } from 'node:crypto'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'
import { adsenseMetaTag, adsTxt, type AdEnv } from './src/components/ads/adConfig.ts'

// 관리자 화면 주소: ADMIN_PATH (빌드 전용, VITE_ 접두어 없음 → 공개 번들에 값이 들어가지 않음)
// 번들에는 첫 경로 조각의 SHA-256 값만 넣고 src/utils/adminPath.ts 가 지금 주소와 비교한다
// 로컬은 .env.local, 운영은 Vercel 프로젝트 환경변수. 없으면 관리자 화면이 어디서도 열리지 않음
function adminPathHash(raw: string | undefined): string {
  const segment = (raw ?? '').split('/').find((part) => part.length > 0)
  if (!segment || segment === 'admin') {
    console.warn('[vite] ADMIN_PATH 가 비어 있거나 /admin 입니다. 관리자 화면이 열리지 않습니다 (.env.local 또는 Vercel 환경변수 확인).')
    return ''
  }
  return createHash('sha256').update(`/${segment}`).digest('hex')
}

// AdSense 신청 준비물 (TODO 035): 게시자 ID(VITE_ADSENSE_CLIENT)가 있을 때만
// index.html 에 사이트 확인 meta 태그, 빌드 결과에 ads.txt. 없으면 아무것도 넣지 않음
function adsenseFiles(env: AdEnv): Plugin {
  const meta = adsenseMetaTag(env)
  const txt = adsTxt(env)
  return {
    name: 'adsense-files',
    transformIndexHtml(html) {
      return meta ? html.replace('</head>', `    ${meta}\n  </head>`) : html
    },
    generateBundle() {
      if (txt) this.emitFile({ type: 'asset', fileName: 'ads.txt', source: txt })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), tailwindcss(), adsenseFiles(env)],
    define: {
      __ADMIN_PATH_HASH__: JSON.stringify(adminPathHash(env.ADMIN_PATH)),
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, './src'),
      },
    },
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: 'http://localhost:8000',
          changeOrigin: true,
        },
      },
    },
  }
})
