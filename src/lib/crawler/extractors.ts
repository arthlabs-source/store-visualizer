import * as cheerio from 'cheerio';
import type { CheerioAPI } from 'cheerio';
import { canonicalizeUrl, extractHandleFromPath } from '@/lib/crawler/url-utils';
import type {
  BreadcrumbItem,
  ClassificationSignal,
  HomepageSectionEntity,
  NavigationItemEntity,
  NavigationMenuEntity,
  PageCategory,
  ProductVariant,
} from '@/types/storegraph';

export type JsonLdRecord = Record<string, unknown>;

export function extractJsonLd($: CheerioAPI): JsonLdRecord[] {
  const results: JsonLdRecord[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).text().trim();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item === 'object') results.push(item as JsonLdRecord);
        }
      } else if (parsed && typeof parsed === 'object') {
        const obj = parsed as JsonLdRecord;
        if (Array.isArray(obj['@graph'])) {
          for (const g of obj['@graph']) {
            if (g && typeof g === 'object') results.push(g as JsonLdRecord);
          }
        } else {
          results.push(obj);
        }
      }
    } catch {
      // ignore invalid JSON-LD block
    }
  });
  return results;
}

function getJsonLdTypes(records: JsonLdRecord[]): string[] {
  const types: string[] = [];
  for (const r of records) {
    const t = r['@type'];
    if (typeof t === 'string') types.push(t.toLowerCase());
    else if (Array.isArray(t)) {
      for (const entry of t) {
        if (typeof entry === 'string') types.push(entry.toLowerCase());
      }
    }
  }
  return types;
}

export function extractBreadcrumbs(
  $: CheerioAPI,
  jsonLd: JsonLdRecord[],
  origin: string
): BreadcrumbItem[] {
  // 1. Prefer JSON-LD BreadcrumbList
  for (const record of jsonLd) {
    const type = String(record['@type'] || '').toLowerCase();
    if (type === 'breadcrumblist' && Array.isArray(record.itemListElement)) {
      const items: BreadcrumbItem[] = [];
      for (const el of record.itemListElement as Array<Record<string, unknown>>) {
        const itemObj = (el.item && typeof el.item === 'object' ? el.item : null) as Record<
          string,
          unknown
        > | null;
        const label = String(el.name || itemObj?.name || '').trim();
        const rawUrl =
          typeof el.item === 'string'
            ? el.item
            : typeof itemObj?.['@id'] === 'string'
              ? itemObj['@id']
              : null;
        if (label) {
          items.push({
            label,
            url: rawUrl ? canonicalizeUrl(rawUrl, origin) : null,
          });
        }
      }
      if (items.length > 0) return items;
    }
  }

  // 2. Fallback to HTML breadcrumb selectors
  const selector =
    'nav[aria-label*="breadcrumb" i] a, nav[aria-label*="breadcrumb" i] span, .breadcrumb a, .breadcrumbs a, [class*="breadcrumb"] a';
  const crumbs: BreadcrumbItem[] = [];
  const seen = new Set<string>();
  $(selector).each((_, el) => {
    const label = $(el).text().replace(/\s+/g, ' ').trim();
    if (!label || label.length > 60 || seen.has(label.toLowerCase())) return;
    seen.add(label.toLowerCase());
    const href = $(el).attr('href');
    crumbs.push({
      label,
      url: href ? canonicalizeUrl(href, origin) : null,
    });
  });

  return crumbs;
}

export function extractInternalLinks($: CheerioAPI, origin: string): string[] {
  const links = new Set<string>();
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href');
    if (!href) return;
    const canonical = canonicalizeUrl(href, origin);
    if (!canonical) return;
    const pathname = new URL(canonical).pathname.toLowerCase();
    // Skip asset downloads or cart action endpoints
    if (/\.(jpg|jpeg|png|webp|gif|svg|pdf|css|js|xml|json)$/i.test(pathname)) return;
    if (pathname.startsWith('/cart/add') || pathname.startsWith('/cdn/')) return;
    links.add(canonical);
  });
  return Array.from(links);
}

