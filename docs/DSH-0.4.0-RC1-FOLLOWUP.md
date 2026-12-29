# DSH 0.4.0-rc.1 升级跟进 —— dsh-connect-qoder

> 调研与修复日期：2026-12-29
> 宿主：DSH Desktop **`0.4.0-rc.1`**（`cordis 4.3.0`、`schemastery 3.21.0`、`pi-ai 1.11.0`；
> `@deepseek-ai/dsh-llm-pi-ai` 的依赖声明为 `@earendil-works/pi-ai ^1.11.0`）
> 插件：`@dmh2002/dsh-connect-qoder` **1.28.2-fork.4 → 1.28.2-fork.5**（本轮**不改运行时代码**）
> 上一轮：[`DSH-0.3.0-RC1-FOLLOWUP.md`](DSH-0.3.0-RC1-FOLLOWUP.md)

---

## 零、结论摘要

**结论：只需要换线，不需要改适配器代码。** 宿主从 0.3.x 跳到 0.4.0-rc.1 后，插件在配置里仍然
`enabled: true`，但 `engines.dsh` 的每个分支上界都是 `<0.4.0-0`，被宿主兼容门禁判
`incompatible-version`，整个 bundle 在启动时被跳过 —— 设置页、积分读数和模型一起消失。这与 0.3.0
升级时的现场同形。

| 层 | 结论 | 所需动作 |
|---|---|---|
| 兼容门禁 | 🔴 `engines.dsh` 与 13 条 `dsh-*` peer 全部止于 `<0.4.0-0` | **追加第六支 `>=0.4.0-rc.1 <0.5.0-0`**（已做） |
| `ResolvedPiAiProviderProfile` | 🟢 字段未变（仍有 `requestImageBudgetCount`、`maxRequestImageBytes`、`maxImageBytes?`） | 无 |
| LLM 类型映射入口（0.4.0-alpha.3） | 🟢 只影响声明 `MessageSourceMap` 等映射的插件；本插件没有 `declare module '@deepseek-ai/dsh-llm'` | 无 |
| timer / event options / jobs / workspace（0.4.0-alpha.1/2） | 🟢 本插件没有注入 timer、没有布尔 `prepend` 监听、不使用 jobs / workspace | 无 |
| pi-ai 1.11.0 目录变化 | 🟢 本插件使用自己的 Qoder 模型目录，不引用 pi-ai 内置聊天条目 | 只升版本（已做） |
| 客户端 slots / settings（0.4.0-rc.1） | 🟢 `settings.section` 与 `/client` 类型入口沿用；实机注册成功 | 无 |

---

## 一、第一个现场：插件再次被静默跳过

`plugin_manager list_bundles` 给出：

```
version: 1.28.2-fork.4
error: { code: "incompatible-version",
         incompatible: [{ runtimeVersion: "0.4.0-rc.1",
           requirements: { "engines.dsh":
             ">=0.1.7-rc.1 <0.2.0-0 || >=0.2.0-rc.1 <0.4.0-0 || >=0.2.1-rc.1 <0.4.0-0 || >=0.2.2-rc.1 <0.4.0-0 || >=0.3.0-rc.1 <0.4.0-0" } }] }
```

修法：在 `engines.dsh` 与全部 `dsh-*` peer / dev 范围的末尾追加
`|| >=0.4.0-rc.1 <0.5.0-0`，旧分支原样保留。下界用运行时的精确版本 `0.4.0-rc.1`（带预发布后缀），
上界仍带 `-0`。原因与 0.3.0 一轮相同（见上一轮文档 §一）：npm / pnpm 标准语义下预发布版本只有在其
`major.minor.patch` 元组上存在带预发布标签的比较符才会被放行；宿主门禁的
`includePrerelease: true` 则让第六支覆盖整条 0.4.x 线，同时仍挡住 `0.5.0-rc.1`。
`tests/dsh-line.spec.ts` 同步更新：放行 `0.4.0-rc.1`、排除 `0.4.0-alpha.1/2/3`、上界拦截
`0.5.0-rc.1`，并钉住 `engines.dsh` 与 peer / dev 逐字相同。

### 1.1 只改清单不会立刻挂载

升级时宿主已经启动，被拒的组合行不在当前 composition 里，所以改完 `package.json` 并重建后，
`list_bundles` 里 `error` 消失、版本变成 `1.28.2-fork.5`，但 `list_plugins` 里仍没有
`include:dsh-connect-qoder`。用 `plugin_manager set_bundle` 先 `false` 再 `true`（应用后
`application: applied`），这一行才重新进入 composition。下一次宿主启动会按正常流程加载。

---

## 二、升级指南逐项核对（0.3.0-rc.1 → 0.4.0-alpha.3）

安装的 `docs/upgrade-guide/README.md` 索引最后一个目录是 `v0.4.0-alpha.3`；没有单独的
`v0.4.0-rc.1` 指南。逐项读了与插件源码相关的条目，其余条目按「插件不接触该 surface」跳过：

