import { defineConfig } from 'vitest/config';
import path from 'path';
import os from 'os';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/lib/**/*.test.ts', 'src/components/**/*.test.tsx'],
    setupFiles: ['src/lib/__tests__/setup-act.ts'],
    // workbench 加密主密钥（测试不触 Keychain；生产用 Keychain/env）
    env: {
      AIHOME_WORKBENCH_ENC_KEY: 'test-master-key',
      // 隔离扫描缓存：每次运行使用独立临时目录，避免读写真实 ~/.aihome/scan-cache 或跨次运行串扰
      AIHOME_SCAN_CACHE_DIR: path.join(os.tmpdir(), `aihome-vitest-scan-cache-${process.pid}-${Date.now()}`),
      // 隔离工作区配置：避免本地 .aihome/config.json 影响依赖默认工作区（<repo>/data）的测试
      AIHOME_CONFIG_DIR: path.join(os.tmpdir(), `aihome-vitest-config-${process.pid}-${Date.now()}`),
      // 隔离监控数据（invocations.json / metrics.json）：测试不写入真实 ~/.aihome
      AIHOME_MONITORING_DIR: path.join(os.tmpdir(), `aihome-vitest-monitoring-${process.pid}-${Date.now()}`),
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
});
