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
import { Folder, Map as MapIcon, Package, RotateCcw, Search, Tag } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { SelectedStoreGraphEntity } from '@/components/explorer/DetailPanel';
import { useDraggableGraph } from '@/lib/use-draggable-graph';
import type {
  CollectionEntity,
  ProductEntity,
  StoreGraphSnapshot,
  VendorEntity,
} from '@/types/storegraph';

interface GraphEntityNodeData extends Record<string, unknown> {
  kind: 'collection' | 'product' | 'vendor';
  title: string;
  subtitle: string;
  badge: string;
  collection?: CollectionEntity;
  product?: ProductEntity;
  vendor?: VendorEntity;
  isSelected: boolean;
}

function ProductRelNode({ data }: NodeProps<Node<GraphEntityNodeData>>) {
  const accent =
    data.kind === 'collection'
      ? 'border-emerald-300 bg-emerald-50/40'
      : data.kind === 'vendor'
        ? 'border-violet-300 bg-violet-50/40'
        : 'border-indigo-200 bg-white';

  const icon =
    data.kind === 'collection' ? (
      <Folder className="h-3.5 w-3.5 text-emerald-700" />
    ) : data.kind === 'vendor' ? (
      <Tag className="h-3.5 w-3.5 text-violet-700" />
    ) : (
      <Package className="h-3.5 w-3.5 text-indigo-700" />
    );

  return (
    <div
      className={`w-[245px] cursor-grab active:cursor-grabbing rounded-xl border px-3.5 py-2.5 shadow-xs transition-all ${accent} ${
        data.isSelected ? 'ring-2 ring-indigo-300 shadow-md' : 'hover:shadow-sm'
      }`}
    >
      <Handle id="left" type="target" position={Position.Left} className="!h-2.5 !w-2.5 !border-2 !border-white !bg-slate-400 hover:!bg-indigo-600" />
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {icon}
          <span className="truncate text-xs font-semibold text-slate-900">{data.title}</span>
        </div>
        <Badge variant="secondary" className="shrink-0 font-mono text-[10px]">
          {data.badge}
        </Badge>
      </div>
      <div className="mt-1 truncate font-mono text-[10px] text-slate-500">{data.subtitle}</div>
      <Handle id="right" type="source" position={Position.Right} className="!h-2.5 !w-2.5 !border-2 !border-white !bg-slate-400 hover:!bg-indigo-600" />
    </div>
  );
}

const nodeTypes = { prodRelNode: ProductRelNode };

interface ProductGraphViewProps {
  snapshot: StoreGraphSnapshot;
  selectedId: string | null;
  onSelectEntity: (entity: SelectedStoreGraphEntity) => void;
}

