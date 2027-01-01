# 让其他电脑的 DSH 用 fork 版 Qoder 插件

适用对象：DSH 桌面端 + Qoder 插件 `@tutumumu777/dsh-connect-qoder`。

本仓库独立维护，源自 **bokutake/dsh-connect-qoder 1.28.2**（再上溯 dingminhua/dsh-connect-qoder）；
自 `2.0.0` 起使用独立版本号，不再跟随上游编号。
在它的 business 记账闭合、设备身份/CLI 请求指纹、节点发现三块能力之上，保留三处本机修复：

- 发往 Qoder 的 **system 消息开头**如果是 `You are an AI agent powered by DeepSeek Harness.`，
  先剥掉再发。Qoder 上游对这句做内容过滤，会回 `403 / code 10605 / RESOURCE_LIMIT /
  serviceAvailable:false`（伪装成排队限流，等 30 秒、换 PAT 都没用）。
- 会话过期自愈：`105` / `TOKEN_EXPIRE` 时重换 jobToken 重试一次，**聊天 / 积分 / 活动三条出站面都覆盖**。
- 上下文档位对齐 Qoder 客户端：从上游 `context_config` 逐模型读取 200K / 400K / 1M，默认取 1M。

当前版本：`2.1.0`（独立版本线；适配 DSH `0.4.0-rc.1`，同时保留 0.2.x / 0.3.x 宿主线声明）。

两种装法任选其一：

- **方案 A（推荐）**：从 GitHub Release 装打包好的 tgz。目标机器不需要
  Node / 构建链，只要有一个能联网的 pnpm。
- **方案 B**：克隆 fork、本地构建，profile 用 `link:` 指向它。
  本机 2026-11-23 用这种方式验证通过。

> 改之前先备份 profile 的 `package.json` 与 `pnpm-lock.yaml`。
> 只改依赖声明，不要手改 `node_modules` 里的文件（下次 install 会被覆盖）。

---

## 方案 A：装 Release 里的 tgz（推荐）

### 1. 找到桌面端 profile

| 系统 | 路径 |
| --- | --- |
| Linux / macOS | `~/.dsh/profiles/desktop` |
| Windows | `%USERPROFILE%\.dsh\profiles\desktop` |

如果桌面端用的是别的 profile，把 `desktop` 换成实际目录名；
可以用 `ls ~/.dsh/profiles/` 确认。

### 2. 备份并改依赖

Linux / macOS：

```bash
cd ~/.dsh/profiles/desktop
cp package.json "package.json.bak-fork-$(date +%Y%m%d-%H%M%S)"
cp pnpm-lock.yaml "pnpm-lock.yaml.bak-fork-$(date +%Y%m%d-%H%M%S)"
python3 - <<'PY'
import json
p = 'package.json'
d = json.load(open(p))
d['dependencies']['@tutumumu777/dsh-connect-qoder'] = (
    'https://github.com/tutumumu777/dsh-connect-qoder/releases/download/'
    'v2.1.0/tutumumu777-dsh-connect-qoder-2.1.0.tgz'
)
json.dump(d, open(p, 'w'), indent=2, ensure_ascii=False)
open(p, 'a').write('\n')
PY
```

Windows PowerShell（备份后用编辑器改，别用 heredoc）：

```powershell
cd "$env:USERPROFILE\.dsh\profiles\desktop"
Copy-Item package.json "package.json.bak-fork-$(Get-Date -Format yyyyMMdd-HHmmss)"
Copy-Item pnpm-lock.yaml "pnpm-lock.yaml.bak-fork-$(Get-Date -Format yyyyMMdd-HHmmss)"
notepad package.json
```

把 `"dependencies"` 里这一行：

```json
"@tutumumu777/dsh-connect-qoder": "1.27.1"
```

改成：

```json
"@tutumumu777/dsh-connect-qoder": "https://github.com/tutumumu777/dsh-connect-qoder/releases/download/v2.1.0/tutumumu777-dsh-connect-qoder-2.1.0.tgz"
```

不要动 `dsh.profile.bundles` 里的条目——它按包名加载，URL 依赖同样生效。

### 3. 在 profile 目录里安装

有系统 pnpm 11 就直接：

```bash
pnpm install
```

没有 pnpm 时，Linux / macOS 优先用 DSH 自带的 runtime：

```bash
NODE=$(ls -d ~/.dsh/dsh-runtimes/*/dependencies/node/bin/node 2>/dev/null | head -1)
PNPM=$(ls -d ~/.dsh/dsh-runtimes/*/dependencies/pnpm/bin/pnpm.cjs 2>/dev/null | head -1)
"$NODE" "$PNPM" install
```

Windows 没有 pnpm 时，先 `corepack enable`，再
`corepack prepare pnpm@11 --activate`（需要本机有 Node），然后 `pnpm install`。

### 4. 校验装的是 fork

Linux / macOS：

```bash
ls ~/.dsh/profiles/desktop/node_modules/@tutumumu777/dsh-connect-qoder/lib/index.js
grep -c stripHarnessIdentityOpener \
  ~/.dsh/profiles/desktop/node_modules/@tutumumu777/dsh-connect-qoder/lib/host-heartbeat-*.js
grep '"version"' \
  ~/.dsh/profiles/desktop/node_modules/@tutumumu777/dsh-connect-qoder/package.json | head -1
```

期望：文件存在；grep 输出 `2`；版本是 `2.1.0`。

