'use client';

import { useCallback, useEffect, type CSSProperties } from 'react';
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  Connection,
  Edge,
  Node,
  NodeProps,
  MarkerType,
  Handle,
  Position,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import dagre from 'dagre';
import { useAppStore } from '@/stores/app-store';
import type { AgentNode, AgentRelation } from '@/lib/types';
import { toast } from 'sonner';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const nodeWidth = 250;
const nodeHeight = 112;

type EdgeStyle = { stroke: string; strokeWidth: number; strokeDasharray?: string };

// Field Index palette: mint signal (primary), vermilion (accent), secondary, muted
const edgeStyles: Record<string, EdgeStyle> = {
  calls: { stroke: 'var(--color-primary)', strokeWidth: 1.75 },
  depends: { stroke: 'var(--color-accent)', strokeWidth: 1.5, strokeDasharray: '5 4' },
  extends: { stroke: 'var(--color-secondary)', strokeWidth: 2 },
  references: { stroke: 'var(--color-text-muted)', strokeWidth: 1.25, strokeDasharray: '2 4' },
};

// Theme React Flow internals with the app's palette (light + dark aware)
const flowStyle = {
  '--xy-background-color': 'transparent',
  '--xy-attribution-background-color': 'transparent',
  '--xy-controls-button-background-color': 'var(--color-card-bg)',
  '--xy-controls-button-background-color-hover': 'var(--color-code-bg)',
  '--xy-controls-button-color': 'var(--color-text-body)',
  '--xy-controls-button-color-hover': 'var(--color-primary)',
  '--xy-controls-button-border-color': 'var(--color-divider)',
  '--xy-controls-box-shadow': 'none',
  '--xy-selection-background-color': 'color-mix(in srgb, var(--color-primary) 10%, transparent)',
  '--xy-selection-border': '1px dashed var(--color-primary)',
  '--xy-connectionline-stroke': 'var(--color-primary)',
  '--xy-connectionline-stroke-width': '1.5',
  '--xy-handle-background-color': 'var(--color-primary)',
  '--xy-handle-border-color': 'var(--color-card-bg)',
  '--xy-edge-label-background-color': 'var(--color-card-bg)',
  '--xy-edge-label-color': 'var(--color-text-muted)',
} as CSSProperties;

interface AgentNodeData extends Record<string, unknown> {
  label: string;
  type: 'agent' | 'skill';
  description: string;
  fileCount: number;
}

function getLayoutedElements(nodes: Node[], edges: Edge[], direction = 'TB') {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: direction, nodesep: 80, ranksep: 100 });

  nodes.forEach((node) => {
    g.setNode(node.id, { width: nodeWidth, height: nodeHeight });
  });

  edges.forEach((edge) => {
    g.setEdge(edge.source, edge.target);
  });

  dagre.layout(g);

  const layoutedNodes = nodes.map((node) => {
    const nodeWithPosition = g.node(node.id);
    return {
      ...node,
      position: {
        x: nodeWithPosition.x - nodeWidth / 2,
        y: nodeWithPosition.y - nodeHeight / 2,
      },
    };
  });

  return { nodes: layoutedNodes, edges };
}

function agentToNode(agent: AgentNode): Node<AgentNodeData> {
  return {
    id: agent.id,
    type: 'agentNode',
    position: { x: 0, y: 0 },
    data: {
      label: agent.name,
      type: agent.type,
      description: agent.description,
      fileCount: agent.associatedFiles.total,
    },
  };
}

function relationToEdge(relation: AgentRelation, labelFor: (type: string) => string): Edge {
  const style = edgeStyles[relation.type] || edgeStyles.calls;

  return {
    id: relation.id,
    source: relation.source,
    target: relation.target,
    label: labelFor(relation.type),
    markerEnd: { type: MarkerType.ArrowClosed, color: style.stroke, width: 14, height: 14 },
    style: { ...style },
    labelStyle: { fontSize: 11, fill: 'var(--color-text-muted)', fontFamily: 'var(--font-code)' },
    labelBgStyle: { fill: 'var(--color-card-bg)', fillOpacity: 0.95 },
    labelBgPadding: [6, 3] as [number, number],
    labelBgBorderRadius: 4,
  };
}

