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
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Compass,
  Folder,
  Home,
  Loader2,
  Map as MapIcon,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { SelectedStoreGraphEntity } from '@/components/explorer/DetailPanel';
import { useDraggableGraph } from '@/lib/use-draggable-graph';
import type { CollectionEntity, StoreGraphSnapshot } from '@/types/storegraph';

interface CollectionNodeData extends Record<string, unknown> {
  nodeKind: 'collection' | 'entry';
  collection?: CollectionEntity;
  entryTitle?: string;
  entrySubtitle?: string;
  entryKind?: 'nav' | 'home';
  childCount: number;
  isExpanded: boolean;
  isSelected: boolean;
  onToggleExpand: (id: string) => void;
}

const HANDLE_CLS =
  '!h-2.5 !w-2.5 !border-2 !border-white !bg-slate-400 hover:!bg-indigo-600 transition-colors';

function CollectionGraphNode({ data }: NodeProps<Node<CollectionNodeData>>) {
  if (data.nodeKind === 'entry') {
    const isNav = data.entryKind === 'nav';
    return (
      <div
        className={`w-[240px] cursor-grab active:cursor-grabbing rounded-xl border px-3.5 py-2.5 shadow-xs ${
          isNav
            ? 'border-sky-300 bg-sky-50/70'
            : 'border-emerald-300 bg-emerald-50/70'
        }`}
      >
        <Handle id="top" type="target" position={Position.Top} className={HANDLE_CLS} />
        <Handle id="left" type="target" position={Position.Left} className={HANDLE_CLS} />
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
          {isNav ? (
            <Compass className="h-4 w-4 text-sky-700" />
          ) : (
            <Home className="h-4 w-4 text-emerald-700" />
          )}
          <span>{data.entryTitle}</span>
        </div>
        <p className="mt-1 text-[11px] text-slate-600">{data.entrySubtitle}</p>
        <Handle id="bottom" type="source" position={Position.Bottom} className={HANDLE_CLS} />
        <Handle id="right" type="source" position={Position.Right} className={HANDLE_CLS} />
      </div>
    );
  }

  const collection = data.collection!;
  const { childCount, isExpanded, isSelected, onToggleExpand } = data;
  const healthStatus = collection.health?.status;
  const isBroken = healthStatus === 'broken';
  const isEmpty =
    healthStatus === 'empty' ||
    (healthStatus === undefined && collection.productIds.length === 0);

  return (
    <div
      className={`w-[260px] cursor-grab active:cursor-grabbing rounded-xl border bg-white p-3 shadow-xs transition-all ${
        isSelected
          ? 'border-indigo-500 ring-2 ring-indigo-100 shadow-md'
          : isBroken
            ? 'border-rose-400 ring-1 ring-rose-100'
            : isEmpty
              ? 'border-amber-300'
              : 'border-slate-200 hover:border-slate-300 hover:shadow-sm'
      }`}
    >
      <Handle id="top" type="target" position={Position.Top} className={HANDLE_CLS} />
      <Handle id="left" type="target" position={Position.Left} className={HANDLE_CLS} />

      <div className="flex items-start gap-2.5">
        {collection.imageUrl ? (
          <img
            src={collection.imageUrl}
            alt={collection.title}
            className="h-10 w-10 shrink-0 rounded-lg border border-slate-200 object-cover"
          />
        ) : (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500">
            <Folder className="h-4 w-4" />
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1">
            <h4 className="truncate text-xs font-semibold text-slate-900">
              {collection.title}
            </h4>
            <Badge variant="secondary" className="shrink-0 font-mono text-[10px]">
              {collection.productIds.length}p
            </Badge>
          </div>
          <p className="truncate font-mono text-[10px] text-slate-400">
            /{collection.handle}
          </p>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-1 border-t border-slate-100 pt-2">
        <div className="flex flex-wrap items-center gap-1">
          {isBroken ? (
            <Badge variant="demo" className="border-rose-200 bg-rose-50 text-rose-700 text-[10px]">
              <ShieldAlert className="h-2.5 w-2.5" />
              {collection.health?.httpStatus ? `Broken ${collection.health.httpStatus}` : 'Broken'}
            </Badge>
          ) : isEmpty ? (
            <Badge variant="inferred" className="text-[10px]">
              <AlertTriangle className="h-2.5 w-2.5" /> Empty (0p)
            </Badge>
          ) : healthStatus === 'warning' ? (
            <Badge variant="inferred" className="text-[10px]">
              Redirect
            </Badge>
          ) : (
            <Badge variant="verified" className="text-[10px]">
              <CheckCircle2 className="h-2.5 w-2.5" />
              {collection.health?.httpStatus
                ? `${collection.health.httpStatus} OK`
                : collection.completeness}
            </Badge>
          )}

          {collection.navigationPlacements.length > 0 && (
            <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[10px] text-sky-700">
              Nav
            </span>
          )}
          {collection.homepagePlacements.length > 0 && (
            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-700">
              Home
            </span>
          )}
        </div>

        {childCount > 0 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleExpand(collection.id);
            }}
            className="inline-flex items-center gap-0.5 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            {isExpanded ? (
              <>
                <ChevronDown className="h-3 w-3" /> ({childCount})
              </>
            ) : (
              <>
                <ChevronRight className="h-3 w-3" /> ({childCount})
              </>
            )}
          </button>
        )}
      </div>

      <Handle id="bottom" type="source" position={Position.Bottom} className={HANDLE_CLS} />
      <Handle id="right" type="source" position={Position.Right} className={HANDLE_CLS} />
    </div>
  );
}

