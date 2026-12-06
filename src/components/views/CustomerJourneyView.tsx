'use client';

import { useMemo, useState } from 'react';
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import { CheckCircle2, HelpCircle, Map as MapIcon, RotateCcw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { SelectedStoreGraphEntity } from '@/components/explorer/DetailPanel';
import { useDraggableGraph } from '@/lib/use-draggable-graph';
import type { StoreGraphSnapshot } from '@/types/storegraph';

interface FlowNodeData extends Record<string, unknown> {
  label: string;
  subtitle: string;
  observed: boolean;
  kindLabel: string;
}

function JourneyStageNode({ data }: NodeProps<Node<FlowNodeData>>) {
  return (
    <div
      className={`w-[245px] cursor-grab active:cursor-grabbing rounded-xl border bg-white p-3.5 shadow-xs transition-shadow hover:shadow-md ${
        data.observed ? 'border-emerald-200' : 'border-amber-200'
      }`}
    >
      <Handle id="left" type="target" position={Position.Left} className="!h-2.5 !w-2.5 !border-2 !border-white !bg-slate-400 hover:!bg-indigo-600" />
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-semibold text-slate-900">{data.label}</span>
        {data.observed ? (
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
        ) : (
          <HelpCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
        )}
      </div>
      <p className="mt-1 text-[11px] text-slate-600">{data.subtitle}</p>
      <div className="mt-2.5 flex items-center justify-between">
        <Badge variant={data.observed ? 'verified' : 'inferred'}>
          {data.observed ? 'Observed' : 'Inferred'}
        </Badge>
        <span className="text-[10px] uppercase tracking-wider text-slate-400">
          {data.kindLabel}
        </span>
      </div>
      <Handle id="right" type="source" position={Position.Right} className="!h-2.5 !w-2.5 !border-2 !border-white !bg-slate-400 hover:!bg-indigo-600" />
    </div>
  );
}

const nodeTypes = { journeyStage: JourneyStageNode };

interface CustomerJourneyViewProps {
  snapshot: StoreGraphSnapshot;
  onSelectEntity: (entity: SelectedStoreGraphEntity) => void;
}

export function CustomerJourneyView({ snapshot, onSelectEntity }: CustomerJourneyViewProps) {
  const [filter, setFilter] = useState<'all' | 'observed' | 'inferred'>('all');
  const [showMinimap, setShowMinimap] = useState(false);

  const { computedNodes, computedEdges, observedCount, inferredCount } = useMemo(() => {
    const landingPages = snapshot.pages.filter((p) => p.pageType === 'category_landing');
    const staticPages = snapshot.pages.filter((p) => p.pageType === 'static_page');
    const headerMenu = snapshot.navigationMenus.find((m) => m.location === 'header');
    const footerMenu = snapshot.navigationMenus.find((m) => m.location === 'footer');

    // Wide spacing so edge labels never collide with adjacent node cards
    const flowNodes: Array<Node<FlowNodeData>> = [
      {
        id: 'jn-home',
        type: 'journeyStage',
        position: { x: 20, y: 270 },
        data: {
          label: 'Storefront Homepage',
          subtitle: snapshot.store.origin,
          observed: snapshot.pages.some((p) => p.pageType === 'homepage'),
          kindLabel: 'Entry',
        },
      },
      {
        id: 'jn-header',
        type: 'journeyStage',
        position: { x: 400, y: 20 },
        data: {
          label: 'Header & Dropdown Menus',
          subtitle: `${headerMenu?.items.length ?? 0} extracted menu link(s)`,
          observed: Boolean(headerMenu),
          kindLabel: 'Navigation',
        },
      },
      {
        id: 'jn-sections',
        type: 'journeyStage',
        position: { x: 400, y: 190 },
        data: {
          label: 'Homepage Featured Sections',
          subtitle: `${snapshot.homepageSections.length} section block(s)`,
          observed: snapshot.homepageSections.length > 0,
          kindLabel: 'Merchandising',
        },
      },
      {
        id: 'jn-landing',
        type: 'journeyStage',
        position: { x: 400, y: 360 },
        data: {
          label: 'Landing & Campaign Pages',
          subtitle: `${landingPages.length} discovered landing page(s)`,
          observed: landingPages.length > 0,
          kindLabel: 'Landing',
        },
      },
      {
        id: 'jn-footer',
        type: 'journeyStage',
        position: { x: 400, y: 530 },
        data: {
          label: 'Footer & Static Info',
          subtitle: `${footerMenu?.items.length ?? 0} footer links · ${staticPages.length} info pages`,
          observed: Boolean(footerMenu) || staticPages.length > 0,
          kindLabel: 'Footer / Info',
        },
      },
      {
        id: 'jn-collections',
        type: 'journeyStage',
        position: { x: 800, y: 150 },
        data: {
          label: 'Discovered Collections',
          subtitle: `${snapshot.collections.length} collection(s) crawled`,
          observed: snapshot.collections.length > 0,
          kindLabel: 'Collection',
        },
      },
      {
        id: 'jn-blogs',
        type: 'journeyStage',
        position: { x: 800, y: 470 },
        data: {
          label: 'Blogs & Articles',
          subtitle: `${snapshot.blogs.length} blog(s) · ${snapshot.articles.length} article(s)`,
          observed: snapshot.blogs.length > 0,
          kindLabel: 'Editorial',
        },
      },
      {
        id: 'jn-products',
        type: 'journeyStage',
        position: { x: 1180, y: 150 },
        data: {
          label: 'Canonical Products',
          subtitle: `${snapshot.products.length} deduplicated product(s)`,
          observed: snapshot.products.length > 0,
          kindLabel: 'Product',
        },
      },
      {
        id: 'jn-vendors',
        type: 'journeyStage',
        position: { x: 1180, y: 390 },
        data: {
          label: 'Vendors / Brands',
          subtitle: `${snapshot.vendors.length} exposed vendor(s)`,
          observed: snapshot.vendors.length > 0,
          kindLabel: 'Vendor',
        },
      },
    ];

    const rawEdges: Array<{
      id: string;
      source: string;
      target: string;
      label: string;
      observed: boolean;
    }> = [
      { id: 'e1', source: 'jn-home', target: 'jn-header', label: 'NAVIGATES_TO', observed: Boolean(headerMenu) },
      { id: 'e2', source: 'jn-home', target: 'jn-sections', label: 'FEATURED_IN', observed: snapshot.homepageSections.length > 0 },
      { id: 'e3', source: 'jn-home', target: 'jn-landing', label: 'LINKS_TO', observed: landingPages.length > 0 },
      { id: 'e4', source: 'jn-home', target: 'jn-footer', label: 'NAVIGATES_TO', observed: Boolean(footerMenu) },
      {
        id: 'e5',
        source: 'jn-header',
        target: 'jn-collections',
        label: 'NAVIGATES_TO',
        observed: snapshot.relationships.some((r) => r.type === 'NAVIGATES_TO' && r.targetType === 'Collection'),
      },
      {
        id: 'e6',
        source: 'jn-sections',
        target: 'jn-collections',
        label: 'FEATURED_IN',
        observed: snapshot.relationships.some((r) => r.type === 'FEATURED_IN' && r.sourceType === 'Collection'),
      },
      {
        id: 'e7',
        source: 'jn-sections',
        target: 'jn-products',
        label: 'FEATURED_IN',
        observed: snapshot.relationships.some((r) => r.type === 'FEATURED_IN' && r.sourceType === 'Product'),
      },
      {
        id: 'e8',
        source: 'jn-landing',
        target: 'jn-collections',
        label: 'LINKS_TO (funnel)',
        observed: false,
      },
      {
        id: 'e9',
        source: 'jn-footer',
        target: 'jn-blogs',
        label: 'LINKS_TO',
        observed: snapshot.blogs.length > 0,
      },
      {
        id: 'e10',
        source: 'jn-collections',
        target: 'jn-products',
        label: 'CONTAINS_PRODUCT',
        observed: snapshot.relationships.some((r) => r.type === 'CONTAINS_PRODUCT'),
      },
      {
        id: 'e11',
        source: 'jn-products',
        target: 'jn-vendors',
        label: 'SOLD_BY_VENDOR',
        observed: snapshot.relationships.some((r) => r.type === 'SOLD_BY_VENDOR'),
      },
      {
        id: 'e12',
        source: 'jn-collections',
        target: 'jn-vendors',
        label: 'Inferred brand discovery',
        observed: false,
      },
    ];

    const filtered = rawEdges.filter((e) => {
      if (filter === 'observed') return e.observed;
      if (filter === 'inferred') return !e.observed;
      return true;
    });

    const flowEdges: Edge[] = filtered.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      label: e.label,
      type: 'default',
      animated: !e.observed,
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: e.observed ? '#059669' : '#d97706',
      },
      style: e.observed
        ? { stroke: '#059669', strokeWidth: 2 }
        : { stroke: '#d97706', strokeWidth: 1.75, strokeDasharray: '6 4' },
      labelStyle: {
        fontSize: 10,
        fill: e.observed ? '#065f46' : '#92400e',
        fontWeight: 500,
      },
      labelBgStyle: { fill: '#f8fafc', fillOpacity: 0.94 },
    }));

    return {
      computedNodes: flowNodes,
      computedEdges: flowEdges,
      observedCount: rawEdges.filter((e) => e.observed).length,
      inferredCount: rawEdges.filter((e) => !e.observed).length,
    };
  }, [snapshot, filter]);

  const {
    nodes,
    edges,
    customEdgesCount,
    onNodesChange,
    onEdgesChange,
    onConnect,
    removeCustomEdge,
    clearCustomEdges,
    resetLayout,
  } = useDraggableGraph(
    computedNodes,
    computedEdges,
    `${snapshot.store.domain}:journeys`
  );

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-2">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-2">
            <span className="inline-block h-0.5 w-6 bg-emerald-600" />
            <span className="font-medium text-slate-700">
              Directly Observed ({observedCount})
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-block h-0.5 w-6 border-t-2 border-dashed border-amber-600" />
            <span className="font-medium text-slate-700">
              Inferred ({inferredCount})
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant={filter === 'all' ? 'default' : 'outline'}
            onClick={() => setFilter('all')}
          >
            All
          </Button>
          <Button
            size="sm"
            variant={filter === 'observed' ? 'default' : 'outline'}
            onClick={() => setFilter('observed')}
          >
            Observed
          </Button>
          <Button
            size="sm"
            variant={filter === 'inferred' ? 'default' : 'outline'}
            onClick={() => setFilter('inferred')}
          >
            Inferred
          </Button>
          {customEdgesCount > 0 && (
            <Button
              size="sm"
              variant="outline"
              className="border-indigo-300 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
              onClick={clearCustomEdges}
            >
              Reset to Live Site ({customEdgesCount})
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={resetLayout}>
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </Button>
          <Button
            size="sm"
            variant={showMinimap ? 'default' : 'outline'}
            onClick={() => setShowMinimap((v) => !v)}
          >
            <MapIcon className="h-3.5 w-3.5" /> MiniMap
          </Button>
        </div>
      </div>

      <div className="relative flex-1 min-h-[560px] overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          nodesDraggable
          nodesConnectable
          fitView
          fitViewOptions={{ padding: 0.16 }}
          onNodeClick={(_, node) => {
            if (node.id === 'jn-home' && snapshot.pages[0]) {
              onSelectEntity({ kind: 'page', item: snapshot.pages[0] });
            } else if (node.id === 'jn-collections' && snapshot.collections[0]) {
              onSelectEntity({ kind: 'collection', item: snapshot.collections[0] });
            } else if (node.id === 'jn-products' && snapshot.products[0]) {
              onSelectEntity({ kind: 'product', item: snapshot.products[0] });
            } else if (node.id === 'jn-vendors' && snapshot.vendors[0]) {
              onSelectEntity({ kind: 'vendor', item: snapshot.vendors[0] });
            }
          }}
          onEdgeClick={(_, edge) => {
            if ((edge.data as { isCustomProposal?: boolean } | undefined)?.isCustomProposal) {
              removeCustomEdge(edge.id);
            }
          }}
        >
          <Background gap={20} size={1} color="#cbd5e1" />
          <Controls />
          {showMinimap && <MiniMap pannable zoomable className="!bg-white !border-slate-200" />}
        </ReactFlow>
      </div>
    </div>
  );
}
