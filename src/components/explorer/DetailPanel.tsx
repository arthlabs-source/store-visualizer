'use client';

import {
  CheckCircle2,
  ExternalLink,
  FileCode2,
  FolderTree,
  HelpCircle,
  Layers,
  Package,
  Tag,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { ThemeSectionDefinition, ThemeTemplate } from '@/types/store';
import type {
  CollectionEntity,
  GraphRelationship,
  PageNode,
  ProductEntity,
  VendorEntity,
} from '@/types/storegraph';

export type SelectedStoreGraphEntity =
  | { kind: 'collection'; item: CollectionEntity }
  | { kind: 'product'; item: ProductEntity }
  | { kind: 'vendor'; item: VendorEntity }
  | { kind: 'page'; item: PageNode }
  | { kind: 'relationship'; item: GraphRelationship }
  | { kind: 'template'; item: ThemeTemplate }
  | { kind: 'themeSection'; item: ThemeSectionDefinition }
  | null;

interface DetailPanelProps {
  selected: SelectedStoreGraphEntity;
  onClose: () => void;
  onSelectCollectionById?: (collectionId: string) => void;
  onSelectProductById?: (productId: string) => void;
}

export function DetailPanel({
  selected,
  onClose,
  onSelectCollectionById,
  onSelectProductById,
}: DetailPanelProps) {
  if (!selected) {
    return null;
  }

  return (
    <aside className="w-full shrink-0 border-t border-slate-200 bg-white lg:w-84 lg:border-t-0 lg:border-l overflow-y-auto max-h-[calc(100vh-110px)]">
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          {selected.kind} inspector
        </span>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close inspector">
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="space-y-4 p-4 text-sm">
        {selected.kind === 'collection' && (
          <>
            <div>
              <div className="flex items-start justify-between gap-2">
                <h4 className="text-base font-semibold text-slate-900">{selected.item.title}</h4>
                <Badge
                  variant={
                    selected.item.completeness === 'complete'
                      ? 'verified'
                      : selected.item.completeness === 'partial'
                        ? 'inferred'
                        : 'demo'
                  }
                >
                  {selected.item.completeness}
                </Badge>
              </div>
              <p className="mt-0.5 break-all font-mono text-xs text-slate-500">
                {selected.item.url}
              </p>
              {selected.item.description && (
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  {selected.item.description}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-[11px] text-slate-500">Products Discovered</div>
                <div className="mt-0.5 text-lg font-semibold text-slate-900">
                  {selected.item.productIds.length}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-[11px] text-slate-500">Link Health</div>
                <div className="mt-0.5 text-xs font-semibold text-slate-900">
                  {selected.item.health?.status === 'broken'
                    ? `Broken (${selected.item.health.httpStatus ?? 'Error'})`
                    : selected.item.health?.status === 'empty'
                      ? 'Empty (0 products)'
                      : selected.item.health?.status === 'warning'
                        ? 'Redirect / Warning'
                        : selected.item.health?.httpStatus
                          ? `${selected.item.health.httpStatus} OK`
                          : `${selected.item.pagination.pagesCrawled} page(s)`}
                </div>
              </div>
            </div>

            {selected.item.health?.issue && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                {selected.item.health.issue}
              </div>
            )}

            {selected.item.breadcrumbs.length > 0 && (
              <div>
                <div className="mb-1 text-xs font-medium text-slate-700">Breadcrumbs</div>
                <div className="flex flex-wrap items-center gap-1 text-xs text-slate-600">
                  {selected.item.breadcrumbs.map((b, i) => (
                    <span key={`${b.label}-${i}`} className="rounded bg-slate-100 px-1.5 py-0.5">
                      {b.label}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div>
              <div className="mb-1.5 text-xs font-medium text-slate-700">
                Navigation & Homepage Placements
              </div>
              <div className="flex flex-wrap gap-1.5">
                {selected.item.navigationPlacements.map((p) => (
                  <Badge key={p} variant="info">
                    {p}
                  </Badge>
                ))}
                {selected.item.homepagePlacements.map((p) => (
                  <Badge key={p} variant="verified">
                    {p}
                  </Badge>
                ))}
                {selected.item.navigationPlacements.length === 0 &&
                  selected.item.homepagePlacements.length === 0 && (
                    <span className="text-xs text-slate-400">No direct nav/homepage placement observed</span>
                  )}
              </div>
            </div>

            {selected.item.productIds.length > 0 && (
              <div>
                <div className="mb-1.5 text-xs font-medium text-slate-700">
                  Linked Canonical Products ({selected.item.productIds.length})
                </div>
                <div className="flex flex-wrap gap-1">
                  {selected.item.productIds.map((pid) => (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => onSelectProductById?.(pid)}
                      className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-indigo-700 hover:border-indigo-300 cursor-pointer"
                    >
                      {pid.replace(/^prod-/, '')}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {selected.kind === 'product' && (
          <>
            <div>
              <div className="flex items-start justify-between gap-2">
                <h4 className="text-base font-semibold text-slate-900">{selected.item.title}</h4>
                {selected.item.availability && (
                  <Badge variant="verified">{selected.item.availability}</Badge>
                )}
              </div>
              <p className="mt-0.5 break-all font-mono text-xs text-slate-500">
                {selected.item.canonicalUrl}
              </p>
              {selected.item.description && (
                <p className="mt-2 line-clamp-4 text-xs leading-relaxed text-slate-600">
                  {selected.item.description}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-[11px] text-slate-500">Price</div>
                <div className="mt-0.5 text-sm font-semibold text-slate-900">
                  {selected.item.price
                    ? `${selected.item.currency ?? ''} ${selected.item.price}`.trim()
                    : 'Not exposed'}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-[11px] text-slate-500">Vendor / Brand</div>
                <div className="mt-0.5 text-sm font-semibold text-slate-900">
                  {selected.item.vendor ?? 'Not exposed'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-[11px] text-slate-500">Product Type</div>
                <div className="mt-0.5 font-medium text-slate-800">
                  {selected.item.productType ?? 'Not exposed'}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-[11px] text-slate-500">Variants</div>
                <div className="mt-0.5 font-medium text-slate-800">
                  {selected.item.variants.length} variant(s)
                </div>
              </div>
            </div>

            {selected.item.variants.length > 0 && (
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-700">
                  <Package className="h-3.5 w-3.5" /> Public Variants
                </div>
                <div className="space-y-1">
                  {selected.item.variants.slice(0, 6).map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs"
                    >
                      <span className="font-medium text-slate-800">{v.title}</span>
                      <span className="font-mono text-slate-500">
                        {v.price ? `${v.currency ?? ''} ${v.price}`.trim() : v.sku || '—'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-700">
                <FolderTree className="h-3.5 w-3.5" /> Connected Collections ({selected.item.collectionIds.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {selected.item.collectionIds.map((cid) => (
                  <button
                    key={cid}
                    type="button"
                    onClick={() => onSelectCollectionById?.(cid)}
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-indigo-700 hover:border-indigo-300 cursor-pointer"
                  >
                    {cid.replace(/^col-/, '')}
                  </button>
                ))}
              </div>
            </div>

            {selected.item.tags.length > 0 && (
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-700">
                  <Tag className="h-3.5 w-3.5" /> Exposed Tags
                </div>
                <div className="flex flex-wrap gap-1">
                  {selected.item.tags.map((t) => (
                    <Badge key={t} variant="secondary">
                      {t}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {selected.kind === 'vendor' && (
          <>
            <div>
              <h4 className="text-base font-semibold text-slate-900">{selected.item.name}</h4>
              <p className="mt-0.5 text-xs text-slate-500">
                {selected.item.productIds.length} product(s) across {selected.item.collectionIds.length} collection(s)
              </p>
            </div>
            <div>
              <div className="mb-1.5 text-xs font-medium text-slate-700">Products</div>
              <div className="flex flex-wrap gap-1">
                {selected.item.productIds.map((pid) => (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => onSelectProductById?.(pid)}
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-indigo-700 hover:border-indigo-300 cursor-pointer"
                  >
                    {pid.replace(/^prod-/, '')}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-1.5 text-xs font-medium text-slate-700">Collections</div>
              <div className="flex flex-wrap gap-1">
                {selected.item.collectionIds.map((cid) => (
                  <button
                    key={cid}
                    type="button"
                    onClick={() => onSelectCollectionById?.(cid)}
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-700 hover:border-indigo-300 cursor-pointer"
                  >
                    {cid.replace(/^col-/, '')}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {selected.kind === 'page' && (
          <>
            <div>
              <div className="flex items-start justify-between gap-2">
                <h4 className="text-base font-semibold text-slate-900">{selected.item.title}</h4>
                <Badge variant="outline">{selected.item.pageType}</Badge>
              </div>
              <p className="mt-0.5 break-all font-mono text-xs text-slate-500">
                {selected.item.url}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2">
                <div className="text-[10px] text-slate-500">Confidence</div>
                <div className="font-semibold text-slate-900">
                  {Math.round(selected.item.confidence * 100)}%
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2">
                <div className="text-[10px] text-slate-500">Fetch</div>
                <div className="font-semibold uppercase text-slate-900">
                  {selected.item.fetchMethod}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2">
                <div className="text-[10px] text-slate-500">HTTP</div>
                <div className="font-semibold text-slate-900">{selected.item.statusCode}</div>
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-xs font-medium text-slate-700">
                Classification Signals ({selected.item.signals.length})
              </div>
              <div className="space-y-1.5">
                {selected.item.signals.map((sig, i) => (
                  <div
                    key={`${sig.signal}-${i}`}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-slate-800">{sig.signal}</span>
                      <span className="text-[10px] text-emerald-700">+{sig.weight}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">{sig.detail}</div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1 text-xs font-medium text-slate-700">
                Incoming Links ({selected.item.incomingLinks.length})
              </div>
              <div className="space-y-1 text-[11px] text-slate-600">
                {selected.item.incomingLinks.slice(0, 6).map((l) => (
                  <div key={l} className="flex items-center gap-1 truncate font-mono">
                    <ExternalLink className="h-3 w-3 shrink-0 text-emerald-600" />
                    <span className="truncate">{l}</span>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {selected.kind === 'relationship' && (
          <>
            <div>
              <div className="flex items-start justify-between gap-2">
                <h4 className="font-mono text-sm font-semibold text-slate-900">
                  {selected.item.type}
                </h4>
                <Badge variant={selected.item.observed ? 'verified' : 'inferred'}>
                  {selected.item.observed ? (
                    <>
                      <CheckCircle2 className="h-3 w-3" /> Observed
                    </>
                  ) : (
                    <>
                      <HelpCircle className="h-3 w-3" /> Inferred
                    </>
                  )}
                </Badge>
              </div>
              <p className="mt-1 font-mono text-xs text-slate-600">
                {selected.item.sourceId} → {selected.item.targetId}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-[10px] text-slate-500">Extraction Method</div>
                <div className="mt-0.5 font-mono font-medium text-slate-900">
                  {selected.item.extractionMethod}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-[10px] text-slate-500">Confidence</div>
                <div className="mt-0.5 font-semibold text-slate-900">
                  {Math.round(selected.item.confidence * 100)}%
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="text-[10px] font-medium text-slate-500">Evidence</div>
              <div className="mt-1 text-slate-800">{selected.item.evidence}</div>
              <div className="mt-2 break-all font-mono text-[10px] text-slate-500">
                Source: {selected.item.sourceUrl}
              </div>
            </div>
          </>
        )}

        {selected.kind === 'template' && (
          <>
            <div>
              <h4 className="text-base font-semibold text-slate-900">{selected.item.name}</h4>
              <p className="mt-0.5 font-mono text-xs text-slate-500">
                {selected.item.relativePath}
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                <Layers className="h-3.5 w-3.5" /> Sections ({selected.item.sections.length})
              </div>
              {selected.item.sections.map((sec, idx) => (
                <div
                  key={sec.id}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
                >
                  <span className="font-mono font-medium">
                    {idx + 1}. {sec.type}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}

        {selected.kind === 'themeSection' && (
          <>
            <div>
              <h4 className="text-base font-semibold text-slate-900">{selected.item.name}</h4>
              <p className="mt-0.5 font-mono text-xs text-slate-500">
                {selected.item.relativePath}
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <FileCode2 className="h-3.5 w-3.5" />
              {selected.item.settingsCount} settings · {selected.item.blocks.length} block types
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
