import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import { defineConfig, loadEnv, runnerImport, type Plugin } from 'vite'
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

// 검색 노출 (TODO 050): 빌드 끝에 경로별 HTML(제목·설명·canonical·OG), sitemap.xml, robots.txt 를 dist 에 씀
// 내용은 src/seo/seoPages.ts (순수 함수)가 만들고, 여기서는 운영 API 에서 메뉴를 받아 넘기고 파일만 씀
// src 모듈은 runnerImport 로 빌드 시점에만 불러온다 (vite.config 의 nodenext 타입 검사에 src 를 끌어들이지 않으려고)
// 메뉴를 못 받으면 고정 목록으로 만들고 빌드는 실패시키지 않음
// Vercel 은 rewrite 보다 실제 파일을 먼저 주고 cleanUrls 로 dist/market/kospi.html 이 /market/kospi 로 바로 나감
const SEO_API_ORIGIN_DEFAULT = 'https://api.rsindicatortracker.xyz'

interface SeoPagesModule {
  buildSeoFiles: (
    template: string,
    tree: unknown[] | null,
    stocks: unknown[] | null,
    lastmod: string,
  ) => { files: { path: string; content: string }[]; pageCount: number; usedFallbackMenu: boolean }
}

async function fetchJsonArray(url: string): Promise<unknown[]> {
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) })
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  const data: unknown = await res.json()
  if (!Array.isArray(data)) throw new Error(`배열이 아님: ${url}`)
  return data
}

function seoPages(apiOrigin: string): Plugin {
  let outDir = 'dist'
  let root = process.cwd()
  return {
    name: 'seo-pages',
    apply: 'build',
    configResolved(config) {
      root = config.root
      outDir = path.resolve(config.root, config.build.outDir)
    },
    async closeBundle() {
      let tree: unknown[] | null = null
      let stocks: unknown[] | null = null
      try {
        ;[tree, stocks] = await Promise.all([
          fetchJsonArray(`${apiOrigin}/api/v1/menu/tree`),
          fetchJsonArray(`${apiOrigin}/api/v1/stocks`),
        ])
      } catch (err) {
        console.warn('[seo-pages] 메뉴를 받지 못해 고정 목록으로 페이지를 만듭니다:', err)
        tree = null
        stocks = null
      }
      const { module } = await runnerImport<SeoPagesModule>(path.join(root, 'src/seo/seoPages.ts'), {
        configFile: false,
        root,
        logLevel: 'error',
      })
      const template = await fs.readFile(path.join(outDir, 'index.html'), 'utf8')
      const lastmod = new Date().toISOString().slice(0, 10)
      const result = module.buildSeoFiles(template, tree, stocks, lastmod)
      for (const file of result.files) {
        const target = path.resolve(outDir, file.path)
        if (!target.startsWith(outDir + path.sep)) continue
        await fs.mkdir(path.dirname(target), { recursive: true })
        await fs.writeFile(target, file.content)
      }
      console.log(
        `[seo-pages] 경로별 HTML ${result.pageCount}개 + sitemap.xml + robots.txt${result.usedFallbackMenu ? ' (고정 메뉴 목록 사용)' : ''}`,
      )
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), tailwindcss(), adsenseFiles(env), seoPages(env.SEO_API_ORIGIN || SEO_API_ORIGIN_DEFAULT)],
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
        // 주식 기도원 실시간 서버 (TODO 065·066, Rust). Origin 은 그대로 넘겨 서버 허용 목록과 맞춤
        '/ws': {
          target: 'http://localhost:8001',
          ws: true,
        },
      },
    },
  }
})
