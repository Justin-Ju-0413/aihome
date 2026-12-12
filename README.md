# AIHome

[English](README.en.md)

改一份编程助手的指令前，先看看哪些技能依赖它。AIHome 在本机扫描项目里的 `AGENTS.md` 和 `SKILL.md`，把定义文件放到看板上，并把文件中声明的依赖画成关系图。

<a name="getting-started--快速开始"></a>

## 快速开始

用仓库里的四份示例文件找出 **doc-writer** 依赖的助手。准备 Git、Node.js 22.22.2 或更新的 22.x 版本和 npm。这个浏览器示例无需账号或模型密钥。

```sh
git clone https://github.com/Justin-Ju-0413/aihome.git
cd aihome
npm ci
node -e "console.log(require('node:path').resolve('data/sample-agents'))"
npm run dev -- -p 3011
```

1. 打开 [本机 AIHome](http://127.0.0.1:3011)。第一次启动会进入工作区向导。粘贴终端打印的示例目录绝对路径，点“下一步”，再点“预览扫描”。
2. 预览应列出两个助手 **Code Assistant**、**Commit Helper** 和两个技能 **doc-writer**、**test-runner**。点“保存工作区”，在看板上找到这四张卡片。
3. 打开“关系图”，找到 **doc-writer** 与 **Code Assistant** 之间的连线。示例文件的 `depends-on` 列出了同一个名字。下次打开首页会直接进入看板。[查看 doc-writer 的定义](data/sample-agents/doc-writer/SKILL.md)

<a name="screenshots--演示"></a>

![示例看板的 Default 列显示 Code Assistant、Commit Helper、doc-writer 和 test-runner 四张卡片](docs/screenshots/board.png)

*随仓示例的看板截图。可以先在这个副本中试用编辑、移动和删除，再添加自己的项目。* [更多界面截图](docs/screenshots)

<a name="features--功能"></a>

## 工作区里可以做什么

| 想做的事 | 打开的位置与结果 |
| --- | --- |
| 理清助手和技能的关系 | 在 `/board` 拖动卡片分组、排序。在 `/graph` 查看声明的依赖，也可以手动连接节点。`/agents` 支持搜索、按类型筛选、编辑 Markdown 及技能元数据，并浏览关联文件。 |
| 管理多个项目的技能 | 在 `/settings` 设置扫描目录、配置分组及导出配置，`/health` 检查无法读取的目录或解析问题。`/skills` 提供技能注册表，`/sync` 可预览不同工具目录之间的收集和分发。[技能同步说明](docs/superpowers/specs/2026-08-05-aihome-skill-sync-merge-design.md) |
| 查看模型用量 | `/usage` 从本机的 CC Switch、Claude Code、Codex、opencode、Hermes 等受支持来源增量汇总 Token 与费用。`/widget` 提供紧凑视图，适合配合桌面悬浮窗使用。[支持的数据来源](src/lib/usage/sources) |
| 运行任务，复查修改 | 原 FileVision 的入口是 `/console`。浏览文件树、启动或停止 Claude Code 与 Codex、查看日志、差异和历史，也可编排流水线、分派任务、回退更改或管理 Hermes 会话。首次使用时可从同级旧 `file-visualizer/data.db` 迁入记录。[运行器](src/lib/fv/agent-runner.ts) · [迁移来源](src/lib/fv/paths.ts) |
| 管理供应商与密钥 | 原 AI Workbench 的 `/workbench` 管理站点与密钥，可以向 DeepSeek、OpenAI 或 OpenRouter 查询余额。`/vault` 则为 Claude Code、Codex 或 opencode 切换供应商配置，支持冲突检测与备份。[工作台与版本记录](CHANGELOG.md) · [Vault 设计](docs/superpowers/specs/2026-08-10-vault-api-manager-design.md) |

<a name="agent--skill-file-format--文件格式"></a>

## 接入自己的助手

在“设置”添加目录后重新扫描。`AGENTS.md` 的首个一级标题是助手名，第一段是说明。要声明依赖，在 `## Dependencies` 下按名字列出助手。技能把名称、说明和 `depends-on` 写在 `SKILL.md` 开头的 YAML 中。扫描器按名称解析依赖，并记录哪些定义引用它。[助手示例](data/sample-agents/commit-helper/AGENTS.md) · [技能示例](data/sample-agents/test-runner/SKILL.md)

<a name="configuration--配置"></a>

## 文件、密钥和外部服务

- 编辑器直接写入所选工作区的 Markdown 文件。运行目录的 `.aihome/` 默认保存 `config.json`（路径和分组）、`layout.json`（看板排序）和 `relations.json`（手动连线）。文件 API 对配置范围外的路径返回 HTTP 403。本机服务有文件读写能力，且 API 没有内置认证，请保持绑定 `127.0.0.1`。[工作区配置](src/lib/workspace-config.ts) · [安全说明](SECURITY.md)
- 控制台默认把运行记录保存在用户目录的 `~/.aihome/filevision.db`。启动任务会把提示交给所选命令行工具。若使用云端模型，提示及工具读取的上下文可能发送给该服务商。工作台查余额时也会向对应服务发出已认证的请求。浏览示例无需启动这些操作。[控制台如何启动工具](src/lib/fv/agent-runner.ts) · [工作台实现](src/lib/workbench)
- Vault 用主密码和 AES-256-GCM 加密 `~/.aihome/vault.enc`，忘记主密码将无法解密。切换前，工具配置备份保存在 `~/.aihome/backups/`，每种工具保留最近十份。工作台单独管理密钥，默认从 macOS 钥匙串取得主密钥，其他系统需配置其加密密钥才能使用该功能。[Vault 存储](src/lib/vault/store.ts) · [工具备份](src/lib/vault/adapters) · [工作台加密](src/lib/workbench/crypto.ts)

<a name="desktop-app--桌面版"></a>

## macOS 桌面版

Tauri 桌面版在 `127.0.0.1:3010` 运行浏览器版的功能，并增加托盘、登录时启动和置顶用量窗。在配置好 Rust、Tauri 和 macOS 构建工具的电脑上，以下脚本会构建 standalone 服务、打包 DMG 并检查启动与退出。

```sh
bash scripts/smoke-desktop.sh
```

DMG 位于 `src-tauri/target/release/bundle/dmg/`。Windows 使用本机浏览器版。首次运行 `npm ci` 和 `npm run build` 后，双击 [AIHome.cmd](AIHome.cmd) 即可启动。再次双击会复用已有服务，输入 `Q` 回车退出。在「控制台 → 任务」选择项目和 Codex。先只读分析，再生成隔离预览，逐个应用文件并按具体差异恢复。Console 指南包含 Codex、DSH 和 WorkBuddy 桌面助理的设置与回退步骤。[Windows Console 指南](docs/windows-console.md) · [桌面构建脚本](scripts/smoke-desktop.sh) · [平台说明](docs/superpowers/specs/2026-08-10-aihome-desktop-design.md)

<a name="testing--测试"></a>
<a name="verification--验证"></a>
<a name="scripts"></a>

## 开发与验证

| 命令 | 用途 |
| --- | --- |
| `npm run dev -- -p 3011` | 启动本机开发服务 |
| `npm run build`、`npm run start -- -p 3011` | 构建并运行生产版 |
| `npm run local`、`npm run test:launcher` | 启动本机浏览器版，或在隔离环境中验证端口选择、实例复用和退出 |
| `npm run build:standalone` | 生成含静态资源的 standalone 服务 |
| `npm run lint`、`npx tsc --noEmit`、`npm test` | 代码规范、类型检查与 Vitest 单元测试 |
| `npx playwright install chromium`、`npm run test:e2e` | 安装测试浏览器，运行端到端测试。`npm run test:e2e:ui` 打开交互界面。 |

首次启动测试覆盖选择目录、预览四条结果与保存。文件 API 测试检查允许的读取和越界请求。复核 Vault 时，用 `AIHOME_VAULT_*` 将测试密钥库、工具配置和备份指向临时目录。CI 在 Ubuntu 与 Node.js 22 上执行安装、lint、单测、生产构建和 Chromium 测试。[首次启动测试](e2e/tests/11-onboarding.spec.ts) · [文件 API 测试](e2e/tests/07-api-contract.spec.ts) · [测试环境](playwright.config.ts) · [CI 工作流](.github/workflows/ci.yml)

<a name="tech-stack--技术栈"></a>
<a name="project-structure--项目结构"></a>

### 代码入口

项目使用 Next.js 16、React 19、TypeScript 与 Tailwind CSS 4。Zustand 管理状态，看板采用 dnd-kit，关系图使用 React Flow 和 dagre，gray-matter 读取技能元数据。[界面与路由](src/app) · [界面组件](src/components) · [扫描器](src/lib/scanner.ts) · [路径校验](src/lib/path-security.ts) · [状态存储](src/stores) · [依赖版本](package.json)

框架参考包括 [Next.js](https://nextjs.org/)、[React](https://react.dev/)、[TypeScript](https://www.typescriptlang.org/) 和 [Tailwind CSS](https://tailwindcss.com/)。界面和测试所用的库见 [Zustand](https://github.com/pmndrs/zustand)、[React Flow](https://reactflow.dev/)、[dagre](https://github.com/dagrejs/dagre)、[dnd-kit](https://dndkit.com/)、[gray-matter](https://github.com/jonschlinkert/gray-matter) 和 [Playwright](https://playwright.dev/)。

### API

助手 ID 为文件路径的 base64url 编码。现有成功响应的格式是接口兼容约定。

| 路径 | 方法和用途 |
| --- | --- |
| `/api/agents`、`/api/agents/[id]` | 列表 GET、创建 POST，单项读取 GET、更新 PUT、删除 DELETE |
| `/api/scan`、`/api/workspace/preview` | POST 重新扫描，或在保存工作区前预览 |
| `/api/workspace`、`/api/workspace/layout`、`/api/relations` | GET 读取，PUT 保存配置、看板布局或关系 |
| `/api/files` | GET 读取，PUT 写入已配置目录内的文件 |

<a name="status--roadmap--状态与路线图"></a>
<a name="license"></a>

## 版本与许可

`package.json` 记录的软件包版本为 0.3.0。`CHANGELOG.md` 分列版本变更与尚未发布的工作。历史路线图保留了开发安排，当前实现可从上面的源码和测试入口核对。[变更记录](CHANGELOG.md) · [v0.2 路线图](docs/v0.2-roadmap.md) · [v0.3 路线图](docs/v0.3-roadmap.md) · [MIT 许可证](LICENSE)
