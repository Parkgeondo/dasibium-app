import react from '@vitejs/plugin-react'
import { codeInspectorPlugin } from 'code-inspector-plugin'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    /*
     * 개발 서버에서 Alt+Shift 를 누른 채 요소를 클릭하면 에디터에서 그 JSX 줄이 열린다.
     * 빌드(npm run build)에는 들어가지 않는다.
     */
    codeInspectorPlugin({ bundler: 'vite' }),
    react(),
  ],
  server: {
    /*
     * ut-harness(5180) 가 `/ut/` 밖 요청을 전부 이 포트로 프록시한다.
     * 포트를 고정하지 않으면 5173 이 비어 있을 때 거기로 떠서 UT 화면이 빈 채로 에러가 난다.
     */
    port: 5174,
    strictPort: true,
  },
})
