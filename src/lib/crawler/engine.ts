import fs from 'fs';
import path from 'path';
import * as cheerio from 'cheerio';
import {
  classifyPage,
  extractBreadcrumbs,
  extractCollectionDetails,
  extractHomepageSections,
  extractInternalLinks,
  extractJsonLd,
  extractNavigationMenus,
  extractProductDetails,
} from '@/lib/crawler/extractors';
import { BrowserPool, fetchPageHtml } from '@/lib/crawler/fetcher';
import { fetchAndParseRobots, isUrlAllowedByRobots } from '@/lib/crawler/robots';
import { discoverSitemaps } from '@/lib/crawler/sitemap';
import { canonicalizeUrl, extractHandleFromPath, normalizeStoreUrl } from '@/lib/crawler/url-utils';
import { slugify } from '@/lib/utils';
import type {
  ArticleEntity,
  BlogEntity,
  CollectionEntity,
  CrawlConfig,
  GraphRelationship,
  HomepageSectionEntity,
  NavigationMenuEntity,
  PageNode,
  ProductEntity,
  ProductTypeEntity,
  StoreEntity,
  StoreGraphSnapshot,
  TagEntity,
  VendorEntity,
} from '@/types/storegraph';

const CRAWLS_DIR = path.join(process.cwd(), 'data', 'crawls');
const LATEST_FILE = path.join(process.cwd(), 'data', 'latest-storegraph.json');