export function classifyPage(
  url: string,
  $: CheerioAPI,
  jsonLd: JsonLdRecord[]
): { pageType: PageCategory; confidence: number; signals: ClassificationSignal[] } {
  const parsed = new URL(url);
  const path = parsed.pathname.toLowerCase();
  const title = $('title').text().trim();
  const h1 = $('h1').first().text().trim();
  const ogType = ($('meta[property="og:type"]').attr('content') || '').toLowerCase();
  const jsonLdTypes = getJsonLdTypes(jsonLd);
  const hasAddToCartForm = $('form[action*="/cart/add"]').length > 0;
  const hasSearchInput = $('input[name="q"][type="search"], form[action="/search"]').length > 0 && path.startsWith('/search');
  const productLinksCount = $('a[href*="/products/"]').length;
  const articleTagCount = $('article').length;

  const scores = new Map<PageCategory, number>();
  const signalsByType = new Map<PageCategory, ClassificationSignal[]>();

  const addSignal = (cat: PageCategory, signal: string, weight: number, detail: string) => {
    scores.set(cat, (scores.get(cat) ?? 0) + weight);
    if (!signalsByType.has(cat)) signalsByType.set(cat, []);
    signalsByType.get(cat)!.push({ signal, weight, detail });
  };

  // Homepage signals
  if (path === '/' || path === '') {
    addSignal('homepage', 'root-path', 0.55, 'URL pathname is "/"');
  }
  if (jsonLdTypes.includes('website') || jsonLdTypes.includes('organization')) {
    addSignal('homepage', 'json-ld-website', 0.25, 'JSON-LD WebSite/Organization schema');
  }
  if ($('body.template-index, main .shopify-section').length >= 3 && (path === '/' || path === '')) {
    addSignal('homepage', 'multi-section-dom', 0.2, 'Multi-section storefront homepage layout');
  }

  // Product signals
  if (/^\/(products|collections\/[^/]+\/products)\/[^/]+/.test(path)) {
    addSignal('product', 'url-product-pattern', 0.4, `Path matches product route (${path})`);
  }
  if (jsonLdTypes.includes('product')) {
    addSignal('product', 'json-ld-product', 0.35, 'JSON-LD @type=Product detected');
  }
  if (ogType === 'product' || ogType === 'og:product') {
    addSignal('product', 'og-type-product', 0.15, 'OpenGraph og:type=product');
  }
  if (hasAddToCartForm) {
    addSignal('product', 'cart-add-form', 0.2, 'Contains form[action*="/cart/add"]');
  }

  // Vendor / Brand signals
  if (path === '/collections/vendors' || parsed.searchParams.has('q') && path.includes('/collections/vendors')) {
    addSignal('vendor_brand', 'vendor-query-route', 0.65, 'Shopify vendor index route');
  }
  if (/brand|formavita|vendor/i.test(`${path} ${h1}`) && productLinksCount >= 2 && !hasAddToCartForm) {
    addSignal('vendor_brand', 'brand-heading-signal', 0.25, `Brand/vendor heading or path (${h1 || path})`);
  }

  // Collection signals
  if (/^\/collections(\/[^/]+)?$/.test(path) && !path.includes('/products/')) {
    addSignal('collection', 'url-collection-pattern', 0.4, `Path matches collection route (${path})`);
  }
  if (jsonLdTypes.includes('collectionpage') || jsonLdTypes.includes('itemlist')) {
    addSignal('collection', 'json-ld-collection', 0.3, 'JSON-LD CollectionPage/ItemList schema');
  }
  if (productLinksCount >= 3 && !hasAddToCartForm) {
    addSignal('collection', 'product-grid-links', 0.25, `Displays ${productLinksCount} product links without single-PDP cart form`);
  }

  // Blog & Article signals
  if (/^\/blogs\/[^/]+\/[^/]+/.test(path) && !path.includes('/tagged/')) {
    addSignal('article', 'url-article-pattern', 0.45, `Path matches article route (${path})`);
  }
  if (jsonLdTypes.includes('article') || jsonLdTypes.includes('blogposting')) {
    addSignal('article', 'json-ld-article', 0.35, 'JSON-LD Article/BlogPosting schema');
  }
  if (ogType === 'article') {
    addSignal('article', 'og-type-article', 0.15, 'OpenGraph og:type=article');
  }
  if (/^\/blogs\/[^/]+(\/tagged\/[^/]+)?$/.test(path)) {
    addSignal('blog', 'url-blog-pattern', 0.5, `Path matches blog index (${path})`);
  }
  if (articleTagCount >= 2 && path.includes('/blogs/')) {
    addSignal('blog', 'multiple-article-cards', 0.3, `Contains ${articleTagCount} article blocks`);
  }

  // Search signals
  if (path === '/search' || hasSearchInput) {
    addSignal('search', 'search-route-dom', 0.85, 'Storefront search route and query input');
  }

  // Category / Landing / Static page signals
  if (/^\/pages\/[^/]+/.test(path)) {
    const isLanding = /(sale|offer|promo|campaign|deal|bundle|landing|collection|shop)/i.test(
      `${path} ${title} ${h1}`
    ) || productLinksCount >= 2;

    if (isLanding) {
      addSignal('category_landing', 'landing-page-signals', 0.65, 'Page route with promotional/merchandising signals');
    } else {
      addSignal('static_page', 'url-page-pattern', 0.65, `Static storefront page (${path})`);
    }
  }
  if (/^\/policies\//.test(path)) {
    addSignal('static_page', 'policy-route', 0.85, `Store policy page (${path})`);
  }

  // Choose highest-scoring category
  let bestCategory: PageCategory = 'other';
  let bestScore = 0.25;
  for (const [cat, score] of scores.entries()) {
    if (score > bestScore) {
      bestScore = score;
      bestCategory = cat;
    }
  }

  return {
    pageType: bestCategory,
    confidence: Math.min(Number(bestScore.toFixed(2)), 0.99),
    signals: signalsByType.get(bestCategory) ?? [
      { signal: 'fallback', weight: 0.25, detail: `No strong schema/route match for ${path}` },
    ],
  };
}

