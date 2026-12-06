'use client';

import { useMemo, useState } from 'react';
import {
  Background,
  Controls,
  Handle,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import { FileCode2, Layers, LayoutTemplate, RotateCcw, Search, Settings2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import type { SelectedStoreGraphEntity } from '@/components/explorer/DetailPanel';
import { useDraggableGraph } from '@/lib/use-draggable-graph';
import type { ThemeInspectionData } from '@/types/store';

interface ThemeNodeData extends Record<string, unknown> {
  label: string;
  subtitle: string;
  badge?: string;
  accent: string;
}

function ThemeFlowNode({ data }: NodeProps<Node<ThemeNodeData>>) {
  return (
    <div className={`min-w-[200px] rounded-xl border bg-white px-3 py-2.5 shadow-xs ${data.accent}`}>
      <Handle type="target" position={Position.Left} className="!bg-slate-400" />
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs font-semibold text-slate-900">{data.label}</span>
        {data.badge && (
          <Badge variant="secondary" className="text-[10px]">
            {data.badge}
          </Badge>
        )}
      </div>
      <div className="mt-1 text-[11px] text-slate-500">{data.subtitle}</div>
      <Handle type="source" position={Position.Right} className="!bg-slate-400" />
    </div>
  );
}

const nodeTypes = { themeNode: ThemeFlowNode };

interface ThemeStructureViewProps {
  theme: ThemeInspectionData;
  activeTemplateName: string;
  onSelectTemplateName: (name: string) => void;
  onSelectEntity: (entity: SelectedStoreGraphEntity) => void;
}

export function ThemeStructureView({
  theme,
  activeTemplateName,
  onSelectTemplateName,
  onSelectEntity,
}: ThemeStructureViewProps) {
  const [subTab, setSubTab] = useState<'templates' | 'groups' | 'sections' | 'settings'>('templates');
  const [search, setSearch] = useState('');

  const selectedTemplate = useMemo(
    () =>
      theme.templates.find((t) => t.name === activeTemplateName) ??
      theme.templates.find((t) => t.name === 'index') ??
      theme.templates[0],
    [theme.templates, activeTemplateName]
  );

  const { computedNodes, computedEdges } = useMemo(() => {
    if (!selectedTemplate) return { computedNodes: [], computedEdges: [] };

    const flowNodes: Array<Node<ThemeNodeData>> = [
      {
        id: 'layout-theme',
        type: 'themeNode',
        position: { x: 20, y: 180 },
        data: {
          label: 'layout/theme.liquid',
          subtitle: 'Global shell · header & footer groups',
          badge: 'Layout',
          accent: 'border-slate-300',
        },
      },
      {
        id: `tpl-${selectedTemplate.name}`,
        type: 'themeNode',
        position: { x: 320, y: 180 },
        data: {
          label: selectedTemplate.fileName,
          subtitle: `${selectedTemplate.sections.length} configured sections`,
          badge: selectedTemplate.kind,
          accent: 'border-indigo-400 ring-2 ring-indigo-50',
        },
      },
    ];

    const flowEdges: Edge[] = [
      {
        id: 'e-layout-tpl',
        source: 'layout-theme',
        target: `tpl-${selectedTemplate.name}`,
        label: 'content_for_layout',
        style: { stroke: '#6366f1', strokeWidth: 1.5 },
      },
    ];

    selectedTemplate.sections.slice(0, 14).forEach((sec, idx) => {
      const nodeId = `sec-${sec.id}`;
      flowNodes.push({
        id: nodeId,
        type: 'themeNode',
        position: { x: 660, y: idx * 82 },
        data: {
          label: sec.type,
          subtitle: `${sec.blocksCount} block(s)${sec.disabled ? ' · disabled' : ''}`,
          badge: `#${idx + 1}`,
          accent: sec.disabled ? 'border-slate-200 opacity-60' : 'border-emerald-300',
        },
      });
      flowEdges.push({
        id: `e-tpl-${nodeId}`,
        source: `tpl-${selectedTemplate.name}`,
        target: nodeId,
        type: 'smoothstep',
        style: { stroke: sec.disabled ? '#cbd5e1' : '#10b981' },
      });
    });

    return { computedNodes: flowNodes, computedEdges: flowEdges };
  }, [selectedTemplate]);

  const { nodes, edges, onNodesChange, onEdgesChange, resetLayout } = useDraggableGraph(
    computedNodes,
    computedEdges
  );

  const filteredSections = useMemo(() => {
    const q = search.trim().toLowerCase();
    return theme.sections.filter(
      (s) => !q || s.type.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)
    );
  }, [theme.sections, search]);

  return (
    <div className="space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900">{theme.themeName}</h3>
            <Badge variant="verified">Optional Local Theme Inspection</Badge>
          </div>
          <p className="mt-0.5 font-mono text-xs text-slate-500">{theme.themePath}</p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            variant={subTab === 'templates' ? 'default' : 'outline'}
            onClick={() => setSubTab('templates')}
          >
            <LayoutTemplate className="h-3.5 w-3.5" /> Templates ({theme.templates.length})
          </Button>
          <Button
            size="sm"
            variant={subTab === 'groups' ? 'default' : 'outline'}
            onClick={() => setSubTab('groups')}
          >
            <Layers className="h-3.5 w-3.5" /> Section Groups ({theme.sectionGroups.length})
          </Button>
          <Button
            size="sm"
            variant={subTab === 'sections' ? 'default' : 'outline'}
            onClick={() => setSubTab('sections')}
          >
            <FileCode2 className="h-3.5 w-3.5" /> Sections ({theme.sections.length})
          </Button>
          <Button
            size="sm"
            variant={subTab === 'settings' ? 'default' : 'outline'}
            onClick={() => setSubTab('settings')}
          >
            <Settings2 className="h-3.5 w-3.5" /> Theme Settings ({theme.settingsSchema.length})
          </Button>
        </div>
      </div>

      {subTab === 'templates' && (
        <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
          <Card className="p-3 max-h-[600px] overflow-y-auto">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Templates
            </div>
            <div className="space-y-1">
              {theme.templates.map((tpl) => (
                <button
                  key={tpl.relativePath}
                  type="button"
                  onClick={() => {
                    onSelectTemplateName(tpl.name);
                    onSelectEntity({ kind: 'template', item: tpl });
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                    selectedTemplate?.name === tpl.name
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="truncate font-mono">{tpl.name}</span>
                  <span className="ml-2 shrink-0 text-[10px] opacity-75">
                    {tpl.sections.length}s
                  </span>
                </button>
              ))}
            </div>
          </Card>

          <div className="relative min-h-[560px] overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
            <div className="absolute right-3 top-3 z-10">
              <Button variant="outline" size="sm" onClick={resetLayout}>
                <RotateCcw className="h-3.5 w-3.5" /> Reset Layout
              </Button>
            </div>
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              nodesDraggable
              fitView
              fitViewOptions={{ padding: 0.2 }}
              onNodeClick={(_, node) => {
                if (node.id.startsWith('sec-')) {
                  const secDef = theme.sections.find((s) => s.type === node.data.label);
                  if (secDef) onSelectEntity({ kind: 'themeSection', item: secDef });
                } else if (selectedTemplate) {
                  onSelectEntity({ kind: 'template', item: selectedTemplate });
                }
              }}
            >
              <Background gap={20} size={1} color="#cbd5e1" />
              <Controls />
            </ReactFlow>
          </div>
        </div>
      )}

      {subTab === 'groups' && (
        <div className="grid gap-4 md:grid-cols-3">
          {theme.sectionGroups.map((group) => (
            <Card key={group.name} className="p-4">
              <div className="flex items-center justify-between">
                <h4 className="font-mono text-sm font-semibold text-slate-900">
                  {group.fileName}
                </h4>
                <Badge variant="outline">{group.groupType}</Badge>
              </div>
              <div className="mt-3 space-y-1.5">
                {group.sections.map((sec, idx) => (
                  <div
                    key={sec.id}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-medium">
                        {idx + 1}. {sec.type}
                      </span>
                      <span className="text-[11px] text-slate-500">{sec.blocksCount} blocks</span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}

      {subTab === 'sections' && (
        <div className="space-y-3">
          <div className="relative w-72">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Liquid sections..."
              className="pl-8"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredSections.map((sec) => (
              <Card
                key={sec.type}
                onClick={() => onSelectEntity({ kind: 'themeSection', item: sec })}
                className="cursor-pointer p-3.5 transition-colors hover:border-slate-300 hover:bg-slate-50"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">{sec.name}</span>
                  <Badge variant="secondary" className="text-[10px]">
                    {sec.blocks.length} blocks
                  </Badge>
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-slate-500">{sec.fileName}</div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {subTab === 'settings' && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {theme.settingsSchema.map((group) => (
            <Card key={group.name} className="p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900">{group.name}</span>
                <Badge variant="secondary">{group.settingsCount} settings</Badge>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