interface QueueEntry {
  url: string;
  priority: number;
  sourceUrl: string;
  hint?: 'collection' | 'product' | 'page' | 'blog' | 'other';
  collectionPageDepth?: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function runPublicStoreCrawl(
  rawConfig: Partial<CrawlConfig> & { storeUrl: string }
): Promise<StoreGraphSnapshot> {
  const startedAt = new Date();
  const { origin, domain } = normalizeStoreUrl(rawConfig.storeUrl);

  const config: CrawlConfig = {
    storeUrl: origin,
    maxPages: Math.min(Math.max(rawConfig.maxPages ?? 35, 5), 120),
    maxCollectionPages: Math.min(Math.max(rawConfig.maxCollectionPages ?? 3, 1), 10),
    maxProducts: Math.min(Math.max(rawConfig.maxProducts ?? 25, 0), 80),
    useBrowserFallback: rawConfig.useBrowserFallback ?? true,
    respectRobotsTxt: rawConfig.respectRobotsTxt ?? true,
    crawlDelayMs: Math.min(Math.max(rawConfig.crawlDelayMs ?? 150, 0), 2000),
  };

  const robots = await fetchAndParseRobots(origin);
  const sitemapData = await discoverSitemaps(origin, robots.sitemaps);

  const browserPool = new BrowserPool();
  const queueStats = {
    discovered: 0,
    crawled: 0,
    skippedByRobots: 0,
    failed: 0,
    httpFetches: 0,
    browserRenders: 0,
  };
  const errors: Array<{ url: string; reason: string }> = [];

  const pagesMap = new Map<string, PageNode>();
  const collectionsByHandle = new Map<string, CollectionEntity>();
  const productsByDedupKey = new Map<string, ProductEntity>();
  const collectionProductLinks = new Map<string, Set<string>>(); // colHandle -> product dedupKeys
  const incomingLinksMap = new Map<string, Set<string>>();
  const blogsMap = new Map<string, BlogEntity>();
  const articlesMap = new Map<string, ArticleEntity>();

  let navigationMenus: NavigationMenuEntity[] = [];
  let homepageSections: HomepageSectionEntity[] = [];
  let storeEntity: StoreEntity = {
    id: `store-${slugify(domain)}`,
    domain,
    origin,
    name: domain,
    description: null,
    currency: null,
    themeHint: null,
  };

  const visited = new Set<string>();
  const queued = new Set<string>();
  const queue: QueueEntry[] = [];

  const enqueue = (entry: QueueEntry) => {
    const clean = canonicalizeUrl(entry.url, origin);
    if (!clean || visited.has(clean) || queued.has(clean)) return;

    if (config.respectRobotsTxt && !isUrlAllowedByRobots(clean, robots)) {
      queueStats.skippedByRobots += 1;
      return;
    }

    queued.add(clean);
    queueStats.discovered += 1;
    queue.push({ ...entry, url: clean });
  };

  const recordIncoming = (targetUrl: string, sourceUrl: string) => {
    if (!incomingLinksMap.has(targetUrl)) incomingLinksMap.set(targetUrl, new Set());
    incomingLinksMap.get(targetUrl)!.add(sourceUrl);
  };

  try {
    // Seed 1: Homepage always first (priority 100)
    enqueue({ url: `${origin}/`, priority: 100, sourceUrl: origin, hint: 'other' });

    // Seed 2: Sitemap collections, pages, blogs, products
    sitemapData.collectionUrls.slice(0, 40).forEach((u) =>
      enqueue({ url: u, priority: 75, sourceUrl: `${origin}/sitemap.xml`, hint: 'collection' })
    );
    sitemapData.pageUrls.slice(0, 30).forEach((u) =>
      enqueue({ url: u, priority: 65, sourceUrl: `${origin}/sitemap.xml`, hint: 'page' })
    );
    sitemapData.blogUrls.slice(0, 20).forEach((u) =>
      enqueue({ url: u, priority: 55, sourceUrl: `${origin}/sitemap.xml`, hint: 'blog' })
    );
    sitemapData.productUrls.slice(0, config.maxProducts).forEach((u) =>
      enqueue({ url: u, priority: 30, sourceUrl: `${origin}/sitemap.xml`, hint: 'product' })
    );

    let productsCrawled = 0;
    const effectiveDelay = Math.max(config.crawlDelayMs, robots.crawlDelayMs ?? 0);

    while (queue.length > 0 && queueStats.crawled < config.maxPages) {
      queue.sort((a, b) => b.priority - a.priority);
      const current = queue.shift()!;
      if (visited.has(current.url)) continue;

      if (current.hint === 'product' && productsCrawled >= config.maxProducts) {
        continue;
      }

      visited.add(current.url);
      if (queueStats.crawled > 0 && effectiveDelay > 0) {
        await sleep(effectiveDelay);
      }

      const isHomepage = new URL(current.url).pathname === '/' || new URL(current.url).pathname === '';

      let fetched;
      try {
        fetched = await fetchPageHtml(current.url, {
          useBrowserFallback: config.useBrowserFallback,
          browserPool,
          isHomepage,
        });
      } catch (err) {
        queueStats.failed += 1;
        errors.push({
          url: current.url,
          reason: err instanceof Error ? err.message : 'Fetch error',
        });
        continue;
      }

      if (fetched.fetchMethod === 'playwright') queueStats.browserRenders += 1;
      else queueStats.httpFetches += 1;

      if (!fetched.html) {
        queueStats.failed += 1;
        errors.push({ url: current.url, reason: `HTTP ${fetched.statusCode} (empty/non-HTML)` });
        continue;
      }

      queueStats.crawled += 1;

      const $ = cheerio.load(fetched.html);
      const jsonLd = extractJsonLd($);
      const classification = classifyPage(current.url, $, jsonLd);
      const breadcrumbs = extractBreadcrumbs($, jsonLd, origin);
      const internalLinks = extractInternalLinks($, origin);
      const canonicalRaw = $('link[rel="canonical"]').attr('href');
      const canonicalUrl = canonicalRaw ? canonicalizeUrl(canonicalRaw, origin) : null;
      const title = $('title').text().replace(/\s+/g, ' ').trim() || current.url;
      const metaDescription = $('meta[name="description"]').attr('content')?.trim() || null;

      for (const target of internalLinks) {
        recordIncoming(target, current.url);
      }

      const pageId = `page-${slugify(new URL(current.url).pathname + new URL(current.url).search) || 'home'}`;
      pagesMap.set(current.url, {
        id: pageId,
        url: current.url,
        canonicalUrl,
        path: new URL(current.url).pathname + new URL(current.url).search,
        title,
        metaDescription,
        pageType: classification.pageType,
        confidence: classification.confidence,
        signals: classification.signals,
        breadcrumbs,
        internalLinksOut: internalLinks.slice(0, 60),
        incomingLinks: [],
        fetchMethod: fetched.fetchMethod,
        statusCode: fetched.statusCode,
      });

      if (isHomepage) {
        const ogSite = $('meta[property="og:site_name"]').attr('content')?.trim();
        const themeMatch = fetched.html.match(/Shopify\.theme\s*=\s*\{[^}]*"name"\s*:\s*"([^"]+)"/);
        const currencyMatch = fetched.html.match(/"currency"\s*:\s*"([A-Z]{3})"/);

        storeEntity = {
          ...storeEntity,
          name: ogSite || title.split(/[|\-–]/)[0].trim() || domain,
          description: metaDescription,
          currency: currencyMatch?.[1] ?? null,
          themeHint: themeMatch?.[1] ?? null,
        };

        navigationMenus = extractNavigationMenus($, origin);
        homepageSections = extractHomepageSections($, origin);

        // Prioritize navigation destinations above product pages so the full menu tree is crawled first
        for (const menu of navigationMenus) {
          for (const item of menu.items) {
            if (item.resolvedUrl) {
              const p = new URL(item.resolvedUrl).pathname.toLowerCase();
              const hint = p.includes('/collections/')
                ? 'collection'
                : p.includes('/products/')
                  ? 'product'
                  : p.includes('/blogs/')
                    ? 'blog'
                    : 'page';
              enqueue({
                url: item.resolvedUrl,
                priority: menu.location === 'header' ? 96 : 78,
                sourceUrl: current.url,
                hint,
              });
            }
          }
        }

        // Prioritize homepage section links
        for (const sec of homepageSections) {
          for (const link of sec.links) {
            const p = new URL(link).pathname.toLowerCase();
            const hint = p.includes('/collections/')
              ? 'collection'
              : p.includes('/products/')
                ? 'product'
                : 'other';
            enqueue({ url: link, priority: 85, sourceUrl: current.url, hint });
          }
        }
      }

      // Enqueue discovered internal links
      for (const link of internalLinks.slice(0, 40)) {
        const p = new URL(link).pathname.toLowerCase();
        if (p.includes('/collections/') && !p.includes('/products/')) {
          enqueue({ url: link, priority: 72, sourceUrl: current.url, hint: 'collection' });
        } else if (p.includes('/pages/')) {
          enqueue({ url: link, priority: 60, sourceUrl: current.url, hint: 'page' });
        } else if (p.includes('/blogs/')) {
          enqueue({ url: link, priority: 52, sourceUrl: current.url, hint: 'blog' });
        } else if (p.includes('/products/')) {
          const prodHandle = extractHandleFromPath(p, 'products');
          if (prodHandle) {
            enqueue({
              url: `${origin}/products/${prodHandle}`,
              priority: 40,
              sourceUrl: current.url,
              hint: 'product',
            });
          }
        }
      }

      // Collection Extraction & Pagination
      if (classification.pageType === 'collection' || classification.pageType === 'vendor_brand') {
        const colDetails = extractCollectionDetails($, current.url, origin, jsonLd);
        const colId = `col-${colDetails.handle}`;
        const existing = collectionsByHandle.get(colDetails.handle);
        const pageDepth = current.collectionPageDepth ?? 1;

        if (!collectionProductLinks.has(colDetails.handle)) {
          collectionProductLinks.set(colDetails.handle, new Set());
        }
        const prodKeySet = collectionProductLinks.get(colDetails.handle)!;

        for (const pUrl of colDetails.productUrls) {
          const pHandle = extractHandleFromPath(new URL(pUrl).pathname, 'products');
          if (pHandle) {
            prodKeySet.add(`/products/${pHandle}`);
            enqueue({
              url: `${origin}/products/${pHandle}`,
              priority: 45,
              sourceUrl: current.url,
              hint: 'product',
            });
          }
        }

        // Enqueue paginated collection pages
        const unvisitedNextPages: string[] = [];
        for (const nextUrl of colDetails.nextPageUrls) {
          if (!visited.has(nextUrl)) {
            unvisitedNextPages.push(nextUrl);
            if (pageDepth < config.maxCollectionPages) {
              enqueue({
                url: nextUrl,
                priority: 74,
                sourceUrl: current.url,
                hint: 'collection',
                collectionPageDepth: pageDepth + 1,
              });
            }
          }
        }

        const hasMore = unvisitedNextPages.length > 0 && pageDepth >= config.maxCollectionPages;
        const completeness: CollectionEntity['completeness'] = hasMore
          ? 'capped'
          : unvisitedNextPages.length > 0
            ? 'partial'
            : 'complete';

        if (!existing) {
          collectionsByHandle.set(colDetails.handle, {
            id: colId,
            handle: colDetails.handle,
            url: `${origin}/collections/${colDetails.handle}`,
            canonicalUrl: colDetails.canonicalUrl,
            title: colDetails.title,
            description: colDetails.description,
            imageUrl: colDetails.imageUrl,
            breadcrumbs: colDetails.breadcrumbs,
            parentCollectionId: null,
            relatedCollectionIds: colDetails.relatedCollectionUrls
              .map((u) => extractHandleFromPath(new URL(u).pathname, 'collections'))
              .filter((h): h is string => Boolean(h && h !== colDetails.handle))
              .map((h) => `col-${h}`),
            productIds: [],
            completeness,
            pagination: {
              pagesCrawled: pageDepth,
              hasMorePages: unvisitedNextPages.length > 0,
              nextPageUrls: unvisitedNextPages,
            },
            navigationPlacements: [],
            homepagePlacements: [],
          });
        } else {
          existing.pagination.pagesCrawled = Math.max(existing.pagination.pagesCrawled, pageDepth);
          existing.pagination.hasMorePages = hasMore;
          existing.completeness = completeness;
        }
      }

      // Product Extraction & Deduplication
      if (classification.pageType === 'product') {
        productsCrawled += 1;
        const prod = await extractProductDetails($, current.url, origin, jsonLd);

        if (!productsByDedupKey.has(prod.dedupKey)) {
          const prodId = `prod-${slugify(prod.handle)}`;
          productsByDedupKey.set(prod.dedupKey, {
            id: prodId,
            dedupKey: prod.dedupKey,
            handle: prod.handle,
            url: prod.canonicalUrl,
            canonicalUrl: prod.canonicalUrl,
            title: prod.title,
            description: prod.description,
            images: prod.images,
            vendor: prod.vendor,
            productType: prod.productType,
            price: prod.price,
            currency: prod.currency,
            availability: prod.availability,
            variants: prod.variants,
            options: prod.options,
            tags: prod.tags,
            breadcrumbs: prod.breadcrumbs,
            collectionIds: [],
            relatedProductUrls: prod.relatedProductUrls,
          });
        }

        // If URL included /collections/<handle>/products/<p>, record membership
        const pathParts = new URL(current.url).pathname.split('/').filter(Boolean);
        if (pathParts[0] === 'collections' && pathParts[2] === 'products') {
          const colHandle = pathParts[1].toLowerCase();
          if (!collectionProductLinks.has(colHandle)) {
            collectionProductLinks.set(colHandle, new Set());
          }
          collectionProductLinks.get(colHandle)!.add(prod.dedupKey);
        }

        // Also check breadcrumb collection links
        for (const crumb of prod.breadcrumbs) {
          if (crumb.url && crumb.url.includes('/collections/')) {
            const colHandle = extractHandleFromPath(new URL(crumb.url).pathname, 'collections');
            if (colHandle) {
              if (!collectionProductLinks.has(colHandle)) {
                collectionProductLinks.set(colHandle, new Set());
              }
              collectionProductLinks.get(colHandle)!.add(prod.dedupKey);
            }
          }
        }
      }

      // Blog & Article Extraction
      if (classification.pageType === 'blog') {
        const blogHandle = extractHandleFromPath(new URL(current.url).pathname, 'blogs') || 'news';
        const blogId = `blog-${slugify(blogHandle)}`;
        if (!blogsMap.has(blogId)) {
          blogsMap.set(blogId, {
            id: blogId,
            url: `${origin}/blogs/${blogHandle}`,
            title: $('h1').first().text().trim() || title,
            articleIds: [],
          });
        }
      }

      if (classification.pageType === 'article') {
        const parts = new URL(current.url).pathname.split('/').filter(Boolean);
        const blogHandle = parts[1] || 'news';
        const blogId = `blog-${slugify(blogHandle)}`;
        if (!blogsMap.has(blogId)) {
          blogsMap.set(blogId, {
            id: blogId,
            url: `${origin}/blogs/${blogHandle}`,
            title: blogHandle,
            articleIds: [],
          });
        }
        const artId = `art-${slugify(parts.slice(1).join('-'))}`;
        articlesMap.set(artId, {
          id: artId,
          blogId,
          url: current.url,
          title: $('h1').first().text().trim() || title,
          publishedAt: $('time').first().attr('datetime') || null,
          author: $('[class*="author"]').first().text().trim() || null,
          excerpt: metaDescription,
        });
        blogsMap.get(blogId)!.articleIds.push(artId);
      }
    }
  } finally {
    await browserPool.close();
  }

