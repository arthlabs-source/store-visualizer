'use client';

import { useMemo, useState } from 'react';
import {
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import {
  BookOpen,
  Compass,
  FolderTree,
  Globe,
  Layers,
  Map as MapIcon,
  Network,
  Package,
  RotateCcw,
  Store,
  Tag,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { SelectedStoreGraphEntity } from '@/components/explorer/DetailPanel';
import { useDraggableGraph } from '@/lib/use-draggable-graph';
import type { StoreGraphSnapshot } from '@/types/storegraph';

export type StoreGraphTab =
  | 'overview'
  | 'collections'
  | 'products'
  | 'journeys'
  | 'pages'
  | 'relationships'
  | 'theme';

interface OverviewNodeData extends Record<string, unknown> {
  label: string;
  count: string;
  subtitle: string;
  accent: string;
  iconKey: string;
  targetTab: StoreGraphTab;
}

function OverviewNode({ data }: NodeProps<Node<OverviewNodeData>>) {
  const icons: Record<string, React.ReactNode> = {
    store: <Store className="h-4 w-4" />,
    nav: <Compass className="h-4 w-4" />,
    sections: <Layers className="h-4 w-4" />,
    collections: <FolderTree className="h-4 w-4" />,
    products: <Package className="h-4 w-4" />,
    vendors: <Tag className="h-4 w-4" />,
    pages: <Globe className="h-4 w-4" />,
    blogs: <BookOpen className="h-4 w-4" />,
    rels: <Network className="h-4 w-4" />,
  };

  return (
    <div
      className={`w-[245px] cursor-grab active:cursor-grabbing rounded-xl border bg-white px-4 py-3 shadow-xs transition-shadow hover:shadow-md ${data.accent}`}
    >
      <Handle id="top" type="target" position={Position.Top} className="!h-2.5 !w-2.5 !border-2 !border-white !bg-slate-400 hover:!bg-indigo-600" />
      <Handle id="left" type="target" position={Position.Left} className="!h-2.5 !w-2.5 !border-2 !border-white !bg-slate-400 hover:!bg-indigo-600" />
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 min-w-0">
          {icons[data.iconKey]}
          <span className="truncate">{data.label}</span>
        </div>
        <Badge variant="secondary" className="shrink-0 font-mono text-[11px]">
          {data.count}
        </Badge>
      </div>
      <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">{data.subtitle}</p>
      <Handle id="bottom" type="source" position={Position.Bottom} className="!h-2.5 !w-2.5 !border-2 !border-white !bg-slate-400 hover:!bg-indigo-600" />
      <Handle id="right" type="source" position={Position.Right} className="!h-2.5 !w-2.5 !border-2 !border-white !bg-slate-400 hover:!bg-indigo-600" />
    </div>
  );
}

const nodeTypes = { overviewNode: OverviewNode };

interface OverviewViewProps {
  snapshot: StoreGraphSnapshot;
  onNavigateTab: (tab: StoreGraphTab) => void;
  onSelectEntity: (entity: SelectedStoreGraphEntity) => void;
}

export function OverviewView({
  snapshot,
  onNavigateTab,
  onSelectEntity,
}: OverviewViewProps) {
  const [showMinimap, setShowMinimap] = useState(false);

  const { computedNodes, computedEdges } = useMemo(() => {
    const observedRels = snapshot.relationships.filter((r) => r.observed).length;
    const inferredRels = snapshot.relationships.length - observedRels;

    const initialNodes: Array<Node<OverviewNodeData>> = [
      {
        id: 'sg-store',
        type: 'overviewNode',
        position: { x: 420, y: 20 },
        data: {
          label: snapshot.store.name,
          count: snapshot.store.currency ?? 'Store',
          subtitle: `${snapshot.store.domain} · ${snapshot.telemetry.sitemaps.discovered.length} sitemap(s)`,
          accent: 'border-indigo-300 ring-2 ring-indigo-50',
          iconKey: 'store',
          targetTab: 'pages',
        },
      },
      {
        id: 'sg-nav',
        type: 'overviewNode',
        position: { x: 40, y: 190 },
        data: {
          label: 'Navigation Menus',
          count: `${snapshot.navigationMenus.length}`,
          subtitle: `${snapshot.navigationMenus.reduce((acc, m) => acc + m.items.length, 0)} header/footer links`,
          accent: 'border-sky-300',
          iconKey: 'nav',
          targetTab: 'journeys',
        },
      },
      {
        id: 'sg-collections',
        type: 'overviewNode',
        position: { x: 420, y: 220 },
        data: {
          label: 'Collections',
          count: `${snapshot.collections.length}`,
          subtitle: 'Paginated catalog groups & hierarchy',
          accent: 'border-emerald-400 ring-2 ring-emerald-50',
          iconKey: 'collections',
          targetTab: 'collections',
        },
      },
      {
        id: 'sg-sections',
        type: 'overviewNode',
        position: { x: 800, y: 190 },
        data: {
          label: 'Homepage Sections',
          count: `${snapshot.homepageSections.length}`,
          subtitle: 'Slideshows, grids & featured blocks',
          accent: 'border-emerald-300',
          iconKey: 'sections',
          targetTab: 'journeys',
        },
      },
      {
        id: 'sg-vendors',
        type: 'overviewNode',
        position: { x: 40, y: 410 },
        data: {
          label: 'Vendors / Brands',
          count: `${snapshot.vendors.length}`,
          subtitle: snapshot.vendors.map((v) => v.name).slice(0, 3).join(' · ') || 'No public vendors',
          accent: 'border-violet-300',
          iconKey: 'vendors',
          targetTab: 'products',
        },
      },
      {
        id: 'sg-products',
        type: 'overviewNode',
        position: { x: 420, y: 420 },
        data: {
          label: 'Canonical Products',
          count: `${snapshot.products.length}`,
          subtitle: 'Deduplicated across collections',
          accent: 'border-indigo-300',
          iconKey: 'products',
          targetTab: 'products',
        },
      },
      {
        id: 'sg-pages',
        type: 'overviewNode',
        position: { x: 800, y: 380 },
        data: {
          label: 'Classified Pages',
          count: `${snapshot.pages.length}`,
          subtitle: 'Multi-signal confidence & evidence',
          accent: 'border-slate-300',
          iconKey: 'pages',
          targetTab: 'pages',
        },
      },
      {
        id: 'sg-rels',
        type: 'overviewNode',
        position: { x: 420, y: 600 },
        data: {
          label: 'Relationship Ledger',
          count: `${snapshot.relationships.length}`,
          subtitle: `${observedRels} observed · ${inferredRels} inferred`,
          accent: 'border-slate-400',
          iconKey: 'rels',
          targetTab: 'relationships',
        },
      },
      {
        id: 'sg-blogs',
        type: 'overviewNode',
        position: { x: 800, y: 560 },
        data: {
          label: 'Blogs & Articles',
          count: `${snapshot.blogs.length} / ${snapshot.articles.length}`,
          subtitle: 'Editorial indexes and articles',
          accent: 'border-amber-300',
          iconKey: 'blogs',
          targetTab: 'pages',
        },
      },
    ];

    const initialEdges: Edge[] = [
      { id: 'e-s-nav', source: 'sg-store', target: 'sg-nav', label: 'NAVIGATES_TO', style: { stroke: '#64748b' } },
      { id: 'e-s-sec', source: 'sg-store', target: 'sg-sections', label: 'FEATURED_IN', style: { stroke: '#64748b' } },
      { id: 'e-s-col', source: 'sg-store', target: 'sg-collections', label: 'HAS_COLLECTION', style: { stroke: '#10b981', strokeWidth: 1.75 } },
      { id: 'e-s-pag', source: 'sg-store', target: 'sg-pages', label: 'HAS_PAGE', style: { stroke: '#64748b' } },
      { id: 'e-nav-col', source: 'sg-nav', target: 'sg-collections', label: 'links', style: { stroke: '#0ea5e9' } },
      { id: 'e-sec-col', source: 'sg-sections', target: 'sg-collections', label: 'features', style: { stroke: '#10b981' } },
      { id: 'e-col-prod', source: 'sg-collections', target: 'sg-products', label: 'CONTAINS_PRODUCT', style: { stroke: '#6366f1', strokeWidth: 1.75 } },
      { id: 'e-prod-ven', source: 'sg-products', target: 'sg-vendors', label: 'SOLD_BY_VENDOR', style: { stroke: '#8b5cf6', strokeWidth: 1.75 } },
      { id: 'e-pag-blog', source: 'sg-pages', target: 'sg-blogs', label: 'editorial', style: { stroke: '#f59e0b' } },
      { id: 'e-prod-rels', source: 'sg-products', target: 'sg-rels', label: 'edges', style: { stroke: '#94a3b8' } },
    ].map((e) => ({
      ...e,
      labelStyle: { fontSize: 10, fill: '#475569', fontWeight: 500 },
      labelBgStyle: { fill: '#f8fafc', fillOpacity: 0.92 },
    }));

    return { computedNodes: initialNodes, computedEdges: initialEdges };
  }, [snapshot]);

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
  } = useDraggableGraph(computedNodes, computedEdges, `${snapshot.store.domain}:overview`);

  const metrics = [
    { label: 'Crawled Pages', value: snapshot.pages.length, tab: 'pages' as StoreGraphTab },
    { label: 'Collections', value: snapshot.collections.length, tab: 'collections' as StoreGraphTab },
    { label: 'Canonical Products', value: snapshot.products.length, tab: 'products' as StoreGraphTab },
    { label: 'Vendors', value: snapshot.vendors.length, tab: 'products' as StoreGraphTab },
    { label: 'Product Types', value: snapshot.productTypes.length, tab: 'products' as StoreGraphTab },
    { label: 'Homepage Sections', value: snapshot.homepageSections.length, tab: 'journeys' as StoreGraphTab },
    { label: 'Relationships', value: snapshot.relationships.length, tab: 'relationships' as StoreGraphTab },
    { label: 'Sitemap URLs', value: snapshot.telemetry.sitemaps.urlsExtracted, tab: 'pages' as StoreGraphTab },
  ];

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
        {metrics.map((m) => (
          <Card
            key={m.label}
            onClick={() => onNavigateTab(m.tab)}
            className="cursor-pointer p-2.5 transition-colors hover:border-slate-300 hover:bg-slate-50"
          >
            <div className="text-[11px] font-medium text-slate-500">{m.label}</div>
            <div className="mt-0.5 text-lg font-bold text-slate-900">{m.value}</div>
          </Card>
        ))}
      </div>

      {/* StoreGraph Overview Diagram */}
      <div className="relative flex-1 min-h-[560px] overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
        <div className="absolute right-3 top-3 z-10 flex items-center gap-1.5">
          {customEdgesCount > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="border-indigo-300 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
              onClick={clearCustomEdges}
            >
              Reset to Live Site ({customEdgesCount})
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={resetLayout}>
            <RotateCcw className="h-3.5 w-3.5" /> Reset Layout
          </Button>
          <Button
            variant={showMinimap ? 'default' : 'outline'}
            size="sm"
            onClick={() => setShowMinimap((v) => !v)}
          >
            <MapIcon className="h-3.5 w-3.5" /> MiniMap
          </Button>
        </div>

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
          fitViewOptions={{ padding: 0.2 }}
          onNodeClick={(_, node) => {
            if (node.id === 'sg-vendors' && snapshot.vendors[0]) {
              onSelectEntity({ kind: 'vendor', item: snapshot.vendors[0] });
            } else {
              onNavigateTab(node.data.targetTab);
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
