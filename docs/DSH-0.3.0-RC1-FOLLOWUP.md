# DSH 0.3.0-rc.1 升级跟进 —— dsh-connect-qoder

> 调研与修复日期：2026-12-14
> 宿主：DSH Desktop **`0.3.0-rc.1`**（`app.asar` 内 392 个 `@deepseek-ai/*` 包全部为
> `0.3.0-rc.1`，另有 `@deepseek-ai/cordis@4.2.0`、`@deepseek-ai/schemastery@3.20.0`）
> 插件：`@dmh2002/dsh-connect-qoder` **1.28.2-fork.1 → 1.28.2-fork.2**（本轮**改运行时代码**）
> 上一轮：[`docs/DSH-0.2.2-RC5-FOLLOWUP.md`](DSH-0.2.2-RC5-FOLLOWUP.md)

---

## 零、结论摘要

**结论：必须改。** 这一轮不是补丁，是**换线**：宿主从 `0.2.2` 跳到 `0.3.0`，插件在升级当天
就被兼容门禁判 `incompatible-version` 并**静默停用** —— 设置页、积分读数、模型徽标一起消失，
而宿主只往 stderr 打一行警告。

| 层 | 结论 | 所需动作 |
|---|---|---|
| 兼容门禁 | 🔴 没有 `engines.dsh`，13 条 `dsh-*` peer 全止于 `<0.3.0-0`；宿主门禁（`includePrerelease: true`）对 `0.3.0-rc.1` 判 false | **开第五支 + 补 `engines.dsh`**（已做） |
| `dsh-client-ui-settings-plugins` | 🔴 **整包被删**（asar 与 npm 都没有 `0.3.0-rc.1`），插件页改由 `dsh-client-ui-plugin-manager` 承担；本插件的 `/client` 类型导入与 `dsh.client.inject` 都指着它 | **删两处引用**（已做） |
| `dsh-client-ui-slots` | 🟡 改为 `immediately: true` 动态包：包根在 Node 里是空 Host 入口，`/client` 是浏览器产物（`window.__ModuleLoader__.load` 壳）；`SlotCore` 只能从**包内源码** `src/client/index.ts` 拿到 | 用例改源码入口 + vitest alias（已做） |
| `ResolvedPiAiProviderProfile` | 🔴 `requestImageMaxBytes` → **`maxImageBytes`**；新增**必填** `requestImageBudgetCount` | 改字段 + 按算术取名（已做） |
| React 18 → 19 | 🟡 客户端从模块表拿到 React 19；插件 peer 原写死 `^18.2.0` | peer 加 `^19.0.0`（已做）；dev 依赖仍为 18，见「遗留」 |
| 其余接口 | 🟢 `settings.section` / `settings.section.icon` / `configForms` / `settings` Remote / `pluginNavigation.openBundle` / `slot-core` 的 register·inject·entries 全部沿用 | 无 |
| pi-ai | 🟢 宿主 `dsh-llm-pi-ai` 声明 `^1.9.0`，落在插件 peer `>=1.0.0 <2.0.0` 内；开发树钉 `1.10.0` | 只升版本（已做） |

---

## 一、第一个现场：插件被静默停用

升级后桌面端「插件 → 已安装」里，本插件那一行多出一行红字：

> **已安装，与当前 dsh 不兼容**

`plugin_manager` 的 `list_bundles` 给出结构化的拒绝原因（`error.code = incompatible-version`），
外加上 13 条未满足的 peer 范围，全部长这样：

```
>=0.1.7-rc.1 <0.2.0-0 || >=0.2.0-rc.1 <0.3.0-0 || >=0.2.1-rc.1 <0.3.0-0 || >=0.2.2-rc.1 <0.3.0-0
```

### 1.1 判定机制（读 `dsh-app-boot` 源码确认，不是猜的）

`@deepseek-ai/dsh-app-boot` 的 `src/plugin-compatibility.ts`：

