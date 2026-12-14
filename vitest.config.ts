import { mkdtempSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { defineConfig } from 'vitest/config'

/**
 * 测试绝不能碰真实的 DSH home。
 *
 * 参考：dingminhua/dsh-connect-workbuddy（MIT，Copyright (c) 2026 LaoDing）
 *   —— 同款隔离。本插件会在 `$DSH_HOME` 下写宿主心跳、vault 账号文件与账号池
 *   测量文件；污染开发者真实 profile（或被文件沙箱拦下）都会让结果失去意义。
 */
const isolatedHome = mkdtempSync(join(tmpdir(), 'dsh-connect-qoder-test-'))

/**
 * 由 home 派生的路径也必须隔离，而不只是 `DSH_HOME`。
 *
 * `HOME` / `USERPROFILE` 覆盖 `os.homedir()`（POSIX vs Windows），
 * `LOCALAPPDATA` / `APPDATA` 覆盖 Windows 分支，`XDG_CONFIG_HOME` 覆盖 Linux
 * 分支。即使在用不到它们的平台上也都设上，让同一份配置服务所有 runner ——
 * 这样「环境里恰好有什么账号」这类环境依赖的假通过，会变成真正的断言。
 */
const isolatedEnv = {
  DSH_HOME: isolatedHome,
  HOME: isolatedHome,
  USERPROFILE: isolatedHome,
  LOCALAPPDATA: join(isolatedHome, 'AppData', 'Local'),
  APPDATA: join(isolatedHome, 'AppData', 'Roaming'),
  XDG_CONFIG_HOME: join(isolatedHome, '.config'),
}

/**
 * Mirror the build-time constants `tsdown.config.ts` injects, read from the same
 * `package.json`.
 *
 * Without this the browser half would fall back to its literal default under
 * test — and a test asserting the configuration-slot keys would then happily
 * pass against a name that no longer matches the installed package, which is
 * precisely the failure mode this guards (the card rendered nothing because its
 * slots were keyed by the old unscoped name).
 */
const PACKAGE = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as { name: string, version: string }

/**
 * 宿主 slot 核心的**真实实现**，路径在配置期解析。
 *
 * 0.3.0-rc.1 把 `@deepseek-ai/dsh-client-ui-slots` 改成了 immediately 动态包：
 * 包根（`lib/index.js`）只剩一个空 `apply`，`lib/client.js` 是浏览器产物
 * （`window.__ModuleLoader__.load(...)` 的壳，Node 里没有任何导出）。能在 Node
 * 里实例化的只有包内源码 `src/client/index.ts` —— 也就是打成 `lib/client.js` 之前
 * 的那份纯 TS 核心（包内 `src/index.js` 只是那个空 Host 入口的源码）。
 *
 * 为什么需要 alias 而不是直接在用例里 import 那个子路径：`./src/*` 这层 export
 * map 的目标带 `.ts` 后缀，Vite 的解析器按 Node 的规则判它「不存在」，于是
 * `Failed to resolve import`。别名把同一个文件按路径交给 Vite，别名之后再
 * `server.deps.inline` 保证它被当成源码转换而不是 externals。
 */
const SLOTS_CORE_SPECIFIER = '@deepseek-ai/dsh-client-ui-slots/src/client/index.ts'
const slotsCorePath = join(
  dirname(createRequire(import.meta.url).resolve('@deepseek-ai/dsh-client-ui-slots/package.json')),
  'src',
  'client',
  'index.ts',
)

export default defineConfig({
  resolve: {
    alias: { [SLOTS_CORE_SPECIFIER]: slotsCorePath },
  },
  define: {
    __DSH_QODER_VERSION__: JSON.stringify(PACKAGE.version),
    __DSH_QODER_PACKAGE_NAME__: JSON.stringify(PACKAGE.name),
  },
  test: {
    setupFiles: ['./tests/setup-per-file-home.ts'],
    // 宿主源码在 node_modules 里，默认会被 externals 交给 Node 原生 import ——
    // 那里没有 `.ts` 加载器，所以必须 inline 进 Vite 的转换管线。
    server: { deps: { inline: [slotsCorePath] } },
    // `.tsx` entries are component tests that mount the real QoderCard under
    // jsdom (see tests/card-render.spec.tsx). They opt into the DOM via a
    // `@vitest-environment jsdom` docblock so every other file stays on the
    // plain node environment — jsdom is a dev-only dependency and must never
    // leak a `window` into tests that assert host-side behaviour.
    include: ['tests/**/*.spec.ts', 'tests/**/*.spec.tsx'],
    environment: 'node',
    env: isolatedEnv,
    // Windows runner 冷启动 PowerShell 很慢（host-heartbeat 的
    // `processStartTimeMs` 在 Windows 上会 shell out），给心跳测试留足余量；
    // macOS/Linux 上每个用例仍远快于 1 秒。
    testTimeout: 30_000,
  },
})