const nodeTypes = { collectionNode: CollectionGraphNode };

interface CollectionMapViewProps {
  snapshot: StoreGraphSnapshot;
  selectedId: string | null;
  isVerifying: boolean;
  onVerifyLinks: () => void;
  onSelectCollection: (entity: SelectedStoreGraphEntity) => void;
}

export function CollectionMapView({
  snapshot,
  selectedId,
  isVerifying,
  onVerifyLinks,
  onSelectCollection,
}: CollectionMapViewProps) {
  const [search, setSearch] = useState('');
  const [issuesOnly, setIssuesOnly] = useState(false);
  const [showEntryPoints, setShowEntryPoints] = useState(true);
  const [showMinimap, setShowMinimap] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(
    () => new Set(snapshot.collections.map((c) => c.id))
  );

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const issuesCount = useMemo(
    () =>
      snapshot.collections.filter(
        (c) =>
          c.health?.status === 'broken' ||
          c.health?.status === 'empty' ||
          c.health?.status === 'warning' ||
          c.productIds.length === 0
      ).length,
    [snapshot.collections]
  );

  const { computedNodes, computedEdges } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = snapshot.collections.filter((c) => {
      const matchesSearch =
        !q || c.title.toLowerCase().includes(q) || c.handle.toLowerCase().includes(q);
      const isIssue =
        c.health?.status === 'broken' ||
        c.health?.status === 'empty' ||
        c.health?.status === 'warning' ||
        c.productIds.length === 0;
      const matchesIssues = !issuesOnly || isIssue;
      return matchesSearch && matchesIssues;
    });

    const allFilteredById = new Map(filtered.map((c) => [c.id, c]));
    const childrenByParent = new Map<string, CollectionEntity[]>();
    for (const c of filtered) {
      if (c.parentCollectionId && allFilteredById.has(c.parentCollectionId)) {
        if (!childrenByParent.has(c.parentCollectionId)) {
          childrenByParent.set(c.parentCollectionId, []);
        }
        childrenByParent.get(c.parentCollectionId)!.push(c);
      }
    }

    const roots = filtered.filter(
      (c) => !c.parentCollectionId || !allFilteredById.has(c.parentCollectionId)
    );

    const colWidth = 300;
    const rowHeight = 200;
    const flowNodes: Array<Node<CollectionNodeData>> = [];
    const flowEdges: Edge[] = [];
    const visitedLayout = new Set<string>();

    const getVisibleChildren = (id: string): CollectionEntity[] => {
      if (!q && !issuesOnly && !expandedIds.has(id)) return [];
      return childrenByParent.get(id) ?? [];
    };

    const getSubtreeCols = (id: string, depth: number): number => {
      if (depth > 5) return 1;
      const kids = getVisibleChildren(id);
      if (kids.length === 0) return 1;
      return kids.reduce((sum, kid) => sum + getSubtreeCols(kid.id, depth + 1), 0);
    };

    const placeNode = (col: CollectionEntity, startX: number, y: number, depth: number) => {
      if (visitedLayout.has(col.id) || depth > 5) return;
      visitedLayout.add(col.id);

      const kids = getVisibleChildren(col.id);
      const subtreeCols = getSubtreeCols(col.id, depth);
      const x = startX + ((subtreeCols - 1) * colWidth) / 2;

      flowNodes.push({
        id: col.id,
        type: 'collectionNode',
        position: { x, y },
        data: {
          nodeKind: 'collection',
          collection: col,
          childCount: childrenByParent.get(col.id)?.length ?? 0,
          isExpanded: expandedIds.has(col.id),
          isSelected: selectedId === col.id,
          onToggleExpand: toggleExpand,
        },
      });

      let kidOffsetX = startX;
      for (const kid of kids) {
        const kidCols = getSubtreeCols(kid.id, depth + 1);
        placeNode(kid, kidOffsetX, y + rowHeight, depth + 1);
        flowEdges.push({
          id: `parent-${col.id}-${kid.id}`,
          source: col.id,
          sourceHandle: 'bottom',
          target: kid.id,
          targetHandle: 'top',
          label: 'NAV SUBMENU',
          type: 'smoothstep',
          markerEnd: { type: MarkerType.ArrowClosed, color: '#d97706' },
          style: { stroke: '#d97706', strokeWidth: 1.5, strokeDasharray: '5 4' },
          labelStyle: { fontSize: 9, fill: '#92400e', fontWeight: 500 },
          labelBgStyle: { fill: '#f8fafc', fillOpacity: 0.92 },
        });
        kidOffsetX += kidCols * colWidth;
      }
    };

    const rootY = showEntryPoints ? 190 : 40;
    const trees = roots.filter((r) => (childrenByParent.get(r.id)?.length ?? 0) > 0);
    const leaves = roots.filter((r) => (childrenByParent.get(r.id)?.length ?? 0) === 0);

    let cursorX = 0;
    for (const root of trees) {
      const span = getSubtreeCols(root.id, 0);
      placeNode(root, cursorX, rootY, 0);
      cursorX += span * colWidth + 60;
    }

    let leafX = cursorX;
    for (const leaf of leaves) {
      placeNode(leaf, leafX, rootY, 0);
      leafX += colWidth;
    }

    // Add Storefront Entry Points (Header Nav + Homepage) at top so top-level collections are connected
    if (showEntryPoints && roots.length > 0) {
      const totalWidth = Math.max(leafX - colWidth, 600);
      const navRoots = roots.filter((r) => r.navigationPlacements.length > 0);
      const homeOnlyRoots = roots.filter(
        (r) => r.navigationPlacements.length === 0 && r.homepagePlacements.length > 0
      );

      if (navRoots.length > 0) {
        flowNodes.unshift({
          id: 'entry-header-nav',
          type: 'collectionNode',
          position: { x: Math.max(80, totalWidth * 0.25), y: 20 },
          data: {
            nodeKind: 'entry',
            entryKind: 'nav',
            entryTitle: 'Header Navigation',
            entrySubtitle: `${navRoots.length} top-level collection link(s)`,
            childCount: 0,
            isExpanded: false,
            isSelected: false,
            onToggleExpand: toggleExpand,
          },
        });

        for (const r of navRoots) {
          flowEdges.push({
            id: `entry-nav-${r.id}`,
            source: 'entry-header-nav',
            sourceHandle: 'bottom',
            target: r.id,
            targetHandle: 'top',
            label: r.navigationPlacements[0]?.replace('Header Navigation: ', '') || 'Header',
            type: 'default',
            markerEnd: { type: MarkerType.ArrowClosed, color: '#0284c7' },
            style: { stroke: '#0284c7', strokeWidth: 1.5 },
            labelStyle: { fontSize: 9, fill: '#0369a1', fontWeight: 500 },
            labelBgStyle: { fill: '#f8fafc', fillOpacity: 0.92 },
          });
        }
      }

      if (homeOnlyRoots.length > 0) {
        flowNodes.unshift({
          id: 'entry-homepage',
          type: 'collectionNode',
          position: { x: Math.max(420, totalWidth * 0.7), y: 20 },
          data: {
            nodeKind: 'entry',
            entryKind: 'home',
            entryTitle: 'Homepage Sections',
            entrySubtitle: `${homeOnlyRoots.length} homepage-only collection(s)`,
            childCount: 0,
            isExpanded: false,
            isSelected: false,
            onToggleExpand: toggleExpand,
          },
        });

        for (const r of homeOnlyRoots) {
          flowEdges.push({
            id: `entry-home-${r.id}`,
            source: 'entry-homepage',
            sourceHandle: 'bottom',
            target: r.id,
            targetHandle: 'top',
            label: r.homepagePlacements[0] || 'Homepage',
            type: 'default',
            markerEnd: { type: MarkerType.ArrowClosed, color: '#059669' },
            style: { stroke: '#059669', strokeWidth: 1.5 },
            labelStyle: { fontSize: 9, fill: '#065f46', fontWeight: 500 },
            labelBgStyle: { fill: '#f8fafc', fillOpacity: 0.92 },
          });
        }
      }
    }

    return { computedNodes: flowNodes, computedEdges: flowEdges };
  }, [snapshot.collections, search, issuesOnly, showEntryPoints, expandedIds, selectedId]);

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
    `${snapshot.store.domain}:collections`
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
              placeholder="Search collections or handles..."
              className="pl-8"
            />
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={onVerifyLinks}
            disabled={isVerifying || snapshot.telemetry.mode === 'sample-public-capture'}
          >
            {isVerifying ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Verifying...
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Verify Live Links
              </>
            )}
          </Button>

          <Button
            variant={issuesOnly ? 'default' : 'outline'}
            size="sm"
            onClick={() => setIssuesOnly((v) => !v)}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            Issues ({issuesCount})
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {customEdgesCount > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="border-indigo-300 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
              onClick={clearCustomEdges}
            >
              <Trash2 className="h-3.5 w-3.5" /> Reset to Live Site ({customEdgesCount})
            </Button>
          )}
          <Button
            variant={showEntryPoints ? 'default' : 'outline'}
            size="sm"
            onClick={() => setShowEntryPoints((v) => !v)}
          >
            Entry Points
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setExpandedIds(new Set(snapshot.collections.map((c) => c.id)))}
          >
            Expand All
          </Button>
          <Button variant="outline" size="sm" onClick={() => setExpandedIds(new Set())}>
            Collapse All
          </Button>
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
        <div className="pointer-events-none absolute left-3 top-3 z-10 rounded-lg border border-slate-200 bg-white/90 px-2.5 py-1 text-[11px] text-slate-600">
          Drag blocks to arrange · Drag from any dot to propose a link for admin review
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
          fitViewOptions={{ padding: 0.18 }}
          onNodeClick={(_, node) => {
            if (node.data.collection) {
              onSelectCollection({ kind: 'collection', item: node.data.collection });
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