// Custom node component
function AgentNodeComponent({ data, selected }: NodeProps<Node<AgentNodeData>>) {
  const { t } = useI18n();
  const isSkill = data.type === 'skill';
  const accentColor = isSkill ? 'var(--color-accent)' : 'var(--color-primary)';

  return (
    <div
      className={cn(
        'panel py-3 px-3.5 w-[220px] transition-colors duration-150',
        selected ? 'border-primary' : isSkill ? 'hover:border-accent/60' : 'hover:border-primary/60',
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        style={{ width: 8, height: 8, background: accentColor, border: '1.5px solid var(--color-card-bg)' }}
      />
      <Handle
        type="source"
        position={Position.Right}
        style={{ width: 8, height: 8, background: accentColor, border: '1.5px solid var(--color-card-bg)' }}
      />
      <div className="flex items-center gap-1.5">
        <span aria-hidden className="h-1.5 w-1.5 rounded-[2px]" style={{ backgroundColor: accentColor }} />
        <span
          className={cn(
            'data rounded-[4px] border px-1.5 py-0.5 text-[10px] font-medium leading-none',
            isSkill ? 'border-accent/40 text-accent' : 'border-primary/40 text-primary',
          )}
        >
          {isSkill ? t('graph.page.legendSkill') : t('graph.page.legendAgent')}
        </span>
      </div>
      <div className="mt-1.5 font-heading font-semibold text-sm leading-snug text-heading">{data.label}</div>
      {data.description && (
        <div className="mt-0.5 text-xs leading-relaxed text-text-body line-clamp-2">{data.description}</div>
      )}
      {data.fileCount > 0 && (
        <div className="data mt-1.5 text-[11px] text-muted">{t('board.agent.filesCount', { count: data.fileCount })}</div>
      )}
    </div>
  );
}

const nodeTypes = { agentNode: AgentNodeComponent };

export default function AgentGraphInner() {
  const { agents, relations, setAgents, setRelations } = useAppStore();
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const { t } = useI18n();
  const labelFor = useCallback((type: string) => {
    switch (type) {
      case 'calls': return t('graph.page.legendCalls');
      case 'depends': return t('graph.page.legendDepends');
      case 'extends': return t('graph.page.legendExtends');
      case 'references': return t('graph.page.legendReferences');
      default: return type;
    }
  }, [t]);

  const loadAgents = useCallback(async () => {
    try {
      const res = await fetch('/api/agents');
      const data = await res.json();
      setAgents(data);
    } catch {
      toast.error(t('graph.page.loadFailed'));
    }
  }, [setAgents, t]);

  const loadRelations = useCallback(async () => {
    try {
      const res = await fetch('/api/relations');
      const data = await res.json();
      setRelations(data);
    } catch {
      console.error('Failed to load relations');
    }
  }, [setRelations]);

  useEffect(() => {
    loadAgents();
    loadRelations();
  }, [loadAgents, loadRelations]);

  useEffect(() => {
    if (agents.length > 0) {
      const flowNodes = agents.map(agentToNode);

      // Auto-detected dependencies (from agent.dependencies) become 'depends'
      // edges, alongside any manually authored relations.
      const autoRelations: AgentRelation[] = agents.flatMap(a =>
        a.dependencies.map(depId => ({
          id: `dep-${a.id}-${depId}`,
          source: a.id,
          target: depId,
          type: 'depends' as const,
          label: 'depends',
        }))
      );
      const seen = new Set<string>();
      const deduped = [...relations, ...autoRelations].filter(r => {
        const key = `${r.source}->${r.target}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      const flowEdges = deduped.map((r) => relationToEdge(r, labelFor));

      const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(flowNodes, flowEdges);
      setNodes(layoutedNodes);
      setEdges(layoutedEdges);
    }
  }, [agents, relations, setNodes, setEdges, labelFor]);

  const onConnect = useCallback(async (connection: Connection) => {
    const newRelation: AgentRelation = {
      id: `${connection.source}-${connection.target}`,
      source: connection.source!,
      target: connection.target!,
      type: 'calls',
      label: 'calls',
    };

    const updatedRelations = [...relations, newRelation];
    setRelations(updatedRelations);

    // Save to server
    try {
      await fetch('/api/relations', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedRelations)
      });
    } catch {
      toast.error(t('graph.page.saveRelationFailed'));
    }

    setEdges((eds) => addEdge(relationToEdge(newRelation, labelFor), eds));
  }, [relations, setRelations, setEdges, t, labelFor]);

  return (
    <div className="panel w-full h-full overflow-hidden">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        nodeTypes={nodeTypes}
        style={flowStyle}
        fitView
        attributionPosition="bottom-left"
      >
        <Background
          variant={BackgroundVariant.Dots}
          color="var(--color-card-border)"
          gap={24}
          size={1.5}
        />
        <Controls
          style={{
            borderRadius: 8,
            overflow: 'hidden',
            border: '1px solid var(--color-card-border)',
            boxShadow: 'none',
          }}
        />
        <MiniMap
          nodeColor={(n) => (n.data?.type === 'skill' ? 'var(--color-accent)' : 'var(--color-primary)')}
          nodeStrokeColor="transparent"
          nodeBorderRadius={3}
          bgColor="var(--color-code-bg)"
          maskColor="color-mix(in srgb, var(--color-bg-base) 55%, transparent)"
          maskStrokeColor="var(--color-card-border)"
          style={{
            border: '1px solid var(--color-card-border)',
            borderRadius: 8,
          }}
        />
      </ReactFlow>
    </div>
  );
}
