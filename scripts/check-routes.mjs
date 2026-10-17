/**
 * 라우터 점검.
 * UT 빌드의 smoke.js 가 하던 "죽은 화면 없는지" 검사를 대신한다.
 *
 *  1. router.tsx 가 import 하는 페이지 파일이 전부 존재하는가
 *  2. 모든 페이지 파일이 라우터에 연결돼 있는가 (고아 화면 찾기)
 *  3. 코드 안의 navigate('/...') 경로가 라우트 표에 있는가
 *
 *   node scripts/check-routes.mjs
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'src');
const router = readFileSync(join(src, 'router.tsx'), 'utf8');

const problems = [];

/* 1. import 한 페이지 파일이 실제로 있는지 */
const imports = [...router.matchAll(/from '(\.\/pages\/[^']+)'/g)].map((m) => m[1]);
for (const rel of imports) {
  const path = join(src, `${rel.slice(2)}.tsx`);
  if (!existsSync(path)) problems.push(`라우터가 없는 파일을 import 함: ${rel}`);
}

/* 2. pages 아래 파일이 전부 연결돼 있는지 */
const pageFiles = [];
for (const role of ['landlord', 'tenant']) {
  const dir = join(src, 'pages', role);
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir)) {
    if (f.endsWith('.tsx')) pageFiles.push(`./pages/${role}/${f.replace(/\.tsx$/, '')}`);
  }
}
/* RoomFromPhoto 는 RoomDrawPage 안에서만 쓰이는 하위 화면, RoomChoiceArt 는 RoomChoice 카드 그림이라 라우트가 없다 */
const notRouted = new Set(['./pages/landlord/RoomFromPhoto', './pages/landlord/RoomChoiceArt']);
for (const p of pageFiles) {
  if (!imports.includes(p) && !notRouted.has(p)) problems.push(`라우터에 연결되지 않은 화면: ${p}`);
}

/* 3. 라우트 경로 표 만들기 */
const routes = new Set();
const addRoute = (base, path) => {
  if (path === undefined) return;
  routes.add(`${base}/${path}`.replace(/\/+/g, '/').replace(/\/$/, '') || '/');
};
for (const m of router.matchAll(/path: '([^']*)'/g)) {
  const p = m[1];
  if (p.startsWith('/')) addRoute('', p);
  else {
    addRoute('/landlord', p);
    addRoute('/tenant', p);
  }
}
routes.add('/landlord');
routes.add('/tenant');

const matches = (target) => {
  for (const r of routes) {
    const rx = new RegExp(`^${r.replace(/:[^/]+/g, '[^/]+')}$`);
    if (rx.test(target)) return true;
  }
  return false;
};

/* 4. 코드 안의 navigate 경로 확인 */
const walk = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) walk(p);
    else if (/\.tsx?$/.test(entry.name)) files.push(p);
  }
};
const files = [];
walk(src);

let navCount = 0;
for (const file of files) {
  const code = readFileSync(file, 'utf8');
  for (const m of code.matchAll(/navigate\(\s*[`']([^`'$]+)[`']/g)) {
    const target = m[1].split('?')[0].replace(/\/$/, '');
    if (!target.startsWith('/')) continue;
    navCount += 1;
    if (!matches(target)) {
      problems.push(`${file.replace(root, '.')}: 라우트에 없는 경로로 이동 → ${target}`);
    }
  }
}

/* routes 는 상대 경로를 두 역할 접두사에 모두 붙여 만든 "허용 패턴" 집합이라
   실제 라우트 수보다 많다. 경로 오타를 잡는 게 목적이므로 이대로 둔다. */
console.log(
  `화면 파일 ${pageFiles.length}개 · navigate 호출 ${navCount}개 · 허용 경로 패턴 ${routes.size}개`,
);

if (problems.length) {
  console.error(`\n문제 ${problems.length}건:`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log('문제 없음');