Windows 用 `dir` / `Select-String` 做同样的检查。

### 5. 重启并验收

完全退出 DSH（托盘/后台进程也要退），再启动。新建会话，选
**qoder-global/dfmodel**，发一句「hi」。

验收标准：几秒内正常出字，不再出现 `502` / `10605` / `RESOURCE_LIMIT`。

---

## 方案 B：克隆 + 本地构建 + link

本机今天的做法，适合想跟源码、随时改的机器。

```bash
# 1. 克隆（固定一个路径，后面 link 要用）
git clone https://github.com/tutumumu777/dsh-connect-qoder.git \
  ~/ttmm/projects/dsh-connect-qoder-fork
cd ~/ttmm/projects/dsh-connect-qoder-fork

# 2. 构建（需要 Node >= 22、pnpm 11）
pnpm install
pnpm run build          # 产物在 lib/

# 3. profile 依赖改成 link（Linux / macOS，路径换成你的绝对路径）
cd ~/.dsh/profiles/desktop
python3 - <<'PY'
import json
p = 'package.json'
d = json.load(open(p))
d['dependencies']['@tutumumu777/dsh-connect-qoder'] = \
    'link:/home/你的用户名/ttmm/projects/dsh-connect-qoder-fork'
json.dump(d, open(p, 'w'), indent=2, ensure_ascii=False)
open(p, 'a').write('\n')
PY

# 4. 安装并确认软链
pnpm install
readlink -f node_modules/@tutumumu777/dsh-connect-qoder
# 期望输出 fork 目录
```

Windows 的 `link:` 用正斜杠绝对路径，例如
`link:C:/Users/你的用户名/ttmm/projects/dsh-connect-qoder-fork`。

以后升级：`git pull && pnpm install && pnpm run build`，然后重启 DSH。

---

## 回滚

把依赖改回官方版本，重装、重启（Linux / macOS）：

```bash
cd ~/.dsh/profiles/desktop
cp package.json.bak-fork-<时间戳> package.json
cp pnpm-lock.yaml.bak-fork-<时间戳> pnpm-lock.yaml
pnpm install
```

或者手工把依赖值改回 `"1.27.1"` 再 `pnpm install`。回滚后 `10605` 会回来——
那是上游对身份句的过滤，不是插件坏了。

---

## 常见问题

- **插件市场提示更新 / 显示 1.27.1**：不要从市场更新，会把 fork 覆盖回官方版。
  本仓库的版本号是 `2.1.0`，看到这个版本说明装对了。
- **Release 下载超时**：GitHub Release 资产走 `objects.githubusercontent.com`，
  网络差时可能失败。可以先在浏览器/下载工具里把 tgz 下到本地，依赖改成
  `file:/绝对路径/tutumumu777-dsh-connect-qoder-2.1.0.tgz`，再 `pnpm install`。
- **构建报 `Failed to import module "unrun"`**：pnpm 不自动装 tsdown 的可选 peer，
  在 fork 目录执行 `pnpm add -D unrun` 再 build。仓库已把它写进 devDependencies。
- **`pnpm test` 有一条 `RSA_PKCS1_PADDING is no longer supported`**：
  Node 22 / OpenSSL 3 对 PKCS#1 v1.5 私钥解密的限制，属既有环境问题，
  与本次补丁无关。
- **机器上有多个 profile**：确认改的是桌面端正在用的那个；改错 profile 不会生效。
- **不想每台机器都装**：最终解法是给上游提 PR，让官方版内置这个兼容处理；
  在官方发版前，fork 是临时方案。

---

## 变更记录

- `2.0.0`：切到独立版本号；修复 Linux UMID 路径、客户端版本刷新接线、官方节点发现接口，并改用 exchange 令牌；
  同步 README / 安装文档中的仓库与包名说明。
- `1.28.2-fork.2` → `1.28.2-fork.5`：适配 DSH `0.3.0-rc.1` 与 `0.4.0-rc.1` 宿主线；
  继承上游 1.28.3（开启识图后积分读数消失）与 1.29.0（0.2.x 图片预算字段）的修复。
  详见 `CHANGELOG.md` 及 `docs/DSH-0.3.0-RC1-FOLLOWUP.md`、`docs/DSH-0.4.0-RC1-FOLLOWUP.md`。
- `1.28.2-fork.1`：把会话过期自愈补齐到 sash 面（积分查询 / 活动查询）。抽出
  `withStaleSessionRetry(credential, label, run)`，聊天、积分、活动三条出站面共用；
  命中 `isStaleSessionError` 时重换一次 `jobToken` 再试一次（只一次），真坏凭据不重试。
  新增 `tests/sash-retry.spec.ts`。
- `1.27.1-fork.2`：在 fork.1 基础上加 `isStaleSessionError` 自愈（`src/upstream.ts`）与客户端档位 200K/400K/1M（`src/catalog.ts`），并把版本号同步成 `1.27.1-fork.2`（构建期注入，插件设置/心跳里可见）。
- `1.27.1-fork.1`：`src/messages.ts` 新增 `stripHarnessIdentityOpener`，
  在 `convertIncomingMessage` 里只对 `role === 'system'` 的消息剥离开头这句；
  配 4 条单测。实测同一条真实请求（75 个工具、`reasoningEffort: max`）由
  10605 失败变为 1.7 秒成功。详见 `CHANGELOG.md`。
