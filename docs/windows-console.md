# Windows Console

## Windows 双击启动

在已安装项目依赖并构建过浏览器版的目录中，双击 [AIHome.cmd](../AIHome.cmd)。进入[个人 AI 总览](personal-center.md)。需要访问项目时点击「添加项目目录」，已有工作区可直接打开「任务中心」。如果浏览器没有自动弹出，请使用窗口中 `AIHome READY` 后的本机地址。

| 操作 | 结果 |
| --- | --- |
| 双击 `AIHome.cmd` 或运行 `npm run local` | 在本机启动一个服务，通过健康检查后打开默认浏览器 |
| 再次双击 | 复用同一项目、用户和配置目录的实例。已在启动时等待原窗口即可 |
| 在启动窗口输入 `O` 并回车 | 复核服务身份后重新打开页面 |
| 在启动窗口输入 `Q` 并回车 | 空闲时关闭服务，释放端口。若显示 BUSY，等待任务和写入完成后重试 |
| 运行 `npm run local -- --no-open` | 启动服务并打印地址，跳过自动打开浏览器 |

浏览器标签页关闭后服务仍在运行。请使用启动窗口中的退出命令，避免在任务执行中强制关闭窗口。Windows 结束整个控制台或系统断电时，无法保证外部工具进程正常收尾。

- 服务只绑定 `127.0.0.1`。默认从 3011 开始尝试连续十个端口，已占用的端口保持不变。可用 `$env:AIHOME_PORT = '4011'` 指定起始端口。如果 WorkBuddy 授权回调固定了端口，请核对实际地址。
- 可设置 `AIHOME_NODE` 指向本机 `node.exe` 绝对路径。默认使用 PATH 中的 Node。设置 `AIHOME_NO_OPEN=1` 可跳过双击时的浏览器打开操作。
- 双击入口不会重新安装依赖、改写系统启动项或启动 Codex。更换代码版本后先退出旧服务，再运行 `npm run build`。浏览器构建和 `npm run build:standalone` 共用构建目录，切换回浏览器版时请重新构建。
- 测试可在完成浏览器构建后运行 `npm run test:launcher`。测试使用隔离数据、替身 CLI 和临时端口，不调用任何模型。

## 首次安装和手动启动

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

## 先分析，再逐文件应用

1. 在「设置」加入本机项目目录。打开「任务中心」，核对工作区并选择 Codex。可以先在「文件」里选中项目文件，再回到任务页点击「使用已选文件」。
2. 在目标栏填写 `README.md`，描述问题并点击「只读分析」。建议首次试用选择不含隐私数据的样例项目。Codex 可能将所选内容发送给模型服务。
3. 在任务框里写下要做的改动。例如“在 README 末尾补一段本地运行说明，并新增 notes.txt”。点击「生成修改预览」，确认项目和选中文件。
4. 展开「审阅修改」下的每个文件，检查增删行。只有点击「应用此文件」并确认后才写入原项目。点击「放弃剩余修改」清除未应用的候选和差异，保留已经应用的文件及操作记录。
5. 通过「任务历史」可在刷新或重启后重看结果。恢复前校验文件目前的内容。恢复本次新增的文件会移除该文件。如果修改后又手工编辑过，保留新内容并提示冲突，重新生成预览即可。

### 选择范围和限制

- 支持 Git 和普通目录，复制当前磁盘内容，包括尚未提交的修改。用逗号分隔文件或文件夹，用 `.` 明确选择当前项目。文件名含逗号时可改选其上级目录。
- 明确选中的少量文本文件（最多 16 个、合计 32 KB）由 AIHome 从临时副本读取并交给 Codex 生成结构化建议。目录和大文件由 Codex 在临时副本中操作，依赖本机 CLI 具备工具执行能力。两种方式都需要人工审阅才能写回。
- 临时副本限制 3,000 个条目和 16 MB 文本，单文件默认 512 KB。在运行时设置中可调整单文件上限。排除常见凭据文件、版本库元数据、依赖、构建产物、链接和二进制文件。文件名规则无法识别所有敏感内容，提交前仍需核对所选范围。
- 支持逐个应用 UTF-8 文本新增和修改。删除、识别到的重命名、超限和不支持的文件仅供查看。即使在副本里运行了测试，也需要在应用后重新验证实际项目。
- 候选、差异、快照及任务记录存放在本地 Console 数据库。及时放弃不需要的候选，妥善保存数据库和备份。在一个项目内不要同时运行多个写入工具。
- 预览仅供任务页的 Codex 使用。手动 Agent 及流水线中的 Codex 仍为只读。DSH 等外部工具使用其自身权限。

### 接口与故障处理

`POST /api/fv/run` 使用 `provider=codex`、`mode=preview`、`cwd`、`target` 和 `task`，未指定模式时为只读。下面的操作均在本机服务处理。

| 操作 | 请求 |
| --- | --- |
| 获取当前修改 | `GET /api/fv/runs/{runId}/changes` |
| 应用一个候选 | `POST /api/fv/runs/{runId}/changes/{changeId}/apply` |
| 放弃剩余修改 | `POST /api/fv/runs/{runId}/discard` |
| 恢复指定版本 | `POST /api/fv/rollback`，请求体为 `{"diffId":123}` |

若返回 409，先核对原文件、之前的应用记录以及当前工作区路径。若提示临时目录处于项目内，缩小工作区到真实项目目录。若 CLI 无法直接读取文件，先明确选择少量 UTF-8 文本再分析。需要真机复核时，`node scripts/verify-codex.mjs --live preview` 会使用当前账号发起一次独立样例任务，产生模型用量。CI 只使用本地替身。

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
