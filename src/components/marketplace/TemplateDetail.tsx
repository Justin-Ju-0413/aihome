'use client';

import { AgentTemplate } from '@/lib/marketplace';
import { useEffect, useState } from 'react';
import { Download, Star, X } from 'lucide-react';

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
    <div className="scrim fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="panel flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl shadow-2xl">
        {/* Header */}
        <div className="border-b border-divider p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <h2 className="font-heading text-xl font-bold tracking-tight text-heading">
                {template.name}
              </h2>
              <p className="mt-1.5 text-sm text-text-body">
                {template.description}
              </p>
            </div>
            <button
              onClick={onClose}
              aria-label="Close dialog"
              className="rounded-md p-1 text-muted transition-colors hover:bg-background hover:text-heading"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted">
            <span className="flex items-center gap-1.5">
              <span className="font-medium text-text-body">Type:</span>
              <span className="data rounded-full border border-card-border bg-background px-2 py-0.5 text-[11px] text-muted">
                {template.type}
              </span>
            </span>
            <span className="data flex items-center gap-1">
              <Star className="h-3.5 w-3.5" aria-hidden />
              {template.rating.toFixed(1)} Rating
            </span>
            <span className="data flex items-center gap-1">
              <Download className="h-3.5 w-3.5" aria-hidden />
              {template.usageCount} Downloads
            </span>
            <span className="data">by {template.author}</span>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {template.tags.map((tag) => (
              <span
                key={tag}
                className="data rounded-full border border-divider bg-background px-2 py-0.5 text-[11px] text-muted"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5">
          <div className="prose dark:prose-invert max-w-none">
            <pre className="panel-inset overflow-x-auto p-4 font-mono text-xs leading-relaxed text-text-body">
              <code>{template.content}</code>
            </pre>
          </div>

          {template.compatibility && (
            <div className="panel-inset mt-4 border-l-2 border-l-primary p-4">
              <h3 className="mb-1.5 font-heading text-sm font-semibold text-heading">Compatibility</h3>
              <p className="text-sm text-text-body">{template.compatibility}</p>
            </div>
          )}

          {template.dependencies && template.dependencies.length > 0 && (
            <div className="panel-inset mt-4 border-l-2 border-l-accent p-4">
              <h3 className="mb-1.5 font-heading text-sm font-semibold text-heading">Dependencies</h3>
              <ul className="data list-inside list-disc space-y-1 text-xs text-text-body">
                {template.dependencies.map((dep) => (
                  <li key={dep}>{dep}</li>
                ))}
              </ul>
            </div>
          )}

          {template.license && (
            <div className="mt-4 text-sm text-muted">
              <strong className="font-medium text-text-body">License:</strong> {template.license}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex gap-3 border-t border-divider p-4">
          <button
            onClick={onClose}
            className="btn btn-ghost px-4 py-2"
          >
            关闭
          </button>
          <button
            onClick={handleImport}
            disabled={isImporting}
            className="btn btn-primary flex-1 px-4 py-2"
          >
            {isImporting ? '导入中...' : '导入到工作区'}
          </button>
        </div>
      </div>
    </div>
  );
}
