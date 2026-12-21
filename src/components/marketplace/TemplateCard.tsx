'use client';

import { AgentTemplate } from '@/lib/marketplace';
import { useState } from 'react';

interface TemplateCardProps {
  template: AgentTemplate;
  onImport: (template: AgentTemplate) => void;
  onView: (template: AgentTemplate) => void;
}

export function TemplateCard({ template, onImport, onView }: TemplateCardProps) {
  const [isImporting, setIsImporting] = useState(false);

  const handleImport = async () => {
    setIsImporting(true);
    try {
      await onImport(template);
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="border rounded-lg p-4 hover:shadow-lg transition-shadow bg-white dark:bg-gray-800">
      <div className="flex items-start justify-between mb-2">
        <div className="flex-1">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
            {template.name}
          </h3>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            {template.description}
          </p>
        </div>
        <span className="ml-2 px-2 py-1 text-xs rounded-full bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200">
          {template.type}
        </span>
      </div>

      <div className="flex flex-wrap gap-1 mb-3">
        {template.tags.slice(0, 3).map((tag) => (
          <span
            key={tag}
            className="text-xs px-2 py-1 rounded bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300"
          >
            {tag}
          </span>
        ))}
      </div>

      <div className="flex items-center justify-between text-sm text-gray-600 dark:text-gray-400 mb-3">
        <div className="flex items-center gap-4">
          <span>⭐ {template.rating.toFixed(1)}</span>
          <span>📥 {template.usageCount}</span>
        </div>
        <span className="text-xs">{template.author}</span>
      </div>

      <div className="flex gap-2">
        <button
          onClick={() => onView(template)}
          className="flex-1 px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
        >
          查看详情
        </button>
        <button
          onClick={handleImport}
          disabled={isImporting}
          className="flex-1 px-3 py-2 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {isImporting ? '导入中...' : '导入'}
        </button>
      </div>
    </div>
  );
}