function classifyLinkTarget(url: string | null): NavigationItemEntity['targetType'] {
  if (!url) return 'unknown';
  try {
    const p = new URL(url).pathname.toLowerCase();
    if (p === '/' || p === '') return 'homepage';
    if (p.includes('/products/')) return 'product';
    if (p.includes('/collections/')) return 'collection';
    if (p.includes('/blogs/') && p.split('/').filter(Boolean).length >= 3) return 'article';
    if (p.includes('/blogs/')) return 'blog';
    if (p.includes('/pages/')) return 'static_page';
    if (p.includes('/search')) return 'search';
    return 'other';
  } catch {
    return 'unknown';
  }
}

export function extractNavigationMenus(
  $: CheerioAPI,
  origin: string
): NavigationMenuEntity[] {
  const menus: NavigationMenuEntity[] = [];

  const parseList = (
    $root: ReturnType<CheerioAPI>,
    menuId: string,
    parentId: string | null,
    depth: number
  ): NavigationItemEntity[] => {
    if (depth > 3) return [];
    const items: NavigationItemEntity[] = [];
    const lis = $root.children('li');
    lis.each((idx, li) => {
      const $li = $(li);
      const $a = $li.children('a').first().length ? $li.children('a').first() : $li.find('a').first();
      const title = $a.text().replace(/\s+/g, ' ').trim();
      const rawHref = $a.attr('href') || '';
      if (!title || title.length > 60) return;

      const resolvedUrl = rawHref ? canonicalizeUrl(rawHref, origin) : null;
      const itemId = `${menuId}-item-${depth}-${idx}-${items.length}`;
      items.push({
        id: itemId,
        menuId,
        parentId,
        title,
        url: rawHref || '#',
        resolvedUrl,
        depth,
        targetType: classifyLinkTarget(resolvedUrl),
      });

      const $nestedUl = $li.find('> ul, > div > ul, > .sub-menu ul, > .mega-menu ul').first();
      if ($nestedUl.length) {
        items.push(...parseList($nestedUl, menuId, itemId, depth + 1));
      }
    });
    return items;
  };

  // Header navigation
  const $header = $('header').first();
  if ($header.length) {
    const $navList = $header.find('nav ul').first();
    const items = $navList.length
      ? parseList($navList, 'nav-header', null, 0)
      : $header
          .find('nav a[href]')
          .map((idx, a) => {
            const title = $(a).text().replace(/\s+/g, ' ').trim();
            const href = $(a).attr('href') || '';
            const resolvedUrl = canonicalizeUrl(href, origin);
            if (!title || !resolvedUrl || title.length > 50) return null;
            return {
              id: `nav-header-flat-${idx}`,
              menuId: 'nav-header',
              parentId: null,
              title,
              url: href,
              resolvedUrl,
              depth: 0,
              targetType: classifyLinkTarget(resolvedUrl),
            } satisfies NavigationItemEntity;
          })
          .get()
          .filter(Boolean);

    if (items.length > 0) {
      menus.push({
        id: 'nav-header',
        location: 'header',
        title: 'Header Navigation',
        items: items.slice(0, 60),
      });
    }
  }

  // Footer navigation
  const $footer = $('footer').first();
  if ($footer.length) {
    const footerItems: NavigationItemEntity[] = [];
    const seen = new Set<string>();
    $footer.find('a[href]').each((idx, a) => {
      const title = $(a).text().replace(/\s+/g, ' ').trim();
      const href = $(a).attr('href') || '';
      const resolvedUrl = canonicalizeUrl(href, origin);
      if (!title || !resolvedUrl || title.length > 60) return;
      const key = `${title.toLowerCase()}|${resolvedUrl}`;
      if (seen.has(key)) return;
      seen.add(key);
      footerItems.push({
        id: `nav-footer-${idx}`,
        menuId: 'nav-footer',
        parentId: null,
        title,
        url: href,
        resolvedUrl,
        depth: 0,
        targetType: classifyLinkTarget(resolvedUrl),
      });
    });

    if (footerItems.length > 0) {
      menus.push({
        id: 'nav-footer',
        location: 'footer',
        title: 'Footer Navigation',
        items: footerItems.slice(0, 40),
      });
    }
  }

  return menus;
}

