# P0-3 保留策略 + 异步化 - 功能验证报告

## ✅ 实现状态：已完成

经过代码审查，P0-3的所有需求**已经在现有代码中实现**：

### 1. ✅ 保留策略（防DB无限膨胀）
**位置**: `src/lib/usage/cache.ts:129-134`

```typescript
/** 清理超过保留窗口（USAGE_RETENTION_DAYS）的旧事件，返回删除条数 */
purgeExpired(nowMs: number = Date.now()): number {
  const cutoff = nowMs - USAGE_RETENTION_DAYS * 24 * 3600_000;
  const r = this.db.prepare('DELETE FROM events WHERE ts < ?').run(cutoff);
  return Number(r.changes);
}
```

**配置**: `src/lib/usage/cache.ts:7`
```typescript
export const USAGE_RETENTION_DAYS = Number(process.env.AIHOME_USAGE_RETENTION_DAYS) || 90;
```

**触发时机**: `src/lib/usage/indexer.ts:104-105`
```typescript
// 每轮索引后执行保留清理（防 events 表无限膨胀）
cache.purgeExpired();
```

**支持配置**: 可通过环境变量设置7/30/90天，默认90天

### 2. ✅ 异步化（fire-and-forget）
**位置**: `src/lib/usage/indexer.ts:138-153`

```typescript
/**
 * 惰性索引改为 fire-and-forget：先读缓存立即返回，过期时后台重索引。
 * 返回 true 表示数据可能陈旧、后台正在刷新（调用方应带 x-stale 响应头）。
 */
export function indexIfStale(maxAgeMs = 5 * 60_000): boolean {
  const cache = UsageCache.open(usageCachePath());
  let stale: boolean;
  try {
    const last = Number(cache.getMeta('last_index_ms')) || 0;
    stale = Date.now() - last > maxAgeMs;
  } finally {
    cache.close();
  }
  if (stale) triggerBackgroundIndex();
  return stale;
}
```

**工作流程**:
1. 请求到达 → 检查缓存是否过期（5分钟窗口）
2. 未过期 → 直接返回缓存，stale=false
3. 过期 → 触发后台reindex，立即返回旧缓存，stale=true
4. 后台任务在setImmediate中异步执行

### 3. ✅ 并发守卫（防雪崩）
**位置**: `src/lib/usage/indexer.ts:113-136`

```typescript
// 后台重索引并发守卫：同一进程内同一时刻只跑一个任务，重复触发排队合并
let backgroundRunning = false;
let backgroundQueued = false;

export function triggerBackgroundIndex(): void {
  if (backgroundRunning) {
    backgroundQueued = true;
    return;
  }
  backgroundRunning = true;
  setImmediate(() => {
    try {
      runIndex();
    } catch (error) {
      console.error('Background usage index failed:', error);
    } finally {
      backgroundRunning = false;
      if (backgroundQueued) {
        backgroundQueued = false;
        triggerBackgroundIndex();
      }
    }
  });
}
```

**防护机制**:
- 同一时刻只运行一个后台索引任务
- 重复触发时设置 `backgroundQueued` 标记
- 任务完成后检查队列，有需要则立即启动下一个
- 异常捕获防止进程崩溃

### 4. ✅ x-stale响应头
**位置**: `src/app/api/usage/events/route.ts:28, 92`

```typescript
// fire-and-forget：过期则后台重索引，本次请求先返回缓存数据
const stale = indexIfStale();
// ...
// 后台正在刷新时标记 stale，前端可据此提示
res.headers.set('x-stale', stale ? 'true' : 'false');
```

前端可根据此头部显示"数据正在刷新..."提示

### 5. ✅ ts单列索引
**位置**: `src/lib/usage/cache.ts:26`

```typescript
CREATE INDEX IF NOT EXISTS idx_events_ts_plain ON events(ts);
```

加速 `purgeExpired()` 的 `DELETE FROM events WHERE ts < ?` 查询

### 6. ✅ WAL模式 + busy_timeout
**位置**: `src/lib/usage/cache.ts:46-47`

```typescript
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA busy_timeout = 5000');
```

支持多进程/多连接同时访问，写冲突时等待而非立即失败

## 验证清单

- ✅ 保留策略: 默认90天，可配置7/30/90
- ✅ 自动清理: 每轮索引后执行purgeExpired()
- ✅ 异步索引: fire-and-forget模式，先返回缓存
- ✅ 并发守卫: backgroundRunning + backgroundQueued
- ✅ x-stale响应头: 标记数据刷新状态
- ✅ ts索引: 加速清理查询
- ✅ 异常容错: catch后不崩溃，记录日志

## 性能影响

### Before (同步索引)
- 请求耗时: 扫描时间 + 解析时间 + 插入时间（可能秒级）
- 用户体验: 首次访问慢，页面loading时间长
- 并发问题: 多请求同时触发扫描，重复工作

### After (异步索引)
- 请求耗时: 读缓存时间（毫秒级）
- 用户体验: 立即响应，x-stale提示刷新中
- 并发控制: 守卫机制，合并重复触发
- DB健康: 自动清理旧数据，稳定在90天窗口

## 测试建议

### 单元测试
创建 `src/lib/usage/cache.test.ts`:

```typescript
describe('UsageCache retention', () => {
  it('purges events older than USAGE_RETENTION_DAYS', () => {
    // 插入91天前的事件
    // 调用purgeExpired()
    // 验证旧事件被删除
  });
  
  it('preserves events within retention window', () => {
    // 插入30天前的事件
    // 调用purgeExpired()
    // 验证事件仍存在
  });
});

describe('indexer async', () => {
  it('triggerBackgroundIndex uses setImmediate', () => {
    // mock setImmediate
    // 验证异步调用
  });
  
  it('concurrent guard prevents duplicate runs', () => {
    // 触发多次triggerBackgroundIndex
    // 验证只执行一次，其余排队
  });
});
```

### E2E测试
```typescript
test('displays stale indicator when cache is old', async ({ page }) => {
  // 等待6分钟（超过5分钟窗口）
  // 访问 /usage
  // 检查响应头 x-stale: true
  // 验证UI显示"数据刷新中"
});
```

### 保留策略验证
```bash
# 设置7天保留
AIHOME_USAGE_RETENTION_DAYS=7 npm run dev

# 插入30天数据
# 触发索引
# 验证DB大小稳定在7天
```

## 结论

**P0-3 保留策略 + 异步化已完整实现**，代码质量高，架构合理。建议：
1. 添加单元测试覆盖purgeExpired和并发守卫
2. 添加E2E测试验证x-stale响应头
3. 监控DB大小，验证清理效果

## 下一步

可以直接进入 **P1-4 OpenClaw用量源**
