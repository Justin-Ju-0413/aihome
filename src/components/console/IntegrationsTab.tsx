'use client';

import { useState, useEffect } from 'react';
import { RefreshCw, Download, ExternalLink } from 'lucide-react';
import type { IntegrationStatus, ScanResult, DiscoveredAgent } from '@/lib/integrations/types';

export function IntegrationsTab() {
  const [status, setStatus] = useState<IntegrationStatus | null>(null);
  const [results, setResults] = useState<ScanResult[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  async function loadStatus() {
    try {
      const res = await fetch('/api/integrations?action=status');
      if (!res.ok) throw new Error('Failed to load integration status');
      const data = await res.json();
      setStatus(data);
    } catch (error) {
      console.error('Failed to load integration status:', error);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    fetch('/api/integrations?action=status')
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load integration status');
        return res.json();
      })
      .then((data) => {
        if (!cancelled) setStatus(data);
      })
      .catch((error) => {
        console.error('Failed to load integration status:', error);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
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
      const workspaceRes = await fetch('/api/workspace');
      if (!workspaceRes.ok) throw new Error('Failed to load workspace configuration');
      const { paths } = await workspaceRes.json();

      if (!paths || paths.length === 0) {
        alert('请先在设置中配置工作区路径');
        return;
      }

      const basePath = paths[0];
      // 每个导入使用独立目录 + 扫描器识别的文件名，重新扫描后才能被工作区发现
      const safeId = String(agent.id).replace(/[^a-zA-Z0-9._-]/g, '_');
      const fileName = agent.type === 'skill' ? 'SKILL.md' : 'AGENTS.md';
      const targetPath = `${basePath}/imported-agents/${agent.source}/${safeId}/${fileName}`;

      // Create content from agent
      const content = `# ${agent.name}

${agent.description}

Source: ${agent.source}
Original Path: ${agent.sourcePath}

${agent.config ? JSON.stringify(agent.config, null, 2) : ''}
`;

      const writeRes = await fetch('/api/files', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: targetPath, content }),
      });
      if (!writeRes.ok) {
        const error = await writeRes.json().catch(() => ({}));
        throw new Error(error.error || 'Failed to write file');
      }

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
      <div className="p-8 text-center text-muted">
        <RefreshCw className="h-8 w-8 animate-spin mx-auto mb-4" />
        加载中...
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="border-b border-divider px-6 py-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-heading text-xl font-bold tracking-tight text-heading">
            IDE 生态集成
          </h2>
          <button
            onClick={scanAll}
            disabled={isLoading}
            className="btn btn-primary"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
            {isLoading ? '扫描中...' : '扫描全部'}
          </button>
        </div>
      </div>

      {/* IDE status cards */}
      <div className="p-6 grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Claude Code */}
        <div className="panel p-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-heading font-semibold text-heading">Claude Code</h3>
            <span
              className={`px-2 py-0.5 text-xs rounded-full ${
                status['claude-code'].available
                  ? 'bg-primary/10 text-primary'
                  : 'bg-muted/15 text-muted'
              }`}
            >
              {status['claude-code'].available ? '可用' : '不可用'}
            </span>
          </div>
          <div className="text-sm text-muted mb-3">
            发现 {status['claude-code'].agentCount} 个 agent
          </div>
          <button
            onClick={() => scanSource('claude-code')}
            disabled={isLoading}
            className="btn btn-ghost w-full px-3 py-2 text-sm"
          >
            扫描
          </button>
        </div>

        {/* Cursor */}
        <div className="panel p-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-heading font-semibold text-heading">Cursor</h3>
            <span
              className={`px-2 py-0.5 text-xs rounded-full ${
                status.cursor.available
                  ? 'bg-primary/10 text-primary'
                  : 'bg-muted/15 text-muted'
              }`}
            >
              {status.cursor.available ? '可用' : '不可用'}
            </span>
          </div>
          <div className="text-sm text-muted mb-3">
            发现 {status.cursor.agentCount} 个配置
          </div>
          <button
            onClick={() => scanSource('cursor')}
            disabled={isLoading}
            className="btn btn-ghost w-full px-3 py-2 text-sm"
          >
            扫描
          </button>
        </div>

        {/* Windsurf */}
        <div className="panel p-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-heading font-semibold text-heading">Windsurf</h3>
            <span
              className={`px-2 py-0.5 text-xs rounded-full ${
                status.windsurf.available
                  ? 'bg-primary/10 text-primary'
                  : 'bg-muted/15 text-muted'
              }`}
            >
              {status.windsurf.available ? '可用' : '不可用'}
            </span>
          </div>
          <div className="text-sm text-muted mb-3">
            发现 {status.windsurf.agentCount} 个配置
          </div>
          <button
            onClick={() => scanSource('windsurf')}
            disabled={isLoading}
            className="btn btn-ghost w-full px-3 py-2 text-sm"
          >
            扫描
          </button>
        </div>
      </div>

      {/* Results list */}
      {results.length > 0 && (
        <div className="flex-1 overflow-auto px-6 pb-6">
          <h3 className="font-heading text-base font-semibold text-heading mb-4">扫描结果</h3>
          {results.map((result) => (
            <div key={result.source} className="mb-6">
              <div className="flex items-center gap-2 mb-3">
                <h4 className="font-heading font-medium text-heading">{result.source}</h4>
                <span className="data text-sm text-muted">
                  {result.agents.length} 个
                </span>
                <span className="data text-xs text-muted">
                  {new Date(result.scannedAt).toLocaleString()}
                </span>
              </div>

              {result.error && (
                <div className="p-3 bg-accent/10 text-accent rounded-lg mb-3 text-sm">
                  {result.error}
                </div>
              )}

              {result.agents.length === 0 && !result.error && (
                <div className="panel-inset p-3 text-muted text-sm">
                  未发现配置
                </div>
              )}

              {result.agents.length > 0 && (
                <div className="space-y-2">
                  {result.agents.map((agent) => (
                    <div
                      key={agent.id}
                      className="panel p-3 hover:border-primary/40 transition-colors"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <h5 className="font-medium text-heading">
                              {agent.name}
                            </h5>
                            <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                              {agent.type}
                            </span>
                          </div>
                          <p className="text-sm text-muted mb-2">
                            {agent.description}
                          </p>
                          <div className="data text-xs text-muted flex items-center gap-2">
                            <ExternalLink className="h-3 w-3 shrink-0" />
                            {agent.sourcePath}
                          </div>
                        </div>
                        <button
                          onClick={() => importAgent(agent)}
                          className="btn btn-primary ml-4 p-2"
                        >
                          <Download className="h-4 w-4" />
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