  // Populate incoming links on pages
  for (const [url, page] of pagesMap.entries()) {
    page.incomingLinks = Array.from(incomingLinksMap.get(url) ?? []);
  }

  // Link products <-> collections (canonical deduplication)
  for (const [colHandle, prodDedupKeys] of collectionProductLinks.entries()) {
    const col = collectionsByHandle.get(colHandle);
    if (!col) continue;
    for (const dedupKey of prodDedupKeys) {
      const prod = productsByDedupKey.get(dedupKey);
      if (prod) {
        if (!col.productIds.includes(prod.id)) col.productIds.push(prod.id);
        if (!prod.collectionIds.includes(col.id)) prod.collectionIds.push(col.id);
      }
    }
  }

  const collections = Array.from(collectionsByHandle.values());
  const products = Array.from(productsByDedupKey.values());

  // Map navigation & homepage placements onto collections and homepage sections
  for (const menu of navigationMenus) {
    for (const item of menu.items) {
      if (!item.resolvedUrl) continue;
      const colHandle = extractHandleFromPath(new URL(item.resolvedUrl).pathname, 'collections');
      if (colHandle && collectionsByHandle.has(colHandle)) {
        const col = collectionsByHandle.get(colHandle)!;
        const label = `${menu.title}: ${item.title}`;
        if (!col.navigationPlacements.includes(label)) col.navigationPlacements.push(label);
      }
    }
  }

