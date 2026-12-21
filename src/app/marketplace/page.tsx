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
      const workspaceRes = await fetch('/api/workspace/config');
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
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* Header */}
      <div className="bg-white dark:bg-gray-800 border-b dark:border-gray-700">
        <div className="max-w-7xl mx-auto px-4 py-6">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">
            Agent 市场
          </h1>
          <p className="text-gray-600 dark:text-gray-400">
            发现并导入高质量的 AI Agent 模板到您的工作区
          </p>

          {/* Search Bar */}
          <div className="mt-6">
            <input
              type="text"
              placeholder="搜索 agent 模板..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full px-4 py-2 border dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
            />
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="flex gap-8">
          {/* Sidebar - Categories */}
          <aside className="w-64 flex-shrink-0">
            <div className="bg-white dark:bg-gray-800 rounded-lg p-4 sticky top-4">
              <h2 className="font-semibold text-gray-900 dark:text-white mb-4">分类</h2>
              <nav className="space-y-2">
                <button
                  onClick={() => setSelectedCategory(null)}
                  className={`w-full text-left px-3 py-2 rounded transition-colors ${
                    selectedCategory === null
                      ? 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200'
                      : 'hover:bg-gray-100 dark:hover:bg-gray-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span>全部</span>
                    <span className="text-sm text-gray-500 dark:text-gray-400">
                      {templates.length}
                    </span>
                  </div>
                </button>

                {categories.map((category) => (
                  <button
                    key={category.id}
                    onClick={() => setSelectedCategory(category.id)}
                    className={`w-full text-left px-3 py-2 rounded transition-colors ${
                      selectedCategory === category.id
                        ? 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200'
                        : 'hover:bg-gray-100 dark:hover:bg-gray-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2">
                        <span>{category.icon}</span>
                        <span>{category.name}</span>
                      </span>
                      <span className="text-sm text-gray-500 dark:text-gray-400">
                        {category.count}
                      </span>
                    </div>
                  </button>
                ))}
              </nav>
            </div>
          </aside>

          {/* Main Content - Template Grid */}
          <main className="flex-1">
            {isLoading ? (
              <div className="text-center py-12 text-gray-600 dark:text-gray-400">
                加载中...
              </div>
            ) : templates.length === 0 ? (
              <div className="text-center py-12 text-gray-600 dark:text-gray-400">
                未找到匹配的模板
              </div>
            ) : (
              <>
                <div className="mb-4 text-sm text-gray-600 dark:text-gray-400">
                  找到 {templates.length} 个模板
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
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
