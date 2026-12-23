'use client';

import { useState, useEffect } from 'react';
import { AgentTemplate, MarketplaceCategory } from '@/lib/marketplace';
import { TemplateCard } from '@/components/marketplace/TemplateCard';
import { TemplateDetail } from '@/components/marketplace/TemplateDetail';

export default function MarketplacePage() {
  const [templates, setTemplates] = useState<AgentTemplate[]>([]);
  const [categories, setCategories] = useState<MarketplaceCategory[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState<AgentTemplate | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      setIsLoading(true);
      try {
        // Load categories
        const categoriesRes = await fetch('/api/marketplace?action=categories');
        const categoriesData = await categoriesRes.json();
        setCategories(categoriesData);

        // Load templates
        let url = '/api/marketplace';
        if (searchQuery) {
          url += `?q=${encodeURIComponent(searchQuery)}`;
        } else if (selectedCategory) {
          url += `?category=${selectedCategory}`;
        }

        const templatesRes = await fetch(url);
        const templatesData = await templatesRes.json();
        setTemplates(templatesData);
      } catch (error) {
        console.error('Failed to load marketplace data:', error);
      } finally {
        setIsLoading(false);
      }
    }

    loadData();
  }, [selectedCategory, searchQuery]);

  async function handleImport(template: AgentTemplate) {
    try {
      // Get template content
      const response = await fetch('/api/marketplace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ templateId: template.id })
      });

      if (!response.ok) {
        throw new Error('Failed to fetch template');
      }

      const { template: templateData } = await response.json();

      // Get workspace config to determine target path
      const workspaceRes = await fetch('/api/workspace');
      if (!workspaceRes.ok) {
        throw new Error('Failed to load workspace configuration');
      }
      const { paths } = await workspaceRes.json();

      if (!paths || paths.length === 0) {
        alert('请先在设置中配置工作区路径');
        return;
      }

      // Use first workspace path as base
      const basePath = paths[0];
      const targetDir = `${basePath}/marketplace-imports/${template.id}`;
      const targetPath = `${targetDir}/${templateData.fileName}`;

      // Write the file using existing files API (PUT)
      const writeRes = await fetch('/api/files', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: targetPath,
          content: templateData.content
        })
      });

      if (!writeRes.ok) {
        const error = await writeRes.json();
        throw new Error(error.error || 'Failed to write file');
      }

      alert(`成功导入 ${template.name}！\n文件位置: ${targetPath}`);

      // Trigger a rescan
      await fetch('/api/scan', { method: 'POST' });
    } catch (error) {
      console.error('Import failed:', error);
      alert(`导入失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-6 py-8">
      {/* Header */}
      <header className="mb-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-heading text-2xl font-bold tracking-tight text-heading">
              Agent 市场
            </h1>
            <p className="mt-1 text-sm text-muted">
              发现并导入高质量的 AI Agent 模板到您的工作区
            </p>
          </div>
        </div>

        {/* Search Bar */}
        <div className="mt-5">
          <input
            type="text"
            placeholder="搜索 agent 模板..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="field w-full px-3 py-2 text-sm"
          />
        </div>
      </header>

      <div className="flex flex-col gap-6 md:flex-row">
        {/* Sidebar - Categories */}
        <aside className="w-full shrink-0 md:w-56">
          <div className="panel sticky top-4 p-4">
            <h2 className="mb-3 font-heading text-sm font-semibold text-heading">分类</h2>
            <nav className="space-y-1">
              <button
                onClick={() => setSelectedCategory(null)}
                className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-sm transition-colors ${
                  selectedCategory === null
                    ? 'bg-primary/10 font-medium text-primary'
                    : 'text-text-body hover:bg-primary/5 hover:text-primary'
                }`}
              >
                <span>全部</span>
                <span className="data text-xs text-muted">
                  {templates.length}
                </span>
              </button>

              {categories.map((category) => (
                <button
                  key={category.id}
                  onClick={() => setSelectedCategory(category.id)}
                  className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-sm transition-colors ${
                    selectedCategory === category.id
                      ? 'bg-primary/10 font-medium text-primary'
                      : 'text-text-body hover:bg-primary/5 hover:text-primary'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span>{category.icon}</span>
                    <span>{category.name}</span>
                  </span>
                  <span className="data text-xs text-muted">
                    {category.count}
                  </span>
                </button>
              ))}
            </nav>
          </div>
        </aside>

        {/* Main Content - Template Grid */}
        <main className="min-w-0 flex-1">
          {isLoading ? (
            <div className="panel-inset px-4 py-12 text-center text-sm text-muted">
              加载中...
            </div>
          ) : templates.length === 0 ? (
            <div className="panel-inset px-4 py-12 text-center text-sm text-muted">
              未找到匹配的模板
            </div>
          ) : (
            <>
              <div className="data mb-3 text-xs text-muted">
                找到 {templates.length} 个模板
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {templates.map((template) => (
                  <TemplateCard
                    key={template.id}
                    template={template}
                    onImport={handleImport}
                    onView={setSelectedTemplate}
                  />
                ))}
              </div>
            </>
          )}
        </main>
      </div>

      {/* Template Detail Modal */}
      {selectedTemplate && (
        <TemplateDetail
          template={selectedTemplate}
          onClose={() => setSelectedTemplate(null)}
          onImport={handleImport}
        />
      )}
    </div>
  );
}
