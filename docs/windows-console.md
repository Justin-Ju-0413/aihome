# Windows Console

## 启动和验证

在检出的 AIHome 目录里，用 Node.js 22.22.2 或更新的 22.x 运行以下命令。

```powershell
git rev-parse HEAD
npm ci
npm run build
npm run start -- -p 3011
```

打开 [本机 Console](http://127.0.0.1:3011/console)。先在 AIHome 的工作区设置中加入项目目录。在 Console 的文件页选择项目，然后在任务页选择工具并输入任务。目标文件相对于工作目录解析。指定已有目标文件时，可在文件详情中检查任务生成的差异。

- **Codex** 默认只读。在任务页选择项目，填写问题，按需指定相对文件名，再点“只读分析”。明确指定的普通文本文件会随请求发送，最多 16 个、合计 32 KB。不要选择含敏感数据的文件。在 Console 运行时设置中可填写已登录的 Codex CLI 路径。使用临时会话并忽略用户级配置，保留登录凭据的正常读取。仅在模型框有值时指定模型。
- **DSH** 可直接修改所选项目，请在运行前核对工作目录。它使用 DeepSeek Harness 的 headless CLI。可以在同一设置页指定 `dsh.exe` 或安装包中的 `dsh.cmd`。用 `dsh --version` 和 `dsh --profile headless --help` 确认版本支持 JSON 输出。模型和授权遵循 DSH 的本机配置。
- **WorkBuddy** 在下方完成授权后，从任务页读取桌面助理状态并发送文本。回复会出现在任务输出和历史中。如果显示「待核对」，先在桌面客户端确认该消息是否已收到。所需的任务权限也在桌面客户端处理。

Windows 验收时可通过 `npm run test:e2e -- e2e/tests/13-console.spec.ts` 验证文件浏览、越界路径、旧历史、CLI 启停和 WorkBuddy 配置页面。浏览器测试使用独立 SQLite 数据库和替身 CLI。真实任务验收另记录提交 SHA、系统与各工具版本、可复现任务及结果。

## 任务、差异与恢复

- 设置中的工作区路径决定可访问的根目录。Console 的默认目录只能在这些根目录中指定首选项。移除项目后，它的旧任务不会获得新目录的访问权限。
- 在任务页的历史记录中重新打开结果。点击停止只影响本次运行。Codex 返回回合结束信号后若 15 秒仍未退出，状态为“待核对”。服务重启也不会重发中断的请求。
- 文件页和 Agent 详情按选中的差异记录恢复。没有对应版本信息的旧差异仅可查看。当前文件与当时写入内容不一致时会拒绝恢复，先保留自己的修改。
- 运行 `npm run test:e2e -- e2e/tests/13-console.spec.ts e2e/tests/registry.spec.ts` 验证隔离流程。在明确允许使用现有账号和模型额度后，才运行 `node scripts/verify-codex.mjs --live read-only`。可用 `AIHOME_QA_CODEX` 指定 CLI 可执行路径。脚本创建临时样例、旧库和备份，校验随机文件内容、原文件未变、重启及恢复，结束后清理样例。

## WorkBuddy 桌面授权

需要一个启用了 `user.localassistant.readable` 和 `user.localassistant.invokable` 的 WorkBuddy 开放平台应用。先在开放平台确认能为该应用登记下面的本机回调地址，然后在 AIHome 的本机服务环境或 Git 忽略的 `.env.local` 中填入配置。

```dotenv
AIHOME_WORKBUDDY_CLIENT_ID=<应用 ID>
AIHOME_WORKBUDDY_CLIENT_SECRET=<应用密钥>
AIHOME_WORKBUDDY_REDIRECT_URI=http://127.0.0.1:3011/api/fv/workbuddy/callback
AIHOME_WORKBENCH_ENC_KEY=<本机加密密钥>
```

保留已有的 `AIHOME_WORKBENCH_ENC_KEY`。首次使用时，可在本机运行 `node -p "require('node:crypto').randomBytes(32).toString('base64')"` 生成密钥，将结果放入本机配置并妥善保存。启动服务后用与回调相同的主机和端口打开 Console，在任务页选择 **WorkBuddy 桌面助理**，点击 **授权 WorkBuddy**。通过平台授权后，返回任务页刷新状态。[WorkBuddy Open API](https://open.workbuddy.cn/docs/openapi) · [应用配置与权限](https://open.workbuddy.cn/docs/third-party-app)

## 迁移、备份和回退

- Console 记录默认保存在用户目录下的 `.aihome/filevision.db`。工作区配置默认保存在仓库目录下的 `.aihome/`。用 `AIHOME_FV_DB` 和 `AIHOME_CONFIG_DIR` 可为试用副本指定独立位置。
- 可将 `AIHOME_FV_LEGACY_DB` 指向旧 FileVision 的 `data.db` 副本。先退出旧程序再复制，或先创建一致的 SQLite 备份。新目标库首次打开时导入，后续启动继续使用该目标库。
- 升级前记录 SHA，退出 AIHome，备份工作区配置和 Console 库。若仍有与数据库同名的 `-wal` 或 `-shm` 文件，连同数据库保留在同一份备份内。保存用于解密 WorkBuddy 凭据的本机密钥。
- 回退时在独立检出中使用记录的 SHA 和对应锁文件重新构建，把备份还原到一个新的数据位置，再通过环境变量指向该副本。启动后先核对历史和工作区路径，再继续运行任务。
