'use client';

import { useState, useEffect } from 'react';
import { RefreshCw, Download, ExternalLink } from 'lucide-react';
import type { IntegrationStatus, ScanResult, DiscoveredAgent } from '@/lib/integrations/types';

export function IntegrationsTab() {
  const [status, setStatus] = useState<IntegrationStatus | null>(null);
  const [results, setResults] = useState<ScanResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  async function loadStatus() {
    setIsLoading(true);
    try {
      const res = await fetch('/api/integrations?action=status');
      const data = await res.json();
      setStatus(data);
    } catch (error) {
      console.error('Failed to load integration status:', error);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void loadStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function scanAll() {
    setIsLoading(true);
    try {
      // Clear cache first
      await fetch('/api/integrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });

      // Then scan
      const res = await fetch('/api/integrations');
      const data = await res.json();
      setResults(data.results || []);
      await loadStatus();
    } catch (error) {
      console.error('Failed to scan integrations:', error);
    } finally {
      setIsLoading(false);
    }
  }

  async function scanSource(source: string) {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/integrations?source=${source}`);
      const data = await res.json();
      setResults([data]);
    } catch (error) {
      console.error(`Failed to scan ${source}:`, error);
    } finally {
      setIsLoading(false);
    }
  }

  async function importAgent(agent: DiscoveredAgent) {
    try {
      // Import to workspace (similar to marketplace import)
      const workspaceRes = await fetch('/api/workspace/config');
      const { paths } = await workspaceRes.json();

      if (!paths || paths.length === 0) {
        alert('请先在设置中配置工作区路径');
        return;
      }

      const basePath = paths[0];
      const targetPath = `${basePath}/imported-agents/${agent.source}/${agent.id}.md`;

      // Create content from agent
      const content = `# ${agent.name}

${agent.description}

Source: ${agent.source}
Original Path: ${agent.sourcePath}

${agent.config ? JSON.stringify(agent.config, null, 2) : ''}
`;

      await fetch('/api/files', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: targetPath, content }),
      });

      alert(`成功导入 ${agent.name}！`);

      // Trigger rescan
      await fetch('/api/scan', { method: 'POST' });
    } catch (error) {
      console.error('Import failed:', error);
      alert('导入失败');
    }
  }

  if (!status) {
    return (
      <div className="p-8 text-center text-gray-600 dark:text-gray-400">
        <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-4" />
        加载中...
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="border-b dark:border-gray-700 p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
            IDE 生态集成
          </h2>
          <button
            onClick={scanAll}
            disabled={isLoading}
            className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            {isLoading ? '扫描中...' : '扫描全部'}
          </button>
        </div>
      </div>

      {/* IDE Status Cards */}
      <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Claude Code */}
        <div className="border dark:border-gray-700 rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-semibold text-gray-900 dark:text-white">Claude Code</h3>
            <span
              className={`px-2 py-1 text-xs rounded ${
                status['claude-code'].available
                  ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200'
                  : 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300'
              }`}
            >
              {status['claude-code'].available ? '可用' : '不可用'}
            </span>
          </div>
          <div className="text-sm text-gray-600 dark:text-gray-400 mb-3">
            发现 {status['claude-code'].agentCount} 个 agent
          </div>
          <button
            onClick={() => scanSource('claude-code')}
            disabled={isLoading}
            className="w-full px-3 py-2 text-sm border dark:border-gray-600 rounded hover:bg-gray-50 dark:hover:bg-gray-700"
          >
            扫描
          </button>
        </div>

        {/* Cursor */}
        <div className="border dark:border-gray-700 rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-semibold text-gray-900 dark:text-white">Cursor</h3>
            <span
              className={`px-2 py-1 text-xs rounded ${
                status.cursor.available
                  ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200'
                  : 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300'
              }`}
            >
              {status.cursor.available ? '可用' : '不可用'}
            </span>
          </div>
          <div className="text-sm text-gray-600 dark:text-gray-400 mb-3">
            发现 {status.cursor.agentCount} 个配置
          </div>
          <button
            onClick={() => scanSource('cursor')}
            disabled={isLoading}
            className="w-full px-3 py-2 text-sm border dark:border-gray-600 rounded hover:bg-gray-50 dark:hover:bg-gray-700"
          >
            扫描
          </button>
        </div>

        {/* Windsurf */}
        <div className="border dark:border-gray-700 rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-semibold text-gray-900 dark:text-white">Windsurf</h3>
            <span
              className={`px-2 py-1 text-xs rounded ${
                status.windsurf.available
                  ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200'
                  : 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300'
              }`}
            >
              {status.windsurf.available ? '可用' : '不可用'}
            </span>
          </div>
          <div className="text-sm text-gray-600 dark:text-gray-400 mb-3">
            发现 {status.windsurf.agentCount} 个配置
          </div>
          <button
            onClick={() => scanSource('windsurf')}
            disabled={isLoading}
            className="w-full px-3 py-2 text-sm border dark:border-gray-600 rounded hover:bg-gray-50 dark:hover:bg-gray-700"
          >
            扫描
          </button>
        </div>
      </div>

      {/* Results List */}
      {results.length > 0 && (
        <div className="flex-1 overflow-auto p-4">
          <h3 className="font-semibold text-gray-900 dark:text-white mb-4">扫描结果</h3>
          {results.map((result) => (
            <div key={result.source} className="mb-6">
              <div className="flex items-center gap-2 mb-3">
                <h4 className="font-medium text-gray-900 dark:text-white">{result.source}</h4>
                <span className="text-sm text-gray-600 dark:text-gray-400">
                  {result.agents.length} 个
                </span>
                <span className="text-xs text-gray-500 dark:text-gray-500">
                  {new Date(result.scannedAt).toLocaleString()}
                </span>
              </div>

              {result.error && (
                <div className="p-3 bg-red-50 dark:bg-red-900/20 text-red-800 dark:text-red-200 rounded mb-3 text-sm">
                  {result.error}
                </div>
              )}

              {result.agents.length === 0 && !result.error && (
                <div className="p-3 bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-400 rounded text-sm">
                  未发现配置
                </div>
              )}

              {result.agents.length > 0 && (
                <div className="space-y-2">
                  {result.agents.map((agent) => (
                    <div
                      key={agent.id}
                      className="border dark:border-gray-700 rounded p-3 hover:bg-gray-50 dark:hover:bg-gray-800"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <h5 className="font-medium text-gray-900 dark:text-white">
                              {agent.name}
                            </h5>
                            <span className="text-xs px-2 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200">
                              {agent.type}
                            </span>
                          </div>
                          <p className="text-sm text-gray-600 dark:text-gray-400 mb-2">
                            {agent.description}
                          </p>
                          <div className="text-xs text-gray-500 dark:text-gray-500 flex items-center gap-2">
                            <ExternalLink className="w-3 h-3" />
                            {agent.sourcePath}
                          </div>
                        </div>
                        <button
                          onClick={() => importAgent(agent)}
                          className="ml-4 px-3 py-1 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
