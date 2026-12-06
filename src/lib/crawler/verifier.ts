import fs from 'fs';
import path from 'path';
import * as cheerio from 'cheerio';
import { isSameStoreOrigin, normalizeStoreUrl } from '@/lib/crawler/url-utils';
import { slugify } from '@/lib/utils';
import type { EntityHealth, StoreGraphSnapshot } from '@/types/storegraph';

const CRAWLS_DIR = path.join(process.cwd(), 'data', 'crawls');
const LATEST_FILE = path.join(process.cwd(), 'data', 'latest-storegraph.json');

interface UrlProbeResult {
  httpStatus?: number;
  finalUrl?: string;
  productLinksFound: number;
  error?: string;
}

async function probePublicUrl(url: string, origin: string): Promise<UrlProbeResult> {
  if (!isSameStoreOrigin(url, origin)) {
    return { productLinksFound: 0, error: 'External or non-store origin skipped' };
  }

  try {
    normalizeStoreUrl(url);
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      headers: {
        'User-Agent': 'StoreGraphVerifier/1.0 (+public-storefront-check)',
        Accept: 'text/html,application/xhtml+xml,*/*',
      },
      signal: AbortSignal.timeout(9000),
    });

    const contentType = res.headers.get('content-type') || '';
    let productLinksFound = 0;

    if (res.ok && contentType.includes('text/html')) {
      const html = await res.text();
      const $ = cheerio.load(html);
      productLinksFound = $('main a[href*="/products/"], .collection a[href*="/products/"]').length;
    }

    return {
      httpStatus: res.status,
      finalUrl: res.url,
      productLinksFound,
    };
  } catch (err) {
    return {
      productLinksFound: 0,
      error: err instanceof Error ? err.message : 'Request failed',
    };
  }
}

export interface VerificationSummary {
  checkedUrls: number;
  okCount: number;
  brokenCount: number;
  emptyCount: number;
  warningCount: number;
}

export async function verifySnapshotHealth(
  snapshot: StoreGraphSnapshot
): Promise<{ snapshot: StoreGraphSnapshot; summary: VerificationSummary }> {
  if (snapshot.telemetry.mode === 'sample-public-capture') {
    throw new Error('Cannot verify sample capture URLs. Enter a live public storefront URL first.');
  }

  const origin = snapshot.store.origin;
  const checkedAt = new Date().toISOString();

  // Gather all unique store URLs to verify
  const urlSet = new Set<string>();
  for (const c of snapshot.collections) urlSet.add(c.url);
  for (const p of snapshot.pages) urlSet.add(p.url);
  for (const m of snapshot.navigationMenus) {
    for (const item of m.items) {
      if (item.resolvedUrl) urlSet.add(item.resolvedUrl);
    }
  }

  const urls = Array.from(urlSet).slice(0, 80);
  const probes = new Map<string, UrlProbeResult>();

  // Concurrency pool of 6
  const concurrency = 6;
  let cursor = 0;
  async function worker() {
    while (cursor < urls.length) {
      const idx = cursor++;
      const target = urls[idx];
      const result = await probePublicUrl(target, origin);
      probes.set(target, result);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, urls.length) }, () => worker()));

  let okCount = 0;
  let brokenCount = 0;
  let emptyCount = 0;
  let warningCount = 0;

  const evalHealth = (
    url: string,
    opts?: { isCollection?: boolean; knownProductsCount?: number; completeness?: string }
  ): EntityHealth => {
    const probe = probes.get(url);
    if (!probe) {
      return { status: 'unchecked', checkedAt };
    }
    if (probe.error || !probe.httpStatus || probe.httpStatus >= 400) {
      brokenCount += 1;
      return {
        status: 'broken',
        httpStatus: probe.httpStatus,
        issue: probe.error || `HTTP ${probe.httpStatus} (Broken link)`,
        checkedAt,
      };
    }

    if (opts?.isCollection) {
      const totalVisible = Math.max(opts.knownProductsCount ?? 0, probe.productLinksFound);
      if (totalVisible === 0) {
        emptyCount += 1;
        return {
          status: 'empty',
          httpStatus: probe.httpStatus,
          issue: 'Collection page returned 200 OK but 0 products were found',
          checkedAt,
        };
      }
      if (probe.finalUrl && new URL(probe.finalUrl).pathname !== new URL(url).pathname) {
        warningCount += 1;
        return {
          status: 'warning',
          httpStatus: probe.httpStatus,
          issue: `Redirected to ${new URL(probe.finalUrl).pathname}`,
          checkedAt,
        };
      }
    }

    okCount += 1;
    return {
      status: 'ok',
      httpStatus: probe.httpStatus,
      checkedAt,
    };
  };

  const updated: StoreGraphSnapshot = {
    ...snapshot,
    collections: snapshot.collections.map((c) => ({
      ...c,
      health: evalHealth(c.url, {
        isCollection: true,
        knownProductsCount: c.productIds.length,
        completeness: c.completeness,
      }),
    })),
    pages: snapshot.pages.map((p) => ({
      ...p,
      health: evalHealth(p.url),
    })),
    navigationMenus: snapshot.navigationMenus.map((m) => ({
      ...m,
      items: m.items.map((item) => ({
        ...item,
        health: item.resolvedUrl ? evalHealth(item.resolvedUrl) : undefined,
      })),
    })),
  };

  try {
    fs.mkdirSync(CRAWLS_DIR, { recursive: true });
    fs.writeFileSync(
      path.join(CRAWLS_DIR, `${slugify(updated.store.domain)}.json`),
      JSON.stringify(updated, null, 2),
      'utf-8'
    );
    fs.writeFileSync(LATEST_FILE, JSON.stringify(updated, null, 2), 'utf-8');
  } catch {
    // Non-fatal
  }

  return {
    snapshot: updated,
    summary: {
      checkedUrls: urls.length,
      okCount,
      brokenCount,
      emptyCount,
      warningCount,
    },
  };
}
