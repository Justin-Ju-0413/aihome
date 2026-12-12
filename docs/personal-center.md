# AIHome 个人 AI 管理中心 · v0.4 候选版

浏览器和 Windows 启动器均从总览进入。首次使用无需项目或密钥。在「设置 → 配置向导」添加项目后，助手扫描、文件浏览和任务才有明确的项目范围。工作区向导仍可从 `/onboarding` 打开。切换项目时请核对当前目录。

![总览 · 使用示例数据的浏览器截图](screenshots/center-overview.png)

## 日常操作

| 目标 | 入口和行为 |
| --- | --- |
| 找工具 | 侧栏「工具管理」或 Ctrl + K。输入工具、模型、供应商、项目、技能或最近任务的名称。点击星标的工具优先出现在总览中。 |
| 了解检测结果 | 已检测代表本地发现可执行文件或已有绑定，不能据此推断账号仍有效。只有配置痕迹时显示待检查。检查工具会尝试读取兼容的 CLI 版本，不会调用模型。 |
| 使用一次配置 | 选择工具、供应商、账号和模型，点「使用此配置创建任务」。核对任务页面再执行。CLI 使用临时参数或进程环境，历史复用不会自动带入账号。 |
| 保存方案 | 在任务配置下方展开「保存为配置方案」。在「模型与账号」中收藏、重用或删除。删除方案不删除凭据。 |
| 修改默认模型 | 先解锁保险库。在工具详情选择「写入工具配置」，查看目标路径和模型差异，确认后写入。历史记录可恢复该工具以前的版本。配置已变动时重新生成预览。 |
| 绑定供应商 | 「模型与账号 → 保险库」管理原生供应商绑定。写入前确认影响文件、服务地址与账号。工具的原生配置可能包含敏感信息，务必保管好配置目录及其备份。 |
| 查看成本 | 「用量与费用」按模型和项目查看统计。个人月度预算以美元填写，0 关闭提醒。达到 80% 或 100% 时在本机提示，不会主动阻断服务或扣费。 |
| 比较技能 | 「助手与技能 → 技能库」检查全局、项目、中心库和注册表副本，展开行查看路径、时间和摘要。分发前先预览。占用的链接、手改副本和内容冲突保留在原处。 |
| 执行任务 | 选择项目和上下文，按目录浏览，一次返回至多 80 项。先检查大小，再按需要分批选择。用模板填写任务或复用最近 50 项任务。会话草稿按项目放在当前页面内存，刷新页面或关闭标签后会丢失。 |
| 恢复工作区 | 在「设置 → 诊断」保存配置快照，支持查看目标路径、恢复、再次回退。只覆盖工作区配置，不包含项目文件、任务库、凭据或其他应用数据。 |

![工具管理 · 深色主题示例](screenshots/center-tools.png)

## 能力边界

- Codex 保持默认只读。只有 Codex 的修改预览使用隔离副本及逐文件确认。当前请求的模型单独记录，工具没有回报模型标识时实际模型显示为未知。
- OpenCode 需要支持独立运行、JSON 输出和模型选择的 CLI。其任务使用工具本身的权限。启动失败时检查版本与路径，不会静默切换服务。Claude Code 使用原有本地登录，外部供应商绑定由保险库管理。
- WorkBuddy 需要开放平台授权，DSH 需要本机配置。ZCode、Hermes、OpenClaw、CC Switch 等按各自能力提供检测、用量、技能或已有任务入口。发现目录不会触发登录。
- 只有主动查询或明确设置自动刷新才访问余额服务。兼容账号可手动获取模型列表。自定义地址使用手工模型名。提交任务可能将所选文本发送给对应服务，请先检查上下文。
- 采用本地时间边界。用量优先依据工具回报或日志，缺价格时单独标识。根据会话和工具识别任务与日志重叠，代理请求需要会话、工具、模型、Token 数和相近时间同时匹配。缺少可核对标识时不做猜测，可能存在未识别的跨来源重复。用量页面不作为账单凭证。

## 数据与升级

保留原有工作区、FileVision、Workbench、Vault 和技能目录。新增 `personal-center.db` 存储本地配置方案引用、预算和工作区设置备份。模型默认值变更的原始文件保存在加密保险库中。首次升级用量缓存时补充字段并重新扫描仍可读取的来源，原始历史不清空。

升级前应退出服务并备份原有配置和数据库。保留 SQLite 的相关 WAL 文件或使用一致性备份。运行 `npm ci`、`npm run build` 后在 Windows 双击 `AIHome.cmd`。回退时使用上一版本与独立数据副本，保留新版本生成的配置。详见 [Windows 操作说明](windows-console.md)。

## English quick reference

Use the sidebar or Ctrl + K to find tools, projects and tasks. No workspace is needed to open Overview. Add a project through Settings → Setup before accessing project files. Tool discovery uses local evidence. A detected executable does not establish that an account is signed in.

Choose a temporary model and account for a single task. Save a named profile to reuse the reference without copying a credential. To change a native default, unlock Vault, preview the file and model, then confirm. History checks the current version before restoring a backup. External runners use their own permissions. Only Codex supports isolated file previews.

Usage separates recorded amounts, estimates and unpriced entries. Budget alerts are local. Skill distribution requires a current preview and preserves conflicting copies. Task drafts last for the current browser session in memory. Settings → Diagnostics manages workspace snapshots, which do not contain your projects or your tool credentials. Back up the original databases and credentials before an upgrade.
