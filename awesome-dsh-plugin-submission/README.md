# 市场收录目录（Awesome DSH Plugin Submission）

本目录存放本项目提交到 [Awesome DSH Plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin) 注册表的**草稿**。正式提交以 PR 形式存在于该仓库，本目录是本地镜像与操作说明。

## 当前状态

- 本仓库 `tutumumu777/dsh-connect-qoder` 是 `dingminhua/dsh-connect-qoder` 的独立维护分支（经 `bokutake/dsh-connect-qoder`），自 `2.0.0` 起使用独立版本号，`2.1.0` 起包名迁移到 `@tutumumu777/dsh-connect-qoder` 并发布到 npm。
- 上游条目 `dingminhua__dsh-connect-qoder.yml` 已存在于注册表；本仓库的条目草稿为 `tutumumu777__dsh-connect-qoder.yml`，指向本仓库自己的 GitHub 地址与 npm 包。
- 投稿规则（依据 [contributing.md](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/blob/main/contributing.md)）：
  - [x] 仓库 `package.json` 声明 `dsh.bundle` manifest（`dsh.bundle.patch: ./cordis.patch.yml`）
  - [x] 已发布到 npm（`@tutumumu777/dsh-connect-qoder`）
  - [x] 仓库打了 `dsh-plugin` topic（另补 `dsh-plugin-market` / `dsh-plugins` / `deepseek-harness` / `qoder` / `model`）
  - [x] 仓库创建满 1 天

## 与已有同名条目的区别

注册表里已有 `dingminhua/dsh-connect-qoder` 与 `eghrhegpe/dsh-connect-qoder` 等条目。本仓库的特点：

- 在原上游基础上独立维护：修复了 Linux UMID 设备指纹、客户端版本刷新、官方节点发现接口与 exchange 令牌；
- 凭据走官方 PAT（`pt-…` → jobToken → cosy 签名会话），保留多账号池、一键签到、一键测试、自动换号；
- 逐模型的上游思考档位与上下文档位选择，能力只按上游明确公布的给。

## 收录目录规范

- 每个插件一个 YAML：`data/plugins/<owner>__<repo>.yml`
- 字段：
  - `url`：与仓库地址**完全一致**
  - `name`：`owner/repo`
  - `category`：有效值之一（本项目为 `model`）
  - `description.en`：必填，一行，以句号结尾；含 `: ` 必须加引号
  - `description.zh`：可选，维护者会补
- 描述必须属实；不要写最高级形容词与营销词。
- README 由脚本生成，不要手工编辑。

## 提交流程

1. 在 `awesome-dsh-plugin/awesome-dsh-plugin` 的 fork 上新建分支，添加 `data/plugins/tutumumu777__dsh-connect-qoder.yml`
2. 推送分支并创建 PR，等待维护者审核合并