| 指南 | 受影响面 | 本插件 |
|---|---|---|
| `v0.4.0-alpha.3/llm-type-map-declarations` | 向 `@deepseek-ai/dsh-llm/types` 合并 `MessageSourceMap` 等声明 | 未声明任何 LLM 映射表 → 跳过 |
| `v0.4.0-alpha.2/agent-loop-create` | `ctx.agentLoop.create()` → `ctx.agents.create()` | 未创建 agent → 跳过 |
| `v0.4.0-alpha.2/cordis-std-timer` | timer 服务键改为 `std:timer` | 未注入 timer → 跳过 |
| `v0.4.0-alpha.2/conversation-scroll-marks`、`transcript-width-variables` | Chat 正文散射与滚动标记 | 插件不渲染 Chat transcript 内容，也不设置滚动标记 → 跳过 |
| `v0.4.0-alpha.2/workspace-files`、`explicit-hostid-workspace-files`、`session-search-*`、`workspace-session-stop-session-ids` | Workspace / session 搜索与停止接口 | 未调用 → 跳过 |
| `v0.4.0-alpha.1/cordis-associate-colon` | 关联服务键 `:` 替代 `.` | Web 路由只从 `ctx.webServer.register` 注册，没有关联服务键 → 跳过 |
| `v0.4.0-alpha.1/cordis-event-options` | `ctx.on()` 不再接受布尔 `prepend` | 未使用布尔监听参数 → 跳过 |
| `v0.4.0-alpha.1/auxiliary-models`、`compaction-*`、`job-registry-detach`、`agent-carrier`、`subagent-*`、`workspace-environment`、`workspace-identity-by-id`、`pi-ai-1-11-model-catalog` | 辅助模型、压缩、任务、工作区等 | 均未使用；Qoder 目录独立于 pi-ai 内置目录 → 跳过 |
| `v0.3.0-rc.4/*`、`v0.3.0-rc.3/*`、`v0.3.0-rc.2/*` | agent 工厂、`agent/request-finish`、持久化、exec-host、会话历史等 | 插件不监听 `agent/request-error`，不实现 agent 工厂或持久化后端，不使用目录读取入口 → 跳过 |
| `v0.3.0-rc.1/cua-bundle-retired` | CUA 组合包退役 | 未使用 → 跳过 |

结论：运行时代码零改动，`tsc -p tsconfig.json` 与 `tsc -p tsconfig.client.json` 对着 0.4.0-rc.1
的声明均为 0 错误；这本身也说明 0.4 的 `PiAiAdapter` / `ResolvedPiAiProviderProfile` / attachment
接口与本插件用法仍然兼容。

---

## 三、依赖线

宿主 asar 内实测：

| 包 | 0.3.0-rc.1 → 0.4.0-rc.1 |
|---|---|
| `@deepseek-ai/dsh-*` | `0.4.0-rc.1` |
| `@deepseek-ai/cordis` | `4.2.0 → 4.3.0` |
| `@deepseek-ai/schemastery` | `3.20.0 → 3.21.0` |
| `@earendil-works/pi-ai` | `1.10.0 → 1.11.0`（`dsh-llm-pi-ai` 依赖 `^1.11.0`） |

处理：

- `pnpm-workspace.yaml` 的 overrides 全部改到 `0.4.0-rc.1`、`cordis 4.3.0`、`schemastery 3.21.0`、
  `pi-ai 1.11.0`。`@deepseek-ai/dsh-client-store` 不在宿主 asar 里（仅 typecheck 用的类型包），
  npm 上 `0.4.0-rc.1` 存在并随 overrides 装上。
- `@earendil-works/pi-ai` 的 peer / dev 范围保持
  `>=0.85.0 <0.88.0 || >=1.0.0 <2.0.0`：宿主 1.11.0 落在 1.x 线内，不需要改范围。
- `pnpm-lock.yaml` 随安装更新（`corepack pnpm install --no-frozen-lockfile`）。

---

## 四、测试与真机验证

- `pnpm run typecheck`：0 错误。
- `vitest run`：1619 通过 / 17 跳过 / 1 失败；唯一失败是
  `tests/device-risk.spec.ts` 的「国际版直连回退路径也带齐三个 machine 头」（期望 2 次请求、
  实到 4 次），与上一轮 §六.1 记录的本机既有失败一致，与本轮无关。
- `pnpm run build` / `tsdown`：通过（`lib/client.js` 503.87 kB、`lib/index.js` 300.03 kB）。
- 真机（DSH Desktop 0.4.0-rc.1）：
  - `plugin_manager list_bundles`：本插件 `error` 字段消失，`version: 1.28.2-fork.5`，
    `rows` 含 `dsh-connect-qoder`；
  - 关 → 开 bundle 后 `list_plugins`：`include:dsh-connect-qoder`，
    `moduleName: "@dmh2002/dsh-connect-qoder"`，`fiberPhase: "active"`；
  - `cordis_inspect` Host `Config.listConfigs`（按包名）：`status: "schema"`；
  - `cordis_inspect` Client `Slots.listSubTree(root: "settings.section")`：
    `occupants` 中有 `{ registrant: "dsh-connect-qoder-client", id: "dsh-connect-qoder", order: 30, active: true }`；
  - `~/.dsh/.qoder-host-heartbeat.json`：`pluginVersion: "1.28.2-fork.5"`，时间戳与热启用时刻一致；
  - `node lib/bin.js doctor --json`：`piAi: { generation: "modern", version: "1.11.0" }`，心跳文件存在。

未对真实 Qoder 上游发起推理请求：需要用户的账号凭据，且本轮没有改动运行时代码；端到端模型请求留待用户下一次正常使用时验证。

---

## 五、已知与遗留

1. 本机 `tests/device-risk.spec.ts` 的国际版直连回退失败与上一轮相同（环境依赖，非本轮引入）。
2. 上游 `bokutake/dsh-connect-qoder` 最新 `v1.30.0`（`cd12a9b`）新增「可选 Qoder 系统身份中和」，
   但它的宿主范围仍只到 0.3 线，不含 0.4 兼容修复；本轮没有合并该功能。
3. 本轮未改运行时代码，因此 0.2.x / 0.3.x 旧宿主线的行为不变；`ResolvedPiAiProviderProfile` 同时保留
   `requestImageMaxBytes`（0.2.x）与 `requestImageBudgetCount: 15`（0.3.x / 0.4.x）两个字段的策略继续有效。