  for (const sec of homepageSections) {
    for (const link of sec.links) {
      const p = new URL(link).pathname;
      const colHandle = extractHandleFromPath(p, 'collections');
      if (colHandle && collectionsByHandle.has(colHandle)) {
        const col = collectionsByHandle.get(colHandle)!;
        if (!sec.featuredCollectionIds.includes(col.id)) sec.featuredCollectionIds.push(col.id);
        const secLabel = sec.heading || sec.sectionType;
        if (!col.homepagePlacements.includes(secLabel)) col.homepagePlacements.push(secLabel);
      }
      const prodHandle = extractHandleFromPath(p, 'products');
      if (prodHandle) {
        const prod = productsByDedupKey.get(`/products/${prodHandle}`);
        if (prod && !sec.featuredProductIds.includes(prod.id)) {
          sec.featuredProductIds.push(prod.id);
        }
      }
    }
  }

  // Build normalized Vendors, ProductTypes, Tags
  const vendorsMap = new Map<string, VendorEntity>();
  const productTypesMap = new Map<string, ProductTypeEntity>();
  const tagsMap = new Map<string, TagEntity>();

  for (const prod of products) {
    if (prod.vendor) {
      const slug = slugify(prod.vendor);
      const id = `vendor-${slug}`;
      if (!vendorsMap.has(id)) {
        vendorsMap.set(id, {
          id,
          name: prod.vendor,
          slug,
          url: null,
          productIds: [],
          collectionIds: [],
        });
      }
      const v = vendorsMap.get(id)!;
      v.productIds.push(prod.id);
      for (const cid of prod.collectionIds) {
        if (!v.collectionIds.includes(cid)) v.collectionIds.push(cid);
      }
    }

    if (prod.productType) {
      const slug = slugify(prod.productType);
      const id = `ptype-${slug}`;
      if (!productTypesMap.has(id)) {
        productTypesMap.set(id, { id, name: prod.productType, slug, productIds: [] });
      }
      productTypesMap.get(id)!.productIds.push(prod.id);
    }

    for (const tag of prod.tags) {
      const slug = slugify(tag);
      if (!slug) continue;
      const id = `tag-${slug}`;
      if (!tagsMap.has(id)) {
        tagsMap.set(id, { id, name: tag, slug, productIds: [] });
      }
      tagsMap.get(id)!.productIds.push(prod.id);
    }
  }

