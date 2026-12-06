import * as cheerio from 'cheerio';
import { canonicalizeUrl } from '@/lib/crawler/url-utils';

export interface SitemapDiscoveryResult {
  discoveredSitemaps: string[];
  collectionUrls: string[];
  pageUrls: string[];
  blogUrls: string[];
  productUrls: string[];
  otherUrls: string[];
}

async function fetchXml(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'StoreGraphCrawler/1.0 (+public-storefront-discovery)',
        Accept: 'application/xml, text/xml, */*',
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    const text = await res.text();
    if (!text.includes('<')) return null;
    return text;
  } catch {
    return null;
  }
}

function categorizeUrl(
  url: string,
  buckets: SitemapDiscoveryResult
): void {
  try {
    const pathname = new URL(url).pathname.toLowerCase();
    if (pathname.includes('/collections/')) {
      buckets.collectionUrls.push(url);
    } else if (pathname.includes('/products/')) {
      buckets.productUrls.push(url);
    } else if (pathname.includes('/blogs/')) {
      buckets.blogUrls.push(url);
    } else if (pathname.includes('/pages/')) {
      buckets.pageUrls.push(url);
    } else {
      buckets.otherUrls.push(url);
    }
  } catch {
    // ignore malformed URL
  }
}

export async function discoverSitemaps(
  origin: string,
  robotsSitemaps: string[]
): Promise<SitemapDiscoveryResult> {
  const result: SitemapDiscoveryResult = {
    discoveredSitemaps: [],
    collectionUrls: [],
    pageUrls: [],
    blogUrls: [],
    productUrls: [],
    otherUrls: [],
  };

  const candidates = Array.from(
    new Set([
      ...robotsSitemaps,
      `${origin}/sitemap.xml`,
    ])
  );

  const visitedSitemaps = new Set<string>();
  const seenUrls = new Set<string>();

  async function processSitemap(sitemapUrl: string, depth: number): Promise<void> {
    if (visitedSitemaps.has(sitemapUrl) || depth > 2 || visitedSitemaps.size >= 16) {
      return;
    }
    visitedSitemaps.add(sitemapUrl);

    const xml = await fetchXml(sitemapUrl);
    if (!xml) return;

    result.discoveredSitemaps.push(sitemapUrl);

    const $ = cheerio.load(xml, { xmlMode: true });

    // Sitemap index -> child sitemaps
    const childSitemaps = $('sitemap > loc')
      .map((_, el) => $(el).text().trim())
      .get()
      .filter(Boolean);

    for (const childUrl of childSitemaps.slice(0, 12)) {
      await processSitemap(childUrl, depth + 1);
    }

    // URL set -> page locations
    const locs = $('url > loc')
      .map((_, el) => $(el).text().trim())
      .get()
      .filter(Boolean);

    for (const loc of locs) {
      const normalized = canonicalizeUrl(loc, origin);
      if (!normalized || seenUrls.has(normalized)) continue;
      seenUrls.add(normalized);
      categorizeUrl(normalized, result);
    }
  }

  for (const candidate of candidates) {
    await processSitemap(candidate, 0);
  }

  return result;
}
