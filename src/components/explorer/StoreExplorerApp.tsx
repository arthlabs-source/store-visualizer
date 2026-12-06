'use client';

import { useEffect, useState } from 'react';
import {
  ChevronRight,
  Compass,
  FileText,
  FolderTree,
  GitBranch,
  Globe,
  LayoutDashboard,
  Layers,
  Loader2,
  Menu,
  Network,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';
import { CrawlControlBar } from '@/components/explorer/CrawlControlBar';
import { DetailPanel, type SelectedStoreGraphEntity } from '@/components/explorer/DetailPanel';
import { CollectionMapView } from '@/components/views/CollectionMapView';
import { CustomerJourneyView } from '@/components/views/CustomerJourneyView';
import { OverviewView, type StoreGraphTab } from '@/components/views/OverviewView';
import { PageExplorerView } from '@/components/views/PageExplorerView';
import { ProductGraphView } from '@/components/views/ProductGraphView';
import { RelationshipsView } from '@/components/views/RelationshipsView';
import { ThemeStructureView } from '@/components/views/ThemeStructureView';
import {
  clearLatestStoreFromChromeDB,
  loadLatestStoreFromChromeDB,
  saveLatestStoreToChromeDB,
} from '@/lib/browser-db';
import type { ThemeInspectionData } from '@/types/store';
import type { CrawlConfig, StoreGraphSnapshot } from '@/types/storegraph';

interface StoreExplorerAppProps {
  localTheme: ThemeInspectionData | null;
}

export function StoreExplorerApp({ localTheme }: StoreExplorerAppProps) {
  const [snapshot, setSnapshot] = useState<StoreGraphSnapshot | null>(null);
  const [isHydratingDb, setIsHydratingDb] = useState(true);
  const [activeTab, setActiveTab] = useState<StoreGraphTab>('overview');
  const [selected, setSelected] = useState<SelectedStoreGraphEntity>(null);
  const [activeTemplateName, setActiveTemplateName] = useState<string>('index');
  const [isCrawling, setIsCrawling] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifySummary, setVerifySummary] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // Hydrate latest analyzed store from Chrome IndexedDB for instant reload access
  useEffect(() => {
    let active = true;
    loadLatestStoreFromChromeDB()
      .then((cached) => {
        if (active && cached) {
          setSnapshot(cached);
        }
      })
      .finally(() => {
        if (active) setIsHydratingDb(false);
      });
    return () => {
      active = false;
    };
  }, []);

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
      badge: snapshot?.collections.length,
    },
    {
      id: 'products',
      label: 'Products & Vendors',
      icon: <Package className="h-4 w-4 shrink-0" />,
      badge: snapshot?.products.length,
    },
    { id: 'journeys', label: 'Nav & Storefront Flow', icon: <GitBranch className="h-4 w-4 shrink-0" /> },
    {
      id: 'pages',
      label: 'Pages & Signals',
      icon: <FileText className="h-4 w-4 shrink-0" />,
      badge: snapshot?.pages.length,
    },
    {
      id: 'relationships',
      label: 'Relationship Ledger',
      icon: <Network className="h-4 w-4 shrink-0" />,
      badge: snapshot?.relationships.length,
    },
    ...(localTheme
      ? [{ id: 'theme' as StoreGraphTab, label: 'Local Theme Source', icon: <Layers className="h-4 w-4 shrink-0" /> }]
      : []),
  ];

  const clearOldProposalKeys = (keepDomain?: string) => {
    if (typeof window === 'undefined') return;
    try {
      for (const key of Object.keys(window.localStorage)) {
        if (key.startsWith('storegraph-proposals:') && (!keepDomain || !key.includes(keepDomain))) {
          window.localStorage.removeItem(key);
        }
      }
    } catch {
      // ignore
    }
  };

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
      const nextSnapshot = data.snapshot as StoreGraphSnapshot;
      clearOldProposalKeys(nextSnapshot.store.domain);
      await saveLatestStoreToChromeDB(nextSnapshot);
      setSnapshot(nextSnapshot);
      setActiveTab('overview');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Crawl failed.');
    } finally {
      setIsCrawling(false);
    }
  };

  const handleVerifyLinks = async () => {
    if (!snapshot) return;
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
      const verifiedSnapshot = data.snapshot as StoreGraphSnapshot;
      await saveLatestStoreToChromeDB(verifiedSnapshot);
      setSnapshot(verifiedSnapshot);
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

  const handleClearStore = async () => {
    clearOldProposalKeys();
    await clearLatestStoreFromChromeDB();
    setSnapshot(null);
    setSelected(null);
    setVerifySummary(null);
    setErrorBanner(null);
  };

  const handleSelectCollectionById = (collectionId: string) => {
    if (!snapshot) return;
    const col = snapshot.collections.find((c) => c.id === collectionId);
    if (col) {
      setSelected({ kind: 'collection', item: col });
      setActiveTab('collections');
    }
  };

  const handleSelectProductById = (productId: string) => {
    if (!snapshot) return;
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
                  {snapshot ? snapshot.store.domain : 'Ready to discover'}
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
            const disabled = !snapshot && item.id !== 'theme';
            return (
              <button
                key={item.id}
                type="button"
                title={item.label}
                disabled={disabled}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                  disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
                } ${sidebarCollapsed ? 'lg:justify-center' : 'justify-between'} ${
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

        {!sidebarCollapsed && snapshot && (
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
          key={snapshot?.store.origin ?? 'empty'}
          snapshot={snapshot}
          isCrawling={isCrawling}
          isVerifying={isVerifying}
          onStartCrawl={handleStartCrawl}
          onVerifyLinks={handleVerifyLinks}
          onClearStore={handleClearStore}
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
            {isHydratingDb ? (
              <div className="flex h-full min-h-[420px] items-center justify-center text-xs text-slate-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading cached store from browser database...
              </div>
            ) : !snapshot && activeTab !== 'theme' ? (
              <div className="flex h-full min-h-[480px] flex-col items-center justify-center p-8 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-white shadow-xs">
                  <Globe className="h-6 w-6 text-slate-700" />
                </div>
                <h2 className="mt-4 text-base font-semibold text-slate-900">
                  Discover Any Public Shopify Storefront
                </h2>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                  Enter a storefront URL in the bar above and click <strong>Discover Store</strong> to map collections, hierarchy, products, vendors, navigation, and page health.
                </p>
                <p className="mt-3 text-[11px] text-slate-400">
                  Your latest analyzed store is cached locally in Chrome&apos;s IndexedDB and automatically replaced when you analyze a new store.
                </p>
              </div>
            ) : (
              <div key={snapshot?.id ?? 'empty'} className="h-full">
                {snapshot && activeTab === 'overview' && (
                  <OverviewView
                    snapshot={snapshot}
                    onNavigateTab={setActiveTab}
                    onSelectEntity={setSelected}
                  />
                )}

                {snapshot && activeTab === 'collections' && (
                  <CollectionMapView
                    snapshot={snapshot}
                    selectedId={selectedId}
                    isVerifying={isVerifying}
                    onVerifyLinks={handleVerifyLinks}
                    onSelectCollection={setSelected}
                  />
                )}

                {snapshot && activeTab === 'products' && (
                  <ProductGraphView
                    snapshot={snapshot}
                    selectedId={selectedId}
                    onSelectEntity={setSelected}
                  />
                )}

                {snapshot && activeTab === 'journeys' && (
                  <CustomerJourneyView snapshot={snapshot} onSelectEntity={setSelected} />
                )}

                {snapshot && activeTab === 'pages' && (
                  <PageExplorerView
                    snapshot={snapshot}
                    selectedPageId={selectedId}
                    isVerifying={isVerifying}
                    onVerifyLinks={handleVerifyLinks}
                    onSelectPage={setSelected}
                  />
                )}

                {snapshot && activeTab === 'relationships' && (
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
              </div>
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