export function extractHomepageSections(
  $: CheerioAPI,
  origin: string
): HomepageSectionEntity[] {
  const sections: HomepageSectionEntity[] = [];
  const $candidates = $('main > section, main > div.shopify-section, .shopify-section');

  $candidates.each((idx, el) => {
    const $sec = $(el);
    // Avoid capturing header/footer/overlay/mobile-nav sections
    if ($sec.closest('header, footer, nav').length > 0) return;

    const rawId = $sec.attr('id') || '';
    const rawClass = $sec.attr('class') || '';
    if (/(header|footer|announcement|mobile_navigation|overlay|cart-drawer|popup)/i.test(`${rawId} ${rawClass}`)) {
      return;
    }
    const sectionType =
      rawId.replace(/^shopify-section-(template--\d+__)?/, '') ||
      rawClass
        .split(/\s+/)
        .find((c) => c.startsWith('section-') || c.includes('slideshow') || c.includes('collection')) ||
      `section-${idx + 1}`;

    const heading =
      $sec.find('h1, h2, h3').first().text().replace(/\s+/g, ' ').trim() || null;

    const linksSet = new Set<string>();
    $sec.find('a[href]').each((_, a) => {
      const resolved = canonicalizeUrl($(a).attr('href') || '', origin);
      if (resolved) linksSet.add(resolved);
    });

    const links = Array.from(linksSet);
    if (!heading && links.length === 0) return;

    sections.push({
      id: `home-sec-${sections.length + 1}`,
      index: sections.length,
      sectionType: sectionType.slice(0, 50),
      heading,
      links: links.slice(0, 30),
      featuredCollectionIds: [],
      featuredProductIds: [],
    });
  });

  return sections.slice(0, 25);
}

