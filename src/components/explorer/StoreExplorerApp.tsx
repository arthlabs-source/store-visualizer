'use client';

import { useState } from 'react';
import {
  ChevronRight,
  Compass,
  FileText,
  FolderTree,
  GitBranch,
  LayoutDashboard,
  Layers,
  Menu,
  Network,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';
import { CrawlControlBar, type SavedCrawlItem } from '@/components/explorer/CrawlControlBar';
import { DetailPanel, type SelectedStoreGraphEntity } from '@/components/explorer/DetailPanel';
import { CollectionMapView } from '@/components/views/CollectionMapView';
import { CustomerJourneyView } from '@/components/views/CustomerJourneyView';
import { OverviewView, type StoreGraphTab } from '@/components/views/OverviewView';
import { PageExplorerView } from '@/components/views/PageExplorerView';
import { ProductGraphView } from '@/components/views/ProductGraphView';
import { RelationshipsView } from '@/components/views/RelationshipsView';
import { ThemeStructureView } from '@/components/views/ThemeStructureView';
import type { ThemeInspectionData } from '@/types/store';
import type { CrawlConfig, StoreGraphSnapshot } from '@/types/storegraph';

interface StoreExplorerAppProps {
  initialSnapshot: StoreGraphSnapshot;
  initialSavedCrawls: SavedCrawlItem[];
  localTheme: ThemeInspectionData | null;
}

export function StoreExplorerApp({
  initialSnapshot,
  initialSavedCrawls,
  localTheme,
}: StoreExplorerAppProps) {
  const [snapshot, setSnapshot] = useState<StoreGraphSnapshot>(initialSnapshot);
  const [savedCrawls, setSavedCrawls] = useState<SavedCrawlItem[]>(initialSavedCrawls);
  const [activeTab, setActiveTab] = useState<StoreGraphTab>('overview');
  const [selected, setSelected] = useState<SelectedStoreGraphEntity>(null);
  const [activeTemplateName, setActiveTemplateName] = useState<string>('index');
  const [isCrawling, setIsCrawling] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifySummary, setVerifySummary] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const navItems: Array<{
    id: StoreGraphTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    { id: 'overview', label: 'Store Overview', icon: <LayoutDashboard className="h-4 w-4 shrink-0" /> },
    {
      id: 'collections',
      label: 'Collection Hierarchy',
      icon: <FolderTree className="h-4 w-4 shrink-0" />,
      badge: snapshot.collections.length,
    },
    {
      id: 'products',
      label: 'Products & Vendors',
      icon: <Package className="h-4 w-4 shrink-0" />,
      badge: snapshot.products.length,
    },
    { id: 'journeys', label: 'Nav & Storefront Flow', icon: <GitBranch className="h-4 w-4 shrink-0" /> },
    {
      id: 'pages',
      label: 'Pages & Signals',
      icon: <FileText className="h-4 w-4 shrink-0" />,
      badge: snapshot.pages.length,
    },
    {
      id: 'relationships',
      label: 'Relationship Ledger',
      icon: <Network className="h-4 w-4 shrink-0" />,
      badge: snapshot.relationships.length,
    },
    ...(localTheme
      ? [{ id: 'theme' as StoreGraphTab, label: 'Local Theme Source', icon: <Layers className="h-4 w-4 shrink-0" /> }]
      : []),
  ];

  const handleStartCrawl = async (config: Partial<CrawlConfig> & { storeUrl: string }) => {
    setIsCrawling(true);
    setErrorBanner(null);
    setVerifySummary(null);
    setSelected(null);
    try {
      const res = await fetch('/api/crawl', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Public storefront crawl failed.');
      }
      setSnapshot(data.snapshot as StoreGraphSnapshot);
      setSavedCrawls(data.savedCrawls as SavedCrawlItem[]);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Crawl failed.');
    } finally {
      setIsCrawling(false);
    }
  };

  const handleLoadSavedCrawl = async (fileName: string) => {
    setIsCrawling(true);
    setErrorBanner(null);
    setVerifySummary(null);
    setSelected(null);
    try {
      const res = await fetch(`/api/crawl?file=${encodeURIComponent(fileName)}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not load saved crawl.');
      }
      setSnapshot(data.snapshot as StoreGraphSnapshot);
      setSavedCrawls(data.savedCrawls as SavedCrawlItem[]);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Load failed.');
    } finally {
      setIsCrawling(false);
    }
  };

  const handleVerifyLinks = async () => {
    setIsVerifying(true);
    setErrorBanner(null);
    setVerifySummary(null);
    try {
      const res = await fetch('/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ snapshot }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Link verification failed.');
      }
      setSnapshot(data.snapshot as StoreGraphSnapshot);
      if (data.savedCrawls) setSavedCrawls(data.savedCrawls as SavedCrawlItem[]);
      const s = data.summary as {
        checkedUrls: number;
        okCount: number;
        brokenCount: number;
        emptyCount: number;
        warningCount: number;
      };
      setVerifySummary(
        `Verified ${s.checkedUrls} live links: ${s.okCount} OK · ${s.brokenCount} Broken · ${s.emptyCount} Empty collections · ${s.warningCount} Warnings`
      );
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleSelectCollectionById = (collectionId: string) => {
    const col = snapshot.collections.find((c) => c.id === collectionId);
    if (col) {
      setSelected({ kind: 'collection', item: col });
      setActiveTab('collections');
    }
  };

  const handleSelectProductById = (productId: string) => {
    const prod = snapshot.products.find((p) => p.id === productId);
    if (prod) {
      setSelected({ kind: 'product', item: prod });
      setActiveTab('products');
    }
  };

  const activeNavLabel = navItems.find((n) => n.id === activeTab)?.label ?? 'Store Overview';

  const selectedId =
    selected?.kind === 'collection' ||
    selected?.kind === 'product' ||
    selected?.kind === 'vendor' ||
    selected?.kind === 'page' ||
    selected?.kind === 'relationship'
      ? selected.item.id
      : null;

  const selectedBreadcrumb =
    selected?.kind === 'collection' ||
    selected?.kind === 'product' ||
    selected?.kind === 'page'
      ? selected.item.title
      : selected?.kind === 'vendor'
        ? selected.item.name
        : selected?.kind === 'relationship'
          ? selected.item.type
          : selected?.kind === 'template' || selected?.kind === 'themeSection'
            ? selected.item.fileName
            : null;

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Collapsible Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r border-slate-200 bg-white transition-all duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        } ${sidebarCollapsed ? 'lg:w-16 w-60' : 'w-60'}`}
      >
        <div className="flex h-13 items-center justify-between border-b border-slate-200 px-3">
          {!sidebarCollapsed && (
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
                <Compass className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-xs font-bold tracking-tight text-slate-900">
                  StoreGraph
                </div>
                <div className="truncate text-[10px] text-slate-500">
                  {snapshot.store.domain}
                </div>
              </div>
            </div>
          )}

          {sidebarCollapsed && (
            <div className="mx-auto hidden h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-white lg:flex">
              <Compass className="h-4 w-4" />
            </div>
          )}

          <button
            type="button"
            className="hidden rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 lg:inline-flex cursor-pointer"
            onClick={() => setSidebarCollapsed((c) => !c)}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            className="lg:hidden text-slate-500"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-2">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={item.label}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center rounded-lg px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                  sidebarCollapsed ? 'lg:justify-center' : 'justify-between'
                } ${
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {item.icon}
                  <span className={sidebarCollapsed ? 'lg:hidden truncate' : 'truncate'}>
                    {item.label}
                  </span>
                </span>
                {!sidebarCollapsed && item.badge !== undefined && (
                  <span
                    className={`ml-2 shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] ${
                      isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {!sidebarCollapsed && (
          <div className="border-t border-slate-200 p-3 text-[11px] text-slate-500">
            <div className="truncate font-medium text-slate-700">{snapshot.store.name}</div>
            <div className="mt-0.5 truncate font-mono text-[10px]">{snapshot.store.origin}</div>
          </div>
        )}
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-13 items-center justify-between border-b border-slate-200 bg-white px-4">
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              className="rounded-md border border-slate-200 p-1.5 text-slate-600 lg:hidden"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="font-medium text-slate-500">StoreGraph</span>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
            <span className="font-semibold text-slate-900">{activeNavLabel}</span>
            {selectedBreadcrumb && (
              <>
                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                <span className="truncate font-mono text-indigo-700">{selectedBreadcrumb}</span>
              </>
            )}
          </div>
        </header>

        <CrawlControlBar
          snapshot={snapshot}
          savedCrawls={savedCrawls}
          isCrawling={isCrawling}
          isVerifying={isVerifying}
          onStartCrawl={handleStartCrawl}
          onLoadSavedCrawl={handleLoadSavedCrawl}
          onVerifyLinks={handleVerifyLinks}
        />

        {verifySummary && (
          <div className="flex items-center justify-between border-b border-emerald-200 bg-emerald-50 px-5 py-2 text-xs text-emerald-900">
            <span>{verifySummary}</span>
            <button
              type="button"
              className="text-emerald-700 hover:underline cursor-pointer"
              onClick={() => setVerifySummary(null)}
            >
              Dismiss
            </button>
          </div>
        )}

        {errorBanner && (
          <div className="border-b border-rose-200 bg-rose-50 px-5 py-2 text-xs text-rose-800">
            Error: {errorBanner}
          </div>
        )}

        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <main className="min-w-0 flex-1 overflow-y-auto">
            {activeTab === 'overview' && (
              <OverviewView
                snapshot={snapshot}
                onNavigateTab={setActiveTab}
                onSelectEntity={setSelected}
              />
            )}

            {activeTab === 'collections' && (
              <CollectionMapView
                snapshot={snapshot}
                selectedId={selectedId}
                isVerifying={isVerifying}
                onVerifyLinks={handleVerifyLinks}
                onSelectCollection={setSelected}
              />
            )}

            {activeTab === 'products' && (
              <ProductGraphView
                snapshot={snapshot}
                selectedId={selectedId}
                onSelectEntity={setSelected}
              />
            )}

            {activeTab === 'journeys' && (
              <CustomerJourneyView snapshot={snapshot} onSelectEntity={setSelected} />
            )}

            {activeTab === 'pages' && (
              <PageExplorerView
                snapshot={snapshot}
                selectedPageId={selectedId}
                isVerifying={isVerifying}
                onVerifyLinks={handleVerifyLinks}
                onSelectPage={setSelected}
              />
            )}

            {activeTab === 'relationships' && (
              <RelationshipsView
                snapshot={snapshot}
                selectedRelId={selectedId}
                onSelectRelationship={setSelected}
              />
            )}

            {activeTab === 'theme' && localTheme && (
              <ThemeStructureView
                theme={localTheme}
                activeTemplateName={activeTemplateName}
                onSelectTemplateName={setActiveTemplateName}
                onSelectEntity={setSelected}
              />
            )}
          </main>

          <DetailPanel
            selected={selected}
            onClose={() => setSelected(null)}
            onSelectCollectionById={handleSelectCollectionById}
            onSelectProductById={handleSelectProductById}
          />
        </div>
      </div>
    </div>
  );
}
