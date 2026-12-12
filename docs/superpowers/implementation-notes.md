# AIHome Implementation Notes（会话交接）

> 跨会话开发检查点。每个会话结束更新「最近检查点」；遗留事项写入「已知遗留」。

## 最近检查点（2026-12-13 · v0.4.0-rc.1）

- 在 48aa39e 的基础上按六批迭代，顺序为 overview、profiles、usage、skills、tasks、release。按依赖先后复核与合并，每次切换基线后重新检查增量。
- [管理中心指南](../personal-center.md) 和 [开发清单](plans/2026-12-13-personal-center.md) 已更新。保留原有工作区、凭据及任务存储，新增本地偏好和快照。浏览器默认打开总览。
- Windows 的最终整合构建通过 457 项单测、142 项 Chromium 测试及两个 Node 版本的启动专项。验收使用独立配置和样例数据。未接入真实模型、切换真实配置或发布安装包。
- 真实工具的可用性需结合具体 CLI 版本、登录状态和供应商权限验证。OpenCode 使用独立进程，只有 Codex 具有隔离预览。草稿只保留于当前页面会话。

## 前一检查点（2026-12-12 · Windows 本地启动）

- `codex/windows-launcher` 从 #46 的 e82074b 继续，见 [Windows 指南](../windows-console.md) 和 [本地启动清单](plans/2026-12-12-windows-launcher.md)。浏览器构建使用 Next 默认输出，桌面 standalone 输出由专用构建脚本启用。
- 普通 Windows 环境下 Node 22.22.2、24.19.0 启动专项均通过。核对双击入口、端口冲突、复用、忙时退出保护、空闲释放端口和重启。以本机默认 PATH 调用批处理，使用临时配置和无界面 Chromium 验证任务页，未拉起系统默认浏览器，未调用真实模型。
- 远端发现旧 Vault 测试偶发未实际改变原始字节，修正为分别翻转认证标签和密文中的一位。复测 431 项单测、133 项 Chromium 测试通过，含同步临时目录故障修复。两种构建均通过。下一步先核对依赖 PR 顺序和主分支，再评估大目录任务可靠性和本机托盘。安装、升级、真实账号验证均需另行决定。

## 前一检查点（2026-12-12 · 修改预览）

- `codex/windows-review-changes` 基于 #45 的 dd477c3。目标为先只读分析，再审阅隔离副本中的 UTF-8 文件差异。仅确认的候选写回，旧文件按原始内容指纹保护。
- Windows Node 22.22.2，426 项单测、133 项 Chromium 测试通过。复核 1440 和 390 像素视口。真实 Codex 样例返回两个文件的建议，验证逐个应用、放弃、恢复、服务重启和备份读回。目录模式由替身与临时副本测试覆盖。
- 优先审核基础 PR，再将预览 PR 的基线切换到已合入的主分支并复核差异。下一轮先验证 Windows 日常启动与退出，再评估本机托盘、安装包及升级保留数据。DSH 和 WorkBuddy 真实验收需独立授权。

## 前一检查点（2026-12-12 · Windows Console）

- PR #45 基于 9143a26 继续开发。Windows Node 22.22.2 生产构建、420 项单测和 131 项 Chromium 回归通过。普通账户可创建 Junction，受限应用沙箱可能拒绝此操作。
- 真实 Codex 复测通过。第一次只让 CLI 在目录中自行读取未拿到校验码。第二次由 AIHome 读取明确选定的 README，Codex 从收到的内容中正确返回随机码，原文件、导入、服务重启和备份恢复均已核对。DSH 与 WorkBuddy 仅做模拟测试。
- 见 [Windows 指南](../windows-console.md) 和 [接管清单](plans/2026-12-12-windows-daily.md)。继续开发前检查远端提交、两个平台 CI 和当前分支，保留旧库。

## 历史检查点（2026-08-14 · closeout 收尾）

- **v0.3.0 全部落地**：perfection 计划（2026-08-13）Phase 0–4 全勾选，PR #12 合并到 main；PR #11 合并后桌面壳/注册表/悬浮窗/workbench/console 全部在 main。
- **closeout（P3）完成**：GitHub 归档 `Justin-Ju-0413/skillhub` + `Justin-Ju-0413/ccswitch-usage-widget`（`gh repo archive --yes`，2026-08-14）；两个仓库本地 README 加归档标注并 commit（本地领先 commit 未 push——仓库已只读冻结）。
- **本地归档**：`~/Documents/05-项目代码/_archive/` 现有 4 个仓库：`ai-workbench`、`ccswitch-usage-widget`（本次移入）、`file-visualizer`、`skillhub`。均只读保留，不再开发。
- **文档补齐**：AIHome README 加「Desktop app / 桌面版」章节；desktop-design spec 顶部加「状态：已实现」；sync-merge-design spec M2 段落加「M2 已落地」；desktop-design spec P3 加 Windows 评估记录。
- **原计划路径偏差**：closeout 计划引用的 `~/Documents/Default Project/docs/superpowers/implementation-notes.md` 不存在，交接文档落位本文件（repo 内 `docs/superpowers/implementation-notes.md`）。

## 已知遗留

- **runner-panel worktree**（`.worktrees/runner-panel/`）：用户遗留，功能已以 fv console 形态落地；不动、不 commit、不 prune。其计划 0/81 勾选（被 console 合并取代）。
- **AGENTS.md in-flight 段落**：2026-08-14 状态，closeout 完成后可按需追加一行说明（本次未改，避免噪音；下次大改动时顺手更新）。
- **桌面壳已知限制**：非优雅退出（如 `kill -9`）仍可能泄漏 next-server 子进程；SIGTERM/SIGINT 路径已加固（perfection 1.1）。
- **OpenClaw 适配器 schema 漂移风险**：适配器按当前 `cache_entries` / `model_capability_cache` 字段编写，OpenClaw 版本更新时需 fixtures 验证。
- **GitHub 归档恢复**：两仓库 archive 可随时 `gh repo unarchive` 恢复（仅管理员可操作）。