export function extractCollectionDetails(
  $: CheerioAPI,
  url: string,
  origin: string,
  jsonLd: JsonLdRecord[]
): {
  handle: string;
  title: string;
  canonicalUrl: string | null;
  description: string | null;
  imageUrl: string | null;
  breadcrumbs: BreadcrumbItem[];
  productUrls: string[];
  relatedCollectionUrls: string[];
  nextPageUrls: string[];
} {
  const parsed = new URL(url);
  const handle = extractHandleFromPath(parsed.pathname, 'collections') || 'all';
  const canonicalRaw = $('link[rel="canonical"]').attr('href');
  const canonicalUrl = canonicalRaw ? canonicalizeUrl(canonicalRaw, origin) : null;

  const title =
    $('h1').first().text().replace(/\s+/g, ' ').trim() ||
    $('meta[property="og:title"]').attr('content')?.trim() ||
    $('title').text().trim() ||
    handle;

  const description =
    $('meta[name="description"]').attr('content')?.trim() ||
    $('[class*="collection-description"], .collection-hero__description').first().text().replace(/\s+/g, ' ').trim() ||
    null;

  const imageUrl =
    $('meta[property="og:image"]').attr('content')?.trim() ||
    $('main img').first().attr('src')?.trim() ||
    null;

  const breadcrumbs = extractBreadcrumbs($, jsonLd, origin);

  const productUrls = new Set<string>();
  const relatedCollectionUrls = new Set<string>();
  const nextPageUrls = new Set<string>();

  $('main a[href], .collection a[href], #main-collection-product-grid a[href]').each((_, el) => {
    const $el = $(el);
    // Exclude global nav/menu/breadcrumb wrappers if nested inside <main>
    if ($el.closest('header, footer, nav, .mega-menu, .header, [class*="breadcrumb"]').length > 0) {
      return;
    }
    const resolved = canonicalizeUrl($el.attr('href') || '', origin);
    if (!resolved) return;
    const p = new URL(resolved).pathname.toLowerCase();
    if (p.includes('/products/')) {
      const prodHandle = extractHandleFromPath(p, 'products');
      if (prodHandle) {
        productUrls.add(`${origin}/products/${prodHandle}`);
      }
    } else if (p.includes('/collections/') && extractHandleFromPath(p, 'collections') !== handle) {
      // Only treat collection links inside collection description/subcollection cards as related
      if ($el.closest('[class*="collection-list"], [class*="subcollection"], .collection-hero__description, [class*="rte"]').length > 0) {
        relatedCollectionUrls.add(resolved);
      }
    }
  });

  // Pagination links
  const relNext = $('link[rel="next"]').attr('href');
  if (relNext) {
    const resolved = canonicalizeUrl(relNext, origin);
    if (resolved) nextPageUrls.add(resolved);
  }
  $('.pagination a[href], nav[aria-label*="pagination" i] a[href], a[href*="?page="], [data-next-url]').each(
    (_, el) => {
      const href = $(el).attr('href') || $(el).attr('data-next-url');
      if (!href) return;
      const resolved = canonicalizeUrl(href, origin);
      if (resolved && resolved.includes('page=') && resolved !== url) {
        nextPageUrls.add(resolved);
      }
    }
  );

  return {
    handle,
    title,
    canonicalUrl,
    description,
    imageUrl,
    breadcrumbs,
    productUrls: Array.from(productUrls),
    relatedCollectionUrls: Array.from(relatedCollectionUrls),
    nextPageUrls: Array.from(nextPageUrls),
  };
}