```ts
function satisfies(runtimeVersion, range) {
  return range.trim() !== '' && semver.satisfies(runtimeVersion, range, { includePrerelease: true })
}

function unmetRequirements(fields, runtimeVersion) {
  const engines = Object.hasOwn(fields, 'engines') ? fields.engines : {}
  if (Object.hasOwn(engines, 'dsh')) {               // ← 有 engines.dsh 就**只看它**
    return satisfies(runtimeVersion, engines.dsh) ? {} : { 'engines.dsh': engines.dsh }
  }
  // 否则逐条检查 @deepseek-ai/dsh 与 @deepseek-ai/dsh-*
}
```

所以：

- 本插件当时**没有** `engines.dsh`，门禁走 peer 分支，13 条 `dsh-*` **全部**判 false；
- `includePrerelease: true` 只让预发布参与比较，**不会**把 `0.3.0-rc.1` 抬过 `<0.3.0-0` 这条上界；
- 拒绝的后果不是报错弹窗，而是**这一行不加载**（组合被跳过），用户看到的就是「插件还在列表里、
  但设置页和模型都没了」。

### 1.2 修法：开第五支，并补 `engines.dsh`

```
>=0.1.7-rc.1   <0.2.0-0
|| >=0.2.0-rc.1 <0.4.0-0
|| >=0.2.1-rc.1 <0.4.0-0
|| >=0.2.2-rc.1 <0.4.0-0
|| >=0.3.0-rc.1 <0.4.0-0      ← 新增（0.3.0 元组必须自带预发布比较符，npm 标准语义才放行）
```

`engines.dsh` 与 peer **同一条字符串**：门禁只看 `engines.dsh`，而 npm / pnpm 安装解析只看 peer，
两处口径必须完全一致，否则「装得上 / 加载时被拒」会再次分叉。`tests/dsh-line.spec.ts` 现在同时钉住这两件事。

上界从 `<0.3.0-0` 抬到 `<0.4.0-0`，而不是删掉：DSH 至今只有预发布，`<0.4.0` 等于不挡任何东西
（它只挡 GA，而 GA 从来不来）。

---

## 二、第二个现场：0.3.0 删掉了 `dsh-client-ui-settings-plugins`

`app.asar` 的 `node_modules` 里按包名逐个核对（392 个包），**没有**这个包；npm 上
`@deepseek-ai/dsh-client-ui-settings-plugins@0.3.0-rc.1` 也是 404。设置 → 插件那一页在 0.3.0 里
由 `@deepseek-ai/dsh-client-ui-plugin-manager`（独立「插件」页）+ `settings.section.view` Factory
承担。

本插件与它有两处接触，**都是声明性的**，运行时本来就没用到：

1. `src/client/index.tsx` 的 `import type {} from '@deepseek-ai/dsh-client-ui-settings-plugins/client'`
   —— 只为拉 SlotMap 增强。0.3.0 起这些类型在 `@deepseek-ai/dsh-client-ui-settings/client` 与
   `@deepseek-ai/dsh-client-ui-slots/client` 里；
2. `package.json` 的 `dsh.client.inject` 里那一项 —— 注入图里指向一个不存在的行。
   `dsh-client-modules` 对不存在的依赖是**静默跳过**（`graphRows.get(name)` 为 undefined 就 continue），
   所以它不是崩溃点，但留着等于让每次启动都携带一条指向虚空的边。

处理：删掉第 1 处，第 2 处从 `inject` 里移除；`package.json` 的 peer / dev 声明一并删。
配置入口仍是 `settings.section`（0.3.0 的契约见 `dsh-client-ui-settings/src/client/contract/slots.ts`），
`id` 仍为 `dsh-connect-qoder`、`order: 30`，导航位置不变。

### 2.1 顺手的类型入口迁移

0.3.0 把 `dsh-client-ui-slots` 的 SlotMap 增强落点改到了 `/client` 子路径，所以：