  // Infer collection parent-child hierarchy from Header dropdowns + breadcrumbs (clearly flagged observed vs inferred!)
  const relationships: GraphRelationship[] = [];
  const relIds = new Set<string>();
  const addRel = (rel: Omit<GraphRelationship, 'id'>) => {
    const id = `${rel.type}:${rel.sourceId}->${rel.targetId}`;
    if (relIds.has(id)) return;
    relIds.add(id);
    relationships.push({ id, ...rel });
  };

  // Store -> Collections & Pages
  for (const col of collections) {
    addRel({
      type: 'HAS_COLLECTION',
      sourceId: storeEntity.id,
      targetId: col.id,
      sourceType: 'Store',
      targetType: 'Collection',
      sourceUrl: col.url,
      extractionMethod: 'html-dom',
      confidence: 0.95,
      observed: true,
      evidence: `Discovered collection page at ${col.url}`,
    });

    for (const pid of col.productIds) {
      addRel({
        type: 'CONTAINS_PRODUCT',
        sourceId: col.id,
        targetId: pid,
        sourceType: 'Collection',
        targetType: 'Product',
        sourceUrl: col.url,
        extractionMethod: 'collection-pagination',
        confidence: 0.94,
        observed: true,
        evidence: `Product link observed on collection page ${col.url}`,
      });
    }

    for (const relColId of col.relatedCollectionIds) {
      if (collections.some((c) => c.id === relColId)) {
        addRel({
          type: 'RELATED_TO',
          sourceId: col.id,
          targetId: relColId,
          sourceType: 'Collection',
          targetType: 'Collection',
          sourceUrl: col.url,
          extractionMethod: 'html-dom',
          confidence: 0.78,
          observed: true,
          evidence: `Internal link from ${col.url} to sibling collection`,
        });
      }
    }
  }