export async function extractProductDetails(
  $: CheerioAPI,
  url: string,
  origin: string,
  jsonLd: JsonLdRecord[]
): Promise<{
  handle: string;
  canonicalUrl: string;
  dedupKey: string;
  title: string;
  description: string | null;
  images: string[];
  vendor: string | null;
  productType: string | null;
  price: string | null;
  currency: string | null;
  availability: string | null;
  variants: ProductVariant[];
  options: Array<{ name: string; values: string[] }>;
  tags: string[];
  breadcrumbs: BreadcrumbItem[];
  relatedProductUrls: string[];
  relatedCollectionUrls: string[];
}> {
  const parsed = new URL(url);
  const handle = extractHandleFromPath(parsed.pathname, 'products') || parsed.pathname.replace(/\//g, '-');

  const canonicalRaw = $('link[rel="canonical"]').attr('href');
  const resolvedCanonical = canonicalRaw ? canonicalizeUrl(canonicalRaw, origin) : null;
  const canonicalUrl = resolvedCanonical || `${origin}/products/${handle}`;
  const dedupKey = `/products/${handle}`;

  const ldProduct = jsonLd.find((r) => {
    const t = r['@type'];
    return t === 'Product' || (Array.isArray(t) && t.includes('Product'));
  });

  let title =
    (typeof ldProduct?.name === 'string' ? ldProduct.name : '') ||
    $('h1').first().text().replace(/\s+/g, ' ').trim() ||
    $('meta[property="og:title"]').attr('content')?.trim() ||
    handle;

  let description =
    (typeof ldProduct?.description === 'string' ? ldProduct.description : null) ||
    $('meta[name="description"]').attr('content')?.trim() ||
    null;

  const images = new Set<string>();
  if (typeof ldProduct?.image === 'string') {
    images.add(ldProduct.image);
  } else if (Array.isArray(ldProduct?.image)) {
    for (const img of ldProduct.image) {
      if (typeof img === 'string') images.add(img);
    }
  }
  const ogImg = $('meta[property="og:image"]').attr('content')?.trim();
  if (ogImg) images.add(ogImg);

  let vendor: string | null = null;
  if (ldProduct?.brand && typeof ldProduct.brand === 'object') {
    const b = ldProduct.brand as Record<string, unknown>;
    if (typeof b.name === 'string' && b.name.trim()) vendor = b.name.trim();
  } else if (typeof ldProduct?.brand === 'string') {
    vendor = ldProduct.brand.trim();
  }
  if (!vendor) {
    const domVendor = $('[class*="product__vendor"], [class*="vendor"]').first().text().trim();
    if (domVendor && domVendor.length < 50) vendor = domVendor;
  }

  let productType: string | null =
    typeof ldProduct?.category === 'string' ? ldProduct.category.trim() : null;

  let price: string | null = $('meta[property="product:price:amount"]').attr('content')?.trim() || null;
  let currency: string | null = $('meta[property="product:price:currency"]').attr('content')?.trim() || null;
  let availability: string | null = null;

  const variants: ProductVariant[] = [];
  const options: Array<{ name: string; values: string[] }> = [];
  const tags = new Set<string>();

  // Parse JSON-LD offers
  const offersRaw = ldProduct?.offers;
  const offersList = Array.isArray(offersRaw)
    ? (offersRaw as Array<Record<string, unknown>>)
    : offersRaw && typeof offersRaw === 'object'
      ? [offersRaw as Record<string, unknown>]
      : [];

  if (offersList.length > 0) {
    const firstOffer = offersList[0];
    if (!price && firstOffer.price !== undefined) price = String(firstOffer.price);
    if (!currency && typeof firstOffer.priceCurrency === 'string') currency = firstOffer.priceCurrency;
    if (typeof firstOffer.availability === 'string') {
      availability = firstOffer.availability.split('/').pop() || firstOffer.availability;
    }
    offersList.forEach((off, idx) => {
      variants.push({
        id: String(off.sku || `ld-var-${idx}`),
        title: String(off.name || `Variant ${idx + 1}`),
        sku: typeof off.sku === 'string' ? off.sku : null,
        price: off.price !== undefined ? String(off.price) : null,
        currency: typeof off.priceCurrency === 'string' ? off.priceCurrency : currency,
        available: typeof off.availability === 'string' ? off.availability.includes('InStock') : null,
        options: [],
      });
    });
  }

  // Enrich from public storefront endpoint `/products/<handle>.json` when publicly exposed
  try {
    const pubJsonUrl = `${origin}/products/${handle}.json`;
    const res = await fetch(pubJsonUrl, {
      headers: { 'User-Agent': 'StoreGraphCrawler/1.0 (+public-storefront-discovery)' },
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = (await res.json()) as {
          product?: {
            title?: string;
            body_html?: string;
            vendor?: string;
            product_type?: string;
            tags?: string | string[];
            images?: Array<{ src?: string }>;
            options?: Array<{ name?: string; values?: string[] }>;
            variants?: Array<{
              id?: number | string;
              title?: string;
              sku?: string | null;
              price?: string;
              option1?: string | null;
              option2?: string | null;
              option3?: string | null;
            }>;
          };
        };
        const p = data.product;
        if (p) {
          if (p.title) title = p.title;
          if (!description && p.body_html) {
            description = cheerio.load(p.body_html).text().replace(/\s+/g, ' ').trim();
          }
          if (p.vendor) vendor = p.vendor.trim();
          if (p.product_type) productType = p.product_type.trim();
          if (Array.isArray(p.images)) {
            for (const img of p.images) {
              if (img.src) images.add(img.src);
            }
          }
          if (Array.isArray(p.options)) {
            for (const opt of p.options) {
              if (opt.name && Array.isArray(opt.values)) {
                options.push({ name: opt.name, values: opt.values });
              }
            }
          }
          if (typeof p.tags === 'string') {
            p.tags
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean)
              .forEach((t) => tags.add(t));
          } else if (Array.isArray(p.tags)) {
            p.tags.forEach((t) => tags.add(String(t).trim()));
          }
          if (Array.isArray(p.variants) && p.variants.length > 0) {
            variants.length = 0;
            for (const v of p.variants) {
              if (!price && v.price) price = v.price;
              variants.push({
                id: String(v.id ?? variants.length),
                title: v.title || 'Default Title',
                sku: v.sku ?? null,
                price: v.price ?? null,
                currency,
                available: null,
                options: [v.option1, v.option2, v.option3].filter(
                  (o): o is string => Boolean(o && o !== 'Default Title')
                ),
              });
            }
          }
        }
      }
    }
  } catch {
    // Public .json endpoint not available; HTML + JSON-LD extraction remains intact
  }

  const breadcrumbs = extractBreadcrumbs($, jsonLd, origin);
  const relatedProductUrls = new Set<string>();
  const relatedCollectionUrls = new Set<string>();

  $('main a[href]').each((_, a) => {
    const resolved = canonicalizeUrl($(a).attr('href') || '', origin);
    if (!resolved) return;
    const p = new URL(resolved).pathname.toLowerCase();
    if (p.includes('/products/')) {
      const h = extractHandleFromPath(p, 'products');
      if (h && h !== handle) relatedProductUrls.add(`${origin}/products/${h}`);
    } else if (p.includes('/collections/')) {
      relatedCollectionUrls.add(resolved);
    }
  });

  return {
    handle,
    canonicalUrl,
    dedupKey,
    title,
    description,
    images: Array.from(images).slice(0, 8),
    vendor,
    productType,
    price,
    currency,
    availability,
    variants,
    options,
    tags: Array.from(tags),
    breadcrumbs,
    relatedProductUrls: Array.from(relatedProductUrls).slice(0, 12),
    relatedCollectionUrls: Array.from(relatedCollectionUrls).slice(0, 12),
  };
}