```ts
// 旧
import type {} from '@deepseek-ai/dsh-client-ui-slots'
declare module '@deepseek-ai/dsh-client-ui-slots' { interface LocaleNamespaceMap { ... } }

// 新
import type {} from '@deepseek-ai/dsh-client-ui-slots/client'
declare module '@deepseek-ai/dsh-client-ui-slots/client' { interface LocaleNamespaceMap { ... } }
```

`LocaleNamespaceMap` 本身还在（`ui-slots/src/client/index.ts`），只是入口换成了带 `/client` 的那个。

---

## 三、第三个现场：`ResolvedPiAiProviderProfile` 换了一个字段、加了一个必填

本插件**手工拼装** `ResolvedPiAiProviderProfile`（不走宿主的 `resolveProfile`），所以宿主的默认值
一律不会替我们跑。0.3.0 在这张表上做了两件事，漏掉都是**静默**的：

| 0.2.2-rc.5 | 0.3.0-rc.1 | 漏掉会怎样 |
|---|---|---|
| `requestImageMaxBytes: number`（必填） | 改名 **`maxImageBytes?: number`**（原始编码字节，可选） | 旧键不再被读；宿主回落到 1 MiB 兜底。因为对象是 `...spread` 拼的，TypeScript **不会**报多余属性 |
| —— | 新增 **`requestImageBudgetCount: number`**（必填） | 类型检查当场报错（这次正是它把问题暴露出来的）；若绕过，`floor(maxRequestImageBytes / count / 4) * 3` 拿不到数 |

`requestImageBudgetCount` 是「把聚合预算切成单图份额」的除数。**取 15 不是抄宿主默认的 20**，
而是按本插件自己的两个数算出来的：

```
20 MiB base64  → 20,971,520 / 4 * 3 = 15,728,640 原始字节
15,728,640 / 1,048,576（我们的单图上限）= 15.0
```

取 15 时 `floor(20,971,520 / 15 / 4) * 3 = 1,048,575`，比 1,048,576 少一个字节，于是
`min(份额, 上限)` 仍钉在 ~1 MiB —— **与 0.2.2 的行为一致**。若照抄宿主默认 20，单图份额会掉到
786,432 原始字节（1 MiB base64），等于悄悄把所有图压到原来的 75%。

> **后续修订（1.28.2-fork.4 / 上游 1eef64c）**：上面「改名 `maxImageBytes`」只对 0.3.x 成立。
> 0.2.1-rc.1 / 0.2.2-rc.x 只读 `requestImageMaxBytes`，本插件又手工拼装 profile、没有默认值兜底，
> 删掉旧字段会让 0.2.x 上每条带图请求直接报 `INVALID_ATTACHMENT_REF`。最终 `REQUEST_IMAGE_BUDGETS`
> **同时保留** `requestImageMaxBytes: 1_048_576`（供 0.2.x）与 `requestImageBudgetCount: 15`（供 0.3.x），
> 不再声明 `maxImageBytes`（0.3.x 缺省回落到内置 1 MiB）。两个宿主各读各的字段，并存无副作用。

---

## 四、第四个现场：测试拿不到 `SlotCore` 了

`tests/model-label-*.spec.tsx` 用**宿主的真 `SlotCore`** 声明槽再跑注册计划（single / keyed 两种
契约的差异必须由宿主来定，不能由用例自己编）。0.3.0 之后这条路断了：

| 入口 | 0.3.0 里的形态 | Node 里能 import 吗 |
|---|---|---|
| 包根 `@deepseek-ai/dsh-client-ui-slots` | `lib/index.js` 只 export 一个空 `apply` | ✅ 但没有 `SlotCore` |
| `/client` | `lib/client.js` 是 `window.__ModuleLoader__.load({...})` 的壳 | ❌ 没有任何导出 |
| `/src/client/index.ts` | 打成本包之前的纯 TS 核心 | ✅ 且是同一份实现 |

所以用例改从 `@deepseek-ai/dsh-client-ui-slots/src/client/index.ts` 取，另加两处配置：

