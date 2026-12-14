import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { codeInspectorPlugin } from 'code-inspector-plugin'
import { defineConfig, loadEnv, normalizePath, type Plugin } from 'vite'

const CLIP_DIR = resolve(dirname(fileURLToPath(import.meta.url)), 'src/motion/clips')

/*
 * 모션 에디터(/dev/motion-editor)의 「저장」 — 고친 카메라 클립을 src/motion/clips/<id>.json 에 쓴다.
 * 개발 서버에만 있다. 파일이 바뀌어도 화면을 새로 고치지 않게 이 폴더는 감시에서 빼고(server.watch),
 * 대신 저장할 때 그 모듈만 무효로 해서 다음에 여는 화면이 새 값을 받게 한다.
 */
function motionClipSave(): Plugin {
  return {
    name: 'motion-clip-save',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__motion/save', (req, res) => {
        const reply = (code: number, body: object) => {
          res.statusCode = code
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify(body))
        }
        if (req.method !== 'POST') return reply(405, { error: 'POST only' })
        let raw = ''
        req.on('data', (c) => (raw += c))
        req.on('end', () => {
          try {
            const clip = JSON.parse(raw)
            if (typeof clip?.id !== 'string' || !/^[a-z0-9-]+$/.test(clip.id) || !(Array.isArray(clip.keys) || Array.isArray(clip.layers))) {
              return reply(400, { error: 'bad clip' })
            }
            const file = resolve(CLIP_DIR, `${clip.id}.json`)
            mkdirSync(CLIP_DIR, { recursive: true })
            writeFileSync(file, `${JSON.stringify(clip, null, 2)}\n`, 'utf8')
            for (const m of server.moduleGraph.getModulesByFile(normalizePath(file)) ?? []) {
              server.moduleGraph.invalidateModule(m)
            }
            reply(200, { ok: true, file: `src/motion/clips/${clip.id}.json` })
          } catch (e) {
            reply(500, { error: String(e) })
          }
        })
      })
    },
  }
}

function roleHtmlTitle(mode: string): Plugin {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const title = env.VITE_APP_TITLE
  return {
    name: 'role-html-title',
    transformIndexHtml(html) {
      if (!title) return html
      return html.replace(/<title>.*?<\/title>/, `<title>${title}</title>`)
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [
    /*
     * 개발 서버에서 Shift+B 를 누른 뒤 요소를 클릭하면 에디터에서 그 JSX 줄이 열린다(2026-10-17, 예전엔 Alt+Shift 를 누른 채 클릭).
     * 이 플러그인은 Ctrl·Alt·Shift·Meta 조합만 받아서, 자체 단축키는 끄고(hotKeys: false)
     * src/devInspector.ts 가 Shift+B 로 고르기 모드를 켠다. 한 번 열면 저절로 꺼진다(autoToggle).
     * 빌드(npm run build)에는 들어가지 않는다.
     */
    codeInspectorPlugin({ bundler: 'vite', hotKeys: false, autoToggle: true }),
    react(),
    motionClipSave(),
    roleHtmlTitle(mode),
  ],
  server: {
    /*
     * ut-harness(5180) 가 `/ut/` 밖 요청을 전부 이 포트로 프록시한다.
     * 포트를 고정하지 않으면 5173 이 비어 있을 때 거기로 떠서 UT 화면이 빈 채로 에러가 난다.
     */
    port: 5174,
    strictPort: true,
    watch: { ignored: [normalizePath(CLIP_DIR) + '/**'] },
  },
}))
