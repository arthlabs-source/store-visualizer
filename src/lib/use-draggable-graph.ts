'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  addEdge,
  MarkerType,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
} from '@xyflow/react';

export interface ProposedLinkEdgeData extends Record<string, unknown> {
  isCustomProposal: boolean;
}

/**
 * Syncs live-website computed nodes/edges into React Flow state while supporting:
 * - Free node dragging
 * - Drag-from-handle-dot connections (`onConnect`) for admin modification proposals
 * - Separate persistence of proposed custom edges so default view always matches the live site
 */
export function useDraggableGraph<T extends Record<string, unknown>>(
  computedNodes: Array<Node<T>>,
  computedEdges: Edge[],
  storageKey?: string
) {
  const [nodes, setNodes, onNodesChange] = useNodesState<Node<T>>(computedNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(computedEdges);
  const [customEdges, setCustomEdges] = useState<Edge[]>(() => {
    if (!storageKey || typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(`storegraph-proposals:${storageKey}`);
      return raw ? (JSON.parse(raw) as Edge[]) : [];
    } catch {
      return [];
    }
  });

  // Load saved proposals when storageKey changes (e.g. switching stores)
  useEffect(() => {
    if (!storageKey || typeof window === 'undefined') {
      setCustomEdges([]);
      return;
    }
    try {
      const raw = window.localStorage.getItem(`storegraph-proposals:${storageKey}`);
      setCustomEdges(raw ? (JSON.parse(raw) as Edge[]) : []);
    } catch {
      setCustomEdges([]);
    }
  }, [storageKey]);

  // Persist proposals
  useEffect(() => {
    if (!storageKey || typeof window === 'undefined') return;
    try {
      if (customEdges.length === 0) {
        window.localStorage.removeItem(`storegraph-proposals:${storageKey}`);
      } else {
        window.localStorage.setItem(
          `storegraph-proposals:${storageKey}`,
          JSON.stringify(customEdges)
        );
      }
    } catch {
      // ignore storage quota errors
    }
  }, [customEdges, storageKey]);

  useEffect(() => {
    setNodes(computedNodes);
  }, [computedNodes, setNodes]);

  useEffect(() => {
    setEdges([...computedEdges, ...customEdges]);
  }, [computedEdges, customEdges, setEdges]);

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target || connection.source === connection.target) {
        return;
      }

      const newEdge: Edge = {
        id: `proposed-${connection.source}-${connection.target}-${Date.now()}`,
        source: connection.source,
        target: connection.target,
        sourceHandle: connection.sourceHandle ?? undefined,
        targetHandle: connection.targetHandle ?? undefined,
        label: 'Proposed Link (click to remove)',
        type: 'smoothstep',
        animated: true,
        data: { isCustomProposal: true } satisfies ProposedLinkEdgeData,
        markerEnd: { type: MarkerType.ArrowClosed, color: '#4f46e5' },
        style: { stroke: '#4f46e5', strokeWidth: 2, strokeDasharray: '6 4' },
        labelStyle: { fontSize: 10, fill: '#3730a3', fontWeight: 600 },
        labelBgStyle: { fill: '#eef2ff', fillOpacity: 0.96 },
      };

      setCustomEdges((prev) => addEdge(newEdge, prev));
    },
    []
  );

  const removeCustomEdge = useCallback((edgeId: string) => {
    setCustomEdges((prev) => prev.filter((e) => e.id !== edgeId));
  }, []);

  const clearCustomEdges = useCallback(() => {
    setCustomEdges([]);
  }, []);

  const resetLayout = useCallback(() => {
    setNodes(computedNodes);
    setEdges([...computedEdges, ...customEdges]);
  }, [computedNodes, computedEdges, customEdges, setNodes, setEdges]);

  return {
    nodes,
    edges,
    customEdgesCount: customEdges.length,
    onNodesChange,
    onEdgesChange,
    onConnect,
    removeCustomEdge,
    clearCustomEdges,
    resetLayout,
  };
}
