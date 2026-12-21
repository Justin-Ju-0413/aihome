# P0-2 价格表扩展 - 功能验证报告

## ✅ 实现状态：已完成

经过代码审查，P0-2的所有需求**已经在现有代码中实现**：

### 1. ✅ Provider前缀Fallback池
**位置**: `src/lib/usage/pricing.ts:25-31`

```typescript
export const PROVIDER_FALLBACK_PRICING: Array<{ prefix: string; pricing: ModelPricing }> = [
  { prefix: 'claude-', pricing: { ... } },
  { prefix: 'gpt-', pricing: { ... } },
  { prefix: 'deepseek-', pricing: { ... } },
  { prefix: 'glm-', pricing: { ... } },
  { prefix: 'gemini-', pricing: { ... } },
];
```

### 2. ✅ 5层Fallback逻辑
**位置**: `src/lib/usage/pricing.ts:76-87`

```typescript
export function getPricingWithStatus(model: string, ccSwitchPricing?: ...): {
  pricing: ModelPricing | null;
  source: PricingSource;
}
```

**优先级顺序**:
1. `override` - 用户自定义JSON (`data/pricing-override.json`)
2. `ccswitch` - CC Switch数据库动态定价
3. `bundled` - 内置定价表（9个常用模型）
4. `fallback` - Provider前缀匹配（5个provider）
5. `unknown` - 全部miss，返回null + 标记

### 3. ✅ 自定义Pricing覆盖
**位置**: `src/lib/usage/pricing.ts:35-60`

- 支持 `data/pricing-override.json` 或环境变量 `AIHOME_PRICING_OVERRIDE`
- 惰性加载 + mtime缓存（文件改动自动重读）
- 最高优先级

### 4. ✅ Unknown标记追踪
**位置**: `src/lib/usage/indexer.ts:31-35, 103`

```typescript
const unknownModels = new Set<string>();
const pricing = (model: string) => {
  const r = getPricingWithStatus(model, ccPricing);
  if (r.source === 'unknown') unknownModels.add(model);
  return r.pricing;
};
// ...
cache.setMeta('unknown_pricing_models', JSON.stringify([...unknownModels]));
```

### 5. ✅ UI显示"未知定价"标记
**位置**: `src/components/usage/UsageTable.tsx:66-70`

```tsx
{unknownPricingModels.includes(m.model) && (
  <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-700" 
        data-testid="unknown-pricing-badge">
    {t('usage.unknownPricing')}
  </span>
)}
```

**i18n翻译**:
- 英文: "Unknown pricing"
- 中文: "未知定价"

### 6. ✅ API传递
**位置**: `src/app/api/usage/events/route.ts:88-89`

```typescript
unknownPricingModels: safeJsonParseArray(cache.getMeta('unknown_pricing_models')),
```

**容错处理**: meta字段损坏时兜底空数组，避免500错误

## 验证清单

- ✅ Provider前缀池: 5个provider (claude/gpt/deepseek/glm/gemini)
- ✅ 5层fallback逻辑: override → ccswitch → bundled → fallback → unknown
- ✅ 自定义覆盖: 支持JSON文件 + mtime缓存
- ✅ Unknown标记: 索引时收集 + meta持久化
- ✅ UI显示: amber标记 + tooltip + i18n
- ✅ API传递: 安全解析 + 容错

## 测试建议

### 单元测试
创建 `src/lib/usage/pricing.test.ts`:

```typescript
describe('getPricingWithStatus', () => {
  it('layer 1: custom override', () => {
    // 测试override优先级
  });
  
  it('layer 2: ccswitch DB', () => {
    // 测试数据库定价
  });
  
  it('layer 3: bundled', () => {
    // 测试内置表
  });
  
  it('layer 4: provider fallback', () => {
    expect(getPricingWithStatus('claude-sonnet-5-9').source).toBe('fallback');
    expect(getPricingWithStatus('gpt-6').source).toBe('fallback');
  });
  
  it('layer 5: unknown', () => {
    expect(getPricingWithStatus('totally-unknown-model')).toEqual({
      pricing: null,
      source: 'unknown'
    });
  });
});
```

### E2E测试
在 `tests/usage.spec.ts` 中添加：

```typescript
test('displays unknown pricing badge', async ({ page }) => {
  // 创建使用未知模型的事件
  // 访问 /usage
  // 验证amber badge存在
  await expect(page.getByTestId('unknown-pricing-badge')).toBeVisible();
});
```

## 结论

**P0-2 价格表扩展已完整实现**，无需额外开发。建议：
1. 添加单元测试覆盖5层优先级
2. 添加E2E测试验证UI显示
3. 文档化 `data/pricing-override.json` 格式

## 下一步

可以直接进入 **P0-3 保留策略 + 异步化**