  // Navigation Menu -> Collection / Page
  for (const menu of navigationMenus) {
    const itemById = new Map(menu.items.map((i) => [i.id, i]));
    for (const item of menu.items) {
      if (!item.resolvedUrl) continue;
      const targetPage = pagesMap.get(item.resolvedUrl);
      const colHandle = extractHandleFromPath(new URL(item.resolvedUrl).pathname, 'collections');
      const targetCol = colHandle ? collectionsByHandle.get(colHandle) : undefined;

      if (targetCol) {
        addRel({
          type: 'NAVIGATES_TO',
          sourceId: menu.id,
          targetId: targetCol.id,
          sourceType: 'NavigationMenu',
          targetType: 'Collection',
          sourceUrl: origin,
          extractionMethod: 'html-nav-parser',
          confidence: 0.96,
          observed: true,
          evidence: `${menu.title} item "${item.title}" links to ${item.resolvedUrl}`,
        });

        // If nested under a parent nav item pointing to another collection -> inferred PARENT_CATEGORY_OF
        if (item.parentId) {
          const parentItem = itemById.get(item.parentId);
          if (parentItem?.resolvedUrl) {
            const parentColHandle = extractHandleFromPath(
              new URL(parentItem.resolvedUrl).pathname,
              'collections'
            );
            const parentCol = parentColHandle ? collectionsByHandle.get(parentColHandle) : undefined;
            if (parentCol && parentCol.id !== targetCol.id) {
              targetCol.parentCollectionId = parentCol.id;
              addRel({
                type: 'PARENT_CATEGORY_OF',
                sourceId: parentCol.id,
                targetId: targetCol.id,
                sourceType: 'Collection',
                targetType: 'Collection',
                sourceUrl: origin,
                extractionMethod: 'inferred-rule',
                confidence: 0.8,
                observed: false,
                evidence: `Nested menu structure: "${parentItem.title}" > "${item.title}"`,
              });
            }
          }
        }
      } else if (targetPage) {
        addRel({
          type: 'NAVIGATES_TO',
          sourceId: menu.id,
          targetId: targetPage.id,
          sourceType: 'NavigationMenu',
          targetType: 'Page',
          sourceUrl: origin,
          extractionMethod: 'html-nav-parser',
          confidence: 0.95,
          observed: true,
          evidence: `${menu.title} item "${item.title}" links to ${item.resolvedUrl}`,
        });
      }
    }
  }