- `vitest.config.ts`：`resolve.alias` 把该 specifier 指到**解析后的绝对路径**，再 `server.deps.inline`
  把宿主源码纳入 Vite 转换管线。原因：`./src/*` 这层 export map 的目标带 `.ts`，Vite 的解析器按
  Node 规则判它「不存在」，直接 import 会报 `Failed to resolve import`。
- `devDependencies` 增加 `@deepseek-ai/dsh-client-store@0.3.0-rc.1`（仅 typecheck 需要）：
  上述源码的类型依赖是它。运行时**不加载**，宿主 asar 里也不含它（纯类型包）。

---

## 五、逐项实测与验证

### 5.1 环境（asar 内实测）

| 包 | 版本 |
|---|---|
| `@deepseek-ai/dsh` 及全部 `dsh-*` | `0.3.0-rc.1`（392 个 `@deepseek-ai/*`，逐个核对） |
| `@deepseek-ai/cordis` | `4.2.0` |
| `@deepseek-ai/schemastery` | `3.20.0` |
| `@earendil-works/pi-ai` | 不随 asar 分发；`dsh-llm-pi-ai` 声明 `^1.9.0`，开发树钉 `1.10.0` |

### 5.2 检查项

- `tsc -p tsconfig.json` / `tsc -p tsconfig.client.json`：**0 错误**（对着 0.3.0-rc.1 的声明编译）。
- `vitest run`：**1615 通过 / 17 跳过 / 3 失败**，三例都不属于本次改动，见 §六。
- `tsdown`：`lib/client.js` 503.40 kB、`lib/index.js` 299.01 kB，构建通过。
- 真机（热启用，未重启宿主）：
  - `plugin_manager list_bundles`：本插件 `error: null`，`version: 1.28.2-fork.2`；
  - `cordis_inspect` Host `Config.listConfigs`：`include:dsh-connect-qoder` 状态 `schema`（已挂载）；
  - `cordis_inspect` Client `Slots`：`settings.section` 的 occupants 里有
    `{registrant: "dsh-connect-qoder-client", id: "dsh-connect-qoder", order: 30, active: true}`；
    `conversation.input.model.label` 里有本插件 `priority: -101` 的席位。

> 客户端那两条是**真实浏览器里**的注册（React 19 运行时），说明 `/client` 包在 0.3.0 的模块表里
> 能正常加载 `react` / `react/jsx-runtime` / `react-dom`。

---

## 六、已知与遗留

1. **`tests/device-risk.spec.ts` 的「国际版直连回退」一例在本机失败（期望 2 次请求、实到 4 次）。**
   用改动前的代码（`git stash`）复跑同样失败，**与本轮无关**：它依赖本机确实装了国际版 Qoder 组件
   才会执行到断言，CI 上没有该组件时这条会提前 return。
2. **`tests/shim.spec.ts` 两条 `TypeError: fetch failed` 只在全量并发时偶发**，单跑该文件 66/66 全绿；
   与依赖升级无关（它起本地 HTTP 服务）。
3. **React 开发依赖仍是 18。** 客户端 peer 已放宽到 `^18.2.0 || ^19.0.0`，实机也确实验证了在
   React 19 下注册成功；但 18 个 `.spec.tsx` 仍用 `react-dom/test-utils` 的 `act`（React 19 已移除，
   只在 `React.act` 上提供），所以整棵开发树迁 19 是一次独立的、机械但面很广的改动
   （16 个文件同一形态）。本轮不混进兼容修复，留作下一轮。
4. **上游 `bokutake/dsh-connect-qoder` 最新 `v1.28.3`（`8fd4ddc`）没有修这条兼容性**：`engines` 里只有
   `node`，13 条 peer 与 1.28.2 **逐字相同**。它那一版只修了「开启识图后积分读数消失」
   （`src/client/ComposerCreditsGate.tsx`，3 个文件 29 行），与本问题无关，本轮未合并。
