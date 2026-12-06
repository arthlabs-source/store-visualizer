'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, FileText, Loader2, Search, ShieldAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import type { SelectedStoreGraphEntity } from '@/components/explorer/DetailPanel';
import type { PageCategory, StoreGraphSnapshot } from '@/types/storegraph';

interface PageExplorerViewProps {
  snapshot: StoreGraphSnapshot;
  selectedPageId: string | null;
  isVerifying: boolean;
  onVerifyLinks: () => void;
  onSelectPage: (entity: SelectedStoreGraphEntity) => void;
}

const CATEGORY_LABELS: Record<PageCategory, string> = {
  homepage: 'Homepage',
  collection: 'Collection Pages',
  product: 'Product Pages',
  category_landing: 'Category & Landing Pages',
  static_page: 'Static & Policy Pages',
  vendor_brand: 'Vendor / Brand Pages',
  blog: 'Blog Indexes',
  article: 'Blog Articles',
  search: 'Search Page',
  other: 'Other Pages',
};

export function PageExplorerView({
  snapshot,
  selectedPageId,
  isVerifying,
  onVerifyLinks,
  onSelectPage,
}: PageExplorerViewProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [brokenOnly, setBrokenOnly] = useState(false);

  const filteredPages = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.pages.filter((page) => {
      const matchesSearch =
        !q ||
        page.title.toLowerCase().includes(q) ||
        page.path.toLowerCase().includes(q) ||
        page.signals.some((s) => s.signal.toLowerCase().includes(q));
      const matchesType = typeFilter === 'ALL' || page.pageType === typeFilter;
      const isBroken = page.statusCode >= 400 || page.health?.status === 'broken';
      const matchesBroken = !brokenOnly || isBroken;
      return matchesSearch && matchesType && matchesBroken;
    });
  }, [snapshot.pages, search, typeFilter, brokenOnly]);

  const grouped = useMemo(() => {
    const map = new Map<PageCategory, typeof filteredPages>();
    for (const p of filteredPages) {
      if (!map.has(p.pageType)) map.set(p.pageType, []);
      map.get(p.pageType)!.push(p);
    }
    return Array.from(map.entries());
  }, [filteredPages]);

  return (
    <div className="space-y-5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-72">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search pages, paths, or signals..."
              className="pl-8"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700"
          >
            <option value="ALL">All Classified Types ({snapshot.pages.length})</option>
            {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>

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
            variant={brokenOnly ? 'default' : 'outline'}
            size="sm"
            onClick={() => setBrokenOnly((v) => !v)}
          >
            <AlertTriangle className="h-3.5 w-3.5" /> Broken Only
          </Button>
        </div>

        <span className="text-xs text-slate-500">
          {filteredPages.length} crawled & classified page(s)
        </span>
      </div>

      <div className="space-y-6">
        {grouped.map(([pageType, pages]) => (
          <section key={pageType} className="space-y-2.5">
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {CATEGORY_LABELS[pageType]}
              </h3>
              <Badge variant="secondary">{pages.length}</Badge>
            </div>

            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {pages.map((page) => {
                const isSelected = selectedPageId === page.id;
                return (
                  <Card
                    key={page.id}
                    onClick={() => onSelectPage({ kind: 'page', item: page })}
                    className={`cursor-pointer p-4 transition-all ${
                      isSelected
                        ? 'border-indigo-500 ring-2 ring-indigo-100'
                        : 'hover:border-slate-300 hover:shadow-sm'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="h-4 w-4 shrink-0 text-slate-500" />
                        <h4 className="truncate text-sm font-semibold text-slate-900">
                          {page.title}
                        </h4>
                      </div>
                      <Badge variant="verified" className="shrink-0">
                        {Math.round(page.confidence * 100)}%
                      </Badge>
                    </div>

                    <div className="mt-1 truncate font-mono text-xs text-slate-500">
                      {page.path}
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1">
                      {page.signals.slice(0, 3).map((sig, i) => (
                        <span
                          key={`${sig.signal}-${i}`}
                          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700"
                        >
                          {sig.signal}
                        </span>
                      ))}
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                      <span className="flex items-center gap-1">
                        <ExternalLink className="h-3 w-3 text-emerald-600" />
                        {page.incomingLinks.length} in · {page.internalLinksOut.length} out
                      </span>
                      <span className="flex items-center gap-1 font-mono text-[10px]">
                        {(page.health?.status === 'broken' || page.statusCode >= 400) && (
                          <ShieldAlert className="h-3 w-3 text-rose-600" />
                        )}
                        {page.fetchMethod.toUpperCase()} · {page.health?.httpStatus ?? page.statusCode}
                      </span>
                    </div>
                  </Card>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
