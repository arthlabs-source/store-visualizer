'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Globe, Loader2, Play, Settings2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { CrawlConfig, StoreGraphSnapshot } from '@/types/storegraph';

interface CrawlControlBarProps {
  snapshot: StoreGraphSnapshot | null;
  isCrawling: boolean;
  isVerifying: boolean;
  onStartCrawl: (config: Partial<CrawlConfig> & { storeUrl: string }) => void;
  onVerifyLinks: () => void;
  onClearStore: () => void;
}

export function CrawlControlBar({
  snapshot,
  isCrawling,
  isVerifying,
  onStartCrawl,
  onVerifyLinks,
  onClearStore,
}: CrawlControlBarProps) {
  const [storeUrl, setStoreUrl] = useState(snapshot?.store.origin ?? '');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [maxPages, setMaxPages] = useState(35);
  const [maxCollectionPages, setMaxCollectionPages] = useState(3);
  const [maxProducts, setMaxProducts] = useState(25);
  const [useBrowserFallback, setUseBrowserFallback] = useState(true);
  const [respectRobotsTxt, setRespectRobotsTxt] = useState(true);

  useEffect(() => {
    if (snapshot?.store.origin) {
      setStoreUrl(snapshot.store.origin);
    }
  }, [snapshot?.store.origin]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeUrl.trim() || isCrawling) return;
    onStartCrawl({
      storeUrl: storeUrl.trim(),
      maxPages,
      maxCollectionPages,
      maxProducts,
      useBrowserFallback,
      respectRobotsTxt,
    });
  };

  return (
    <div className="border-b border-slate-200 bg-white px-4 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <form onSubmit={handleSubmit} className="flex flex-1 flex-wrap items-center gap-2 min-w-[260px]">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Globe className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={storeUrl}
              onChange={(e) => setStoreUrl(e.target.value)}
              placeholder="Enter any public Shopify storefront URL (e.g. https://store.com)"
              className="pl-8"
              disabled={isCrawling}
            />
          </div>

          <Button type="submit" disabled={isCrawling || !storeUrl.trim()}>
            {isCrawling ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Crawling...
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                Discover Store
              </>
            )}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowAdvanced((v) => !v)}
          >
            <Settings2 className="h-3.5 w-3.5" />
            Options
          </Button>

          {snapshot && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isVerifying || isCrawling}
                onClick={onVerifyLinks}
              >
                {isVerifying ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Verifying...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    Verify Live Links
                  </>
                )}
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isCrawling || isVerifying}
                onClick={() => {
                  setStoreUrl('');
                  onClearStore();
                }}
                title="Clear cached store from browser database"
              >
                <Trash2 className="h-3.5 w-3.5 text-slate-500" />
                Clear
              </Button>
            </>
          )}
        </form>
      </div>

      {showAdvanced && (
        <div className="mt-2.5 flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-700">
          <label className="flex items-center gap-1.5">
            <span>Max Pages:</span>
            <input
              type="number"
              min={5}
              max={120}
              value={maxPages}
              onChange={(e) => setMaxPages(Number(e.target.value))}
              className="w-16 rounded border border-slate-200 bg-white px-2 py-1 text-xs"
            />
          </label>
          <label className="flex items-center gap-1.5">
            <span>Pagination Depth:</span>
            <input
              type="number"
              min={1}
              max={10}
              value={maxCollectionPages}
              onChange={(e) => setMaxCollectionPages(Number(e.target.value))}
              className="w-14 rounded border border-slate-200 bg-white px-2 py-1 text-xs"
            />
          </label>
          <label className="flex items-center gap-1.5">
            <span>Max Products:</span>
            <input
              type="number"
              min={0}
              max={80}
              value={maxProducts}
              onChange={(e) => setMaxProducts(Number(e.target.value))}
              className="w-16 rounded border border-slate-200 bg-white px-2 py-1 text-xs"
            />
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={useBrowserFallback}
              onChange={(e) => setUseBrowserFallback(e.target.checked)}
            />
            <span>Playwright JS Fallback</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={respectRobotsTxt}
              onChange={(e) => setRespectRobotsTxt(e.target.checked)}
            />
            <span>Respect robots.txt</span>
          </label>
        </div>
      )}
    </div>
  );
}
