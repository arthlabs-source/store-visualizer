'use client';

import { AlertTriangle, CheckCircle2, Database, FileCode2, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { StoreExplorerSnapshot } from '@/types/store';

interface DataSourceBannerProps {
  snapshot: StoreExplorerSnapshot;
  isRefreshing: boolean;
  onRefresh: () => void;
}

export function DataSourceBanner({
  snapshot,
  isRefreshing,
  onRefresh,
}: DataSourceBannerProps) {
  const { dataSources, mode } = snapshot;

  return (
    <div className="border-b border-slate-200 bg-white px-5 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={dataSources.shopifyApiConnected ? 'verified' : 'demo'}>
            <Database className="h-3 w-3" />
            {dataSources.shopifyApiConnected
              ? `Shopify Admin API (${dataSources.shopifyStoreDomain})`
              : 'Store Entities: Demo Fallback Data'}
          </Badge>

          <Badge variant={dataSources.themeSourceConnected ? 'verified' : 'inferred'}>
            <FileCode2 className="h-3 w-3" />
            {dataSources.themeSourceConnected
              ? `Theme Source: Live Local Inspection (${snapshot.theme.templates.length} templates, ${snapshot.theme.sections.length} sections)`
              : 'Theme Source: Not Connected'}
          </Badge>

          {mode === 'hybrid' && (
            <span className="text-xs text-slate-500">
              Hybrid mode: Theme structure is live; store catalog entities use clearly labelled demo data.
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden text-[11px] text-slate-400 sm:inline">
            Snapshot: {new Date(snapshot.generatedAt).toLocaleTimeString()}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={isRefreshing}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            {isRefreshing ? 'Syncing...' : 'Refresh'}
          </Button>
        </div>
      </div>

      {dataSources.apiWarning && (
        <div className="mt-2 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-1.5 text-xs text-amber-900">
          {dataSources.shopifyApiConnected ? (
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
          ) : (
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
          )}
          <span>{dataSources.apiWarning}</span>
        </div>
      )}
    </div>
  );
}