  // Homepage Sections -> Featured Collections / Products
  for (const sec of homepageSections) {
    for (const cid of sec.featuredCollectionIds) {
      addRel({
        type: 'FEATURED_IN',
        sourceId: cid,
        targetId: sec.id,
        sourceType: 'Collection',
        targetType: 'HomepageSection',
        sourceUrl: `${origin}/`,
        extractionMethod: 'section-dom',
        confidence: 0.92,
        observed: true,
        evidence: `Collection linked inside homepage section "${sec.heading || sec.sectionType}"`,
      });
    }
    for (const pid of sec.featuredProductIds) {
      addRel({
        type: 'FEATURED_IN',
        sourceId: pid,
        targetId: sec.id,
        sourceType: 'Product',
        targetType: 'HomepageSection',
        sourceUrl: `${origin}/`,
        extractionMethod: 'section-dom',
        confidence: 0.92,
        observed: true,
        evidence: `Product linked inside homepage section "${sec.heading || sec.sectionType}"`,
      });
    }
  }

  // Product -> Vendor, ProductType, Tag, Variants, Related Products
  for (const prod of products) {
    if (prod.vendor) {
      const vid = `vendor-${slugify(prod.vendor)}`;
      addRel({
        type: 'SOLD_BY_VENDOR',
        sourceId: prod.id,
        targetId: vid,
        sourceType: 'Product',
        targetType: 'Vendor',
        sourceUrl: prod.url,
        extractionMethod: 'json-ld',
        confidence: 0.95,
        observed: true,
        evidence: `Vendor "${prod.vendor}" extracted from public product metadata`,
      });
    }
    if (prod.productType) {
      const ptId = `ptype-${slugify(prod.productType)}`;
      addRel({
        type: 'HAS_PRODUCT_TYPE',
        sourceId: prod.id,
        targetId: ptId,
        sourceType: 'Product',
        targetType: 'ProductType',
        sourceUrl: prod.url,
        extractionMethod: 'public-product-json',
        confidence: 0.92,
        observed: true,
        evidence: `Product type "${prod.productType}" observed on product`,
      });
    }
    for (const tag of prod.tags) {
      const tid = `tag-${slugify(tag)}`;
      addRel({
        type: 'HAS_TAG',
        sourceId: prod.id,
        targetId: tid,
        sourceType: 'Product',
        targetType: 'Tag',
        sourceUrl: prod.url,
        extractionMethod: 'public-product-json',
        confidence: 0.9,
        observed: true,
        evidence: `Public tag "${tag}" exposed on product`,
      });
    }
    for (const v of prod.variants.slice(0, 10)) {
      addRel({
        type: 'HAS_VARIANT',
        sourceId: prod.id,
        targetId: `var-${prod.id}-${slugify(v.id)}`,
        sourceType: 'Product',
        targetType: 'Variant',
        sourceUrl: prod.url,
        extractionMethod: 'json-ld',
        confidence: 0.93,
        observed: true,
        evidence: `Public variant "${v.title}"`,
      });
    }
    for (const relUrl of prod.relatedProductUrls) {
      const relHandle = extractHandleFromPath(new URL(relUrl).pathname, 'products');
      const relProd = relHandle ? productsByDedupKey.get(`/products/${relHandle}`) : undefined;
      if (relProd && relProd.id !== prod.id) {
        addRel({
          type: 'RELATED_TO',
          sourceId: prod.id,
          targetId: relProd.id,
          sourceType: 'Product',
          targetType: 'Product',
          sourceUrl: prod.url,
          extractionMethod: 'html-dom',
          confidence: 0.72,
          observed: true,
          evidence: `Related/recommended product link observed on ${prod.url}`,
        });
      }
    }
  }

  // Store -> Pages & Links between pages
  const pages = Array.from(pagesMap.values());
  const checkedAt = new Date().toISOString();
  for (const page of pages) {
    page.health = {
      status: page.statusCode >= 400 ? 'broken' : 'ok',
      httpStatus: page.statusCode,
      issue: page.statusCode >= 400 ? `HTTP ${page.statusCode}` : undefined,
      checkedAt,
    };
  }
  for (const col of collections) {
    const colPage = pagesMap.get(col.url);
    const code = colPage?.statusCode ?? 200;
    col.health =
      code >= 400
        ? { status: 'broken', httpStatus: code, issue: `HTTP ${code}`, checkedAt }
        : col.productIds.length === 0
          ? {
              status: 'empty',
              httpStatus: code,
              issue: 'Collection page has 0 discovered products',
              checkedAt,
            }
          : { status: 'ok', httpStatus: code, checkedAt };
  }
  for (const page of pages) {
    addRel({
      type: 'HAS_PAGE',
      sourceId: storeEntity.id,
      targetId: page.id,
      sourceType: 'Store',
      targetType: 'Page',
      sourceUrl: page.url,
      extractionMethod: 'html-dom',
      confidence: page.confidence,
      observed: true,
      evidence: `Crawled page (${page.pageType}) with HTTP ${page.statusCode}`,
    });

    for (const targetUrl of page.internalLinksOut.slice(0, 10)) {
      const targetPage = pagesMap.get(targetUrl);
      if (targetPage && targetPage.id !== page.id) {
        addRel({
          type: 'LINKS_TO',
          sourceId: page.id,
          targetId: targetPage.id,
          sourceType: 'Page',
          targetType: 'Page',
          sourceUrl: page.url,
          extractionMethod: 'html-dom',
          confidence: 0.9,
          observed: true,
          evidence: `Anchor link observed on ${page.path} -> ${targetPage.path}`,
        });
      }
    }
  }

