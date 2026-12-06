'use client';

import { useMemo, useState } from 'react';
import { CheckCircle2, HelpCircle, Search } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import type { SelectedStoreGraphEntity } from '@/components/explorer/DetailPanel';
import type { StoreGraphSnapshot } from '@/types/storegraph';

interface RelationshipsViewProps {
  snapshot: StoreGraphSnapshot;
  selectedRelId: string | null;
  onSelectRelationship: (entity: SelectedStoreGraphEntity) => void;
}

export function RelationshipsView({
  snapshot,
  selectedRelId,
  onSelectRelationship,
}: RelationshipsViewProps) {
  const [search, setSearch] = useState('');
  const [relTypeFilter, setRelTypeFilter] = useState<string>('ALL');
  const [provenanceFilter, setProvenanceFilter] = useState<'all' | 'observed' | 'inferred'>('all');

  const uniqueTypes = useMemo(
    () => Array.from(new Set(snapshot.relationships.map((r) => r.type))).sort(),
    [snapshot.relationships]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.relationships.filter((r) => {
      const matchesSearch =
        !q ||
        r.sourceId.toLowerCase().includes(q) ||
        r.targetId.toLowerCase().includes(q) ||
        r.evidence.toLowerCase().includes(q) ||
        r.type.toLowerCase().includes(q);
      const matchesType = relTypeFilter === 'ALL' || r.type === relTypeFilter;
      const matchesProv =
        provenanceFilter === 'all' ||
        (provenanceFilter === 'observed' ? r.observed : !r.observed);
      return matchesSearch && matchesType && matchesProv;
    });
  }, [snapshot.relationships, search, relTypeFilter, provenanceFilter]);

  return (
    <div className="space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-72">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search entities, evidence, edge types..."
              className="pl-8"
            />
          </div>

          <select
            value={relTypeFilter}
            onChange={(e) => setRelTypeFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700"
          >
            <option value="ALL">All Relationship Types ({snapshot.relationships.length})</option>
            {uniqueTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={provenanceFilter}
            onChange={(e) =>
              setProvenanceFilter(e.target.value as 'all' | 'observed' | 'inferred')
            }
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700"
          >
            <option value="all">Observed & Inferred</option>
            <option value="observed">Directly Observed Only</option>
            <option value="inferred">Inferred Only</option>
          </select>
        </div>

        <span className="text-xs text-slate-500">{filtered.length} relationship edge(s)</span>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-3.5 py-2.5">Type</th>
                <th className="px-3.5 py-2.5">Source → Target</th>
                <th className="px-3.5 py-2.5">Provenance</th>
                <th className="px-3.5 py-2.5">Method</th>
                <th className="px-3.5 py-2.5">Conf.</th>
                <th className="px-3.5 py-2.5">Evidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.slice(0, 150).map((rel) => (
                <tr
                  key={rel.id}
                  onClick={() => onSelectRelationship({ kind: 'relationship', item: rel })}
                  className={`cursor-pointer transition-colors hover:bg-slate-50 ${
                    selectedRelId === rel.id ? 'bg-indigo-50/60' : ''
                  }`}
                >
                  <td className="px-3.5 py-2.5 font-mono font-semibold text-slate-800">
                    {rel.type}
                  </td>
                  <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-600">
                    {rel.sourceId} → {rel.targetId}
                  </td>
                  <td className="px-3.5 py-2.5">
                    <Badge variant={rel.observed ? 'verified' : 'inferred'}>
                      {rel.observed ? (
                        <>
                          <CheckCircle2 className="h-3 w-3" /> Observed
                        </>
                      ) : (
                        <>
                          <HelpCircle className="h-3 w-3" /> Inferred
                        </>
                      )}
                    </Badge>
                  </td>
                  <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-500">
                    {rel.extractionMethod}
                  </td>
                  <td className="px-3.5 py-2.5 font-mono text-slate-700">
                    {Math.round(rel.confidence * 100)}%
                  </td>
                  <td className="max-w-xs truncate px-3.5 py-2.5 text-slate-600">
                    {rel.evidence}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
