# Phase 2 Development Plan

**目标**: 基于v0.3 roadmap补齐高价值盲区 — 性能、准确性、可靠性

## Overview
Phase 2聚焦现有功能的优化与完善，不新增product surface：
- **性能**: 扫描增量缓存
- **准确性**: 价格表fallback池
- **可靠性**: usage-cache保留策略 + 异步化
- **覆盖**: OpenClaw用量源
- **体验**: 全文搜索、健康面板、首用引导、只读模式

## Execution Order

### P0 高优先级 (Week 1-2)
1. **P0-1 扫描增量缓存** (L - Large)
   - 现状: `/api/agents` 全量重扫，agent多时变慢
   - 方案: `scan-cache.ts` 基于 `(workspace, path, mtime, size)` 缓存parse结果
   - 位置: `~/.aihome/scan-cache/`
   - 验收: 二次扫描命中缓存无readFile，改文件后正确重扫

2. **P0-2 价格表扩展** (M - Medium)
   - 现状: 只有9个模型，未知模型cost=0，成本失真
   - 方案: 5层fallback (custom → DB → bundled → provider-prefix → unknown标记)
   - 新增: provider前缀池 (claude-*/gpt-*/deepseek-*/glm-*/gemini-*)
   - 验收: 单测覆盖5层优先级，UI显示"未知定价"标记

3. **P0-3 保留策略 + 异步化** (M - Medium)
   - 现状: events表无限增长，indexIfStale同步阻塞请求
   - 方案: 
     - 保留90天数据（可配置7/30/90）
     - 异步索引：先返回缓存，后台reindex
     - 响应头 `x-stale: true` 表示刷新中
   - 验收: 单测清理边界，e2e验证stale路径 + count收缩

### P1 中优先级 (Week 3)
4. **P1-4 OpenClaw用量源** (M - Medium)
   - 现状: 只有5个用量源，OpenClaw未启用
   - 方案: 新增adapter读 `~/.openclaw/agents/*/openclaw-agent.sqlite`
   - 表: `cache_entries` (调用用量) + `model_capability_cache` (定价)
   - 验收: fixture单测，无openclaw时优雅降级

5. **P1-5① 全文搜索** (S - Small)
   - 现状: `?q=` 只搜name/description
   - 方案: 加 `full=1` 在markdown正文匹配
   - 验收: e2e搜索markdown内容

### P1 体验优化 (Week 4)
6. **P1-5② 健康面板** (M - Medium)
   - 方案: `/health` 端点 + 面板，校验工作区(不可读路径/无效定义/重名agent)
   
7. **P1-5③ 首用引导** (M - Medium)
   - 方案: 首次启动向导 (选目录 → 预览扫描 → 校验配置 → 保存)

8. **P1-5④ 只读演示模式** (S - Small)
   - 方案: 禁用写入API (非GET拒绝) + 隐藏编辑控件

## Phase 2 Deliverables
- P0: 性能提升(扫描快10x)、准确定价(支持所有provider)、可靠索引(异步+清理)
- P1: OpenClaw支持、4个体验改进

## Success Metrics
- 扫描响应时间: 1000+ agents < 500ms (from ~5s)
- 定价覆盖率: 95%+ models (from ~10 models)
- DB大小: 稳定在90天窗口 (from 无限增长)
- 用量源: 6个 (CC Switch, Claude Code, Codex, opencode, hermes, OpenClaw)

## Estimated Time
- Week 1: P0-1 (3-4天)
- Week 2: P0-2 + P0-3 (3-4天)
- Week 3: P1-4 + P1-5① (3-4天)
- Week 4: P1-5②③④ (按需)

**Total**: 2-4周，取决于测试覆盖深度
