'use client';

import { AgentTemplate } from '@/lib/marketplace';
import { useEffect, useState } from 'react';

interface TemplateDetailProps {
  template: AgentTemplate;
  onClose: () => void;
  onImport: (template: AgentTemplate) => void;
}

export function TemplateDetail({ template, onClose, onImport }: TemplateDetailProps) {
  const [isImporting, setIsImporting] = useState(false);

  useEffect(() => {
    // Prevent body scroll when modal is open
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, []);

  const handleImport = async () => {
    setIsImporting(true);
    try {
      await onImport(template);
      onClose();
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black bg-opacity-50">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-6 border-b dark:border-gray-700">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
                {template.name}
              </h2>
              <p className="text-gray-600 dark:text-gray-400 mt-2">
                {template.description}
              </p>
            </div>
            <button
              onClick={onClose}
              className="ml-4 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="flex items-center gap-6 mt-4 text-sm">
            <span className="flex items-center gap-1">
              <span className="font-semibold">Type:</span>
              <span className="px-2 py-1 rounded bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200">
                {template.type}
              </span>
            </span>
            <span>⭐ {template.rating.toFixed(1)} Rating</span>
            <span>📥 {template.usageCount} Downloads</span>
            <span className="text-gray-600 dark:text-gray-400">by {template.author}</span>
          </div>

          <div className="flex flex-wrap gap-2 mt-3">
            {template.tags.map((tag) => (
              <span
                key={tag}
                className="text-xs px-2 py-1 rounded bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          <div className="prose dark:prose-invert max-w-none">
            <pre className="bg-gray-50 dark:bg-gray-900 p-4 rounded-lg overflow-x-auto text-sm">
              <code>{template.content}</code>
            </pre>
          </div>

          {template.compatibility && (
            <div className="mt-6 p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
              <h3 className="font-semibold text-gray-900 dark:text-white mb-2">Compatibility</h3>
              <p className="text-sm text-gray-700 dark:text-gray-300">{template.compatibility}</p>
            </div>
          )}

          {template.dependencies && template.dependencies.length > 0 && (
            <div className="mt-4 p-4 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg">
              <h3 className="font-semibold text-gray-900 dark:text-white mb-2">Dependencies</h3>
              <ul className="list-disc list-inside text-sm text-gray-700 dark:text-gray-300">
                {template.dependencies.map((dep) => (
                  <li key={dep}>{dep}</li>
                ))}
              </ul>
            </div>
          )}

          {template.license && (
            <div className="mt-4 text-sm text-gray-600 dark:text-gray-400">
              <strong>License:</strong> {template.license}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-6 border-t dark:border-gray-700 flex gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
          >
            关闭
          </button>
          <button
            onClick={handleImport}
            disabled={isImporting}
            className="flex-1 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {isImporting ? '导入中...' : '导入到工作区'}
          </button>
        </div>
      </div>
    </div>
  );
}