export function ProductGraphView({
  snapshot,
  selectedId,
  onSelectEntity,
}: ProductGraphViewProps) {
  const [search, setSearch] = useState('');
  const [vendorFilter, setVendorFilter] = useState<string>('ALL');
  const [collectionFilter, setCollectionFilter] = useState<string>('ALL');
  const [showMinimap, setShowMinimap] = useState(false);

  const { computedNodes, computedEdges, filteredProductsCount } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filteredProducts = snapshot.products
      .filter((p) => {
        const matchesSearch =
          !q ||
          p.title.toLowerCase().includes(q) ||
          p.handle.toLowerCase().includes(q) ||
          (p.vendor ?? '').toLowerCase().includes(q) ||
          (p.productType ?? '').toLowerCase().includes(q);
        const matchesVendor = vendorFilter === 'ALL' || p.vendor === vendorFilter;
        const matchesCol =
          collectionFilter === 'ALL' || p.collectionIds.includes(collectionFilter);
        return matchesSearch && matchesVendor && matchesCol;
      })
      .slice(0, 20);

    const activeColIds = new Set<string>();
    const activeVendorNames = new Set<string>();
    for (const p of filteredProducts) {
      p.collectionIds.forEach((cid) => activeColIds.add(cid));
      if (p.vendor) activeVendorNames.add(p.vendor);
    }

    const activeCollections = snapshot.collections.filter((c) => activeColIds.has(c.id));
    const activeVendors = snapshot.vendors.filter((v) => activeVendorNames.has(v.name));

    const flowNodes: Array<Node<GraphEntityNodeData>> = [];
    const flowEdges: Edge[] = [];

    activeCollections.forEach((col, idx) => {
      flowNodes.push({
        id: col.id,
        type: 'prodRelNode',
        position: { x: 40, y: idx * 115 + 30 },
        data: {
          kind: 'collection',
          title: col.title,
          subtitle: `/${col.handle}`,
          badge: `${col.productIds.length}p`,
          collection: col,
          isSelected: selectedId === col.id,
        },
      });
    });

    filteredProducts.forEach((prod, idx) => {
      flowNodes.push({
        id: prod.id,
        type: 'prodRelNode',
        position: { x: 420, y: idx * 115 + 30 },
        data: {
          kind: 'product',
          title: prod.title,
          subtitle: prod.productType || prod.handle,
          badge: prod.price ? `${prod.currency ?? ''} ${prod.price}`.trim() : `${prod.variants.length}v`,
          product: prod,
          isSelected: selectedId === prod.id,
        },
      });

      for (const cid of prod.collectionIds) {
        if (activeColIds.has(cid)) {
          flowEdges.push({
            id: `cp-${cid}-${prod.id}`,
            source: cid,
            target: prod.id,
            markerEnd: { type: MarkerType.ArrowClosed, color: '#10b981' },
            style: { stroke: '#10b981', strokeWidth: 1.5 },
          });
        }
      }

      if (prod.vendor) {
        const vendorEntity = activeVendors.find((v) => v.name === prod.vendor);
        if (vendorEntity) {
          flowEdges.push({
            id: `pv-${prod.id}-${vendorEntity.id}`,
            source: prod.id,
            target: vendorEntity.id,
            markerEnd: { type: MarkerType.ArrowClosed, color: '#8b5cf6' },
            style: { stroke: '#8b5cf6', strokeWidth: 1.5 },
          });
        }
      }
    });

    activeVendors.forEach((ven, idx) => {
      flowNodes.push({
        id: ven.id,
        type: 'prodRelNode',
        position: { x: 800, y: idx * 125 + 40 },
        data: {
          kind: 'vendor',
          title: ven.name,
          subtitle: `${ven.collectionIds.length} collection(s)`,
          badge: `${ven.productIds.length}p`,
          vendor: ven,
          isSelected: selectedId === ven.id,
        },
      });
    });

    return {
      computedNodes: flowNodes,
      computedEdges: flowEdges,
      filteredProductsCount: filteredProducts.length,
    };
  }, [snapshot, search, vendorFilter, collectionFilter, selectedId]);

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
    `${snapshot.store.domain}:products`
  );

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products, types, vendors..."
              className="pl-8"
            />
          </div>

          <select
            value={collectionFilter}
            onChange={(e) => setCollectionFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700"
          >
            <option value="ALL">All Collections ({snapshot.collections.length})</option>
            {snapshot.collections.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>

          <select
            value={vendorFilter}
            onChange={(e) => setVendorFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700"
          >
            <option value="ALL">All Vendors ({snapshot.vendors.length})</option>
            {snapshot.vendors.map((v) => (
              <option key={v.id} value={v.name}>
                {v.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          <span className="mr-2 text-slate-500">
            {filteredProductsCount} product(s) · Collections → Products → Vendors
          </span>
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
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </Button>
          <Button
            variant={showMinimap ? 'default' : 'outline'}
            size="sm"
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
          fitViewOptions={{ padding: 0.2 }}
          onNodeClick={(_, node) => {
            if (node.data.collection) {
              onSelectEntity({ kind: 'collection', item: node.data.collection });
            } else if (node.data.product) {
              onSelectEntity({ kind: 'product', item: node.data.product });
            } else if (node.data.vendor) {
              onSelectEntity({ kind: 'vendor', item: node.data.vendor });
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
