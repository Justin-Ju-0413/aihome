'use client';

import { AgentTemplate } from '@/lib/marketplace';
import { useState } from 'react';
import { Download, Star } from 'lucide-react';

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
    <div className="panel flex flex-col p-4 transition-colors hover:border-primary/60">
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="font-heading text-base font-semibold tracking-tight text-heading">
            {template.name}
          </h3>
          <p className="mt-1 text-sm text-text-body">
            {template.description}
          </p>
        </div>
        <span className="data ml-2 shrink-0 rounded-full border border-card-border bg-background px-2 py-0.5 text-[11px] text-muted">
          {template.type}
        </span>
      </div>

      <div className="mb-3 flex flex-wrap gap-1.5">
        {template.tags.slice(0, 3).map((tag) => (
          <span
            key={tag}
            className="data rounded-full border border-divider bg-background px-2 py-0.5 text-[11px] text-muted"
          >
            {tag}
          </span>
        ))}
      </div>

      <div className="mb-3 flex items-center justify-between text-xs text-muted">
        <div className="data flex items-center gap-4">
          <span className="flex items-center gap-1">
            <Star className="h-3.5 w-3.5" aria-hidden />
            {template.rating.toFixed(1)}
          </span>
          <span className="flex items-center gap-1">
            <Download className="h-3.5 w-3.5" aria-hidden />
            {template.usageCount}
          </span>
        </div>
        <span className="data truncate text-[11px]">{template.author}</span>
      </div>

      <div className="mt-auto flex gap-2">
        <button
          onClick={() => onView(template)}
          className="btn btn-ghost flex-1 whitespace-nowrap px-3 py-1.5 text-sm"
        >
          查看详情
        </button>
        <button
          onClick={handleImport}
          disabled={isImporting}
          className="btn btn-primary flex-1 whitespace-nowrap px-3 py-1.5 text-sm"
        >
          {isImporting ? '导入中...' : '导入'}
        </button>
      </div>
    </div>
  );
}