  const completedAt = new Date();
  const snapshot: StoreGraphSnapshot = {
    id: `crawl-${slugify(domain)}-${completedAt.getTime()}`,
    generatedAt: completedAt.toISOString(),
    config,
    telemetry: {
      startedAt: startedAt.toISOString(),
      completedAt: completedAt.toISOString(),
      durationMs: completedAt.getTime() - startedAt.getTime(),
      mode: 'live-public-crawl',
      robotsTxt: {
        found: robots.found,
        url: robots.url,
        disallowedRules: robots.disallowRules,
        sitemaps: robots.sitemaps,
        crawlDelayMs: robots.crawlDelayMs,
      },
      sitemaps: {
        discovered: sitemapData.discoveredSitemaps,
        urlsExtracted:
          sitemapData.collectionUrls.length +
          sitemapData.pageUrls.length +
          sitemapData.blogUrls.length +
          sitemapData.productUrls.length +
          sitemapData.otherUrls.length,
      },
      queueStats,
      errors: errors.slice(0, 25),
    },
    store: storeEntity,
    pages,
    collections,
    products,
    vendors: Array.from(vendorsMap.values()).sort((a, b) => b.productIds.length - a.productIds.length),
    productTypes: Array.from(productTypesMap.values()).sort(
      (a, b) => b.productIds.length - a.productIds.length
    ),
    tags: Array.from(tagsMap.values()).sort((a, b) => b.productIds.length - a.productIds.length),
    navigationMenus,
    homepageSections,
    blogs: Array.from(blogsMap.values()),
    articles: Array.from(articlesMap.values()),
    relationships,
  };

  try {
    fs.mkdirSync(CRAWLS_DIR, { recursive: true });
    fs.writeFileSync(
      path.join(CRAWLS_DIR, `${slugify(domain)}.json`),
      JSON.stringify(snapshot, null, 2),
      'utf-8'
    );
    fs.writeFileSync(LATEST_FILE, JSON.stringify(snapshot, null, 2), 'utf-8');
  } catch {
    // Non-fatal in read-only runtimes
  }

  return snapshot;
}

export function loadLatestStoreGraph(): StoreGraphSnapshot | null {
  try {
    if (fs.existsSync(LATEST_FILE)) {
      return JSON.parse(fs.readFileSync(LATEST_FILE, 'utf-8')) as StoreGraphSnapshot;
    }
  } catch {
    // ignore corrupt cache
  }
  return null;
}

export function listSavedCrawls(): Array<{
  fileName: string;
  domain: string;
  generatedAt: string;
  pagesCount: number;
  collectionsCount: number;
  productsCount: number;
}> {
  try {
    if (!fs.existsSync(CRAWLS_DIR)) return [];
    return fs
      .readdirSync(CRAWLS_DIR)
      .filter((f) => f.endsWith('.json'))
      .map((fileName) => {
        const snap = JSON.parse(
          fs.readFileSync(path.join(CRAWLS_DIR, fileName), 'utf-8')
        ) as StoreGraphSnapshot;
        return {
          fileName,
          domain: snap.store.domain,
          generatedAt: snap.generatedAt,
          pagesCount: snap.pages.length,
          collectionsCount: snap.collections.length,
          productsCount: snap.products.length,
        };
      })
      .sort((a, b) => b.generatedAt.localeCompare(a.generatedAt));
  } catch {
    return [];
  }
}
