export type PageCategory =
  | 'homepage'
  | 'collection'
  | 'product'
  | 'static_page'
  | 'blog'
  | 'article'
  | 'search'
  | 'vendor_brand'
  | 'category_landing'
  | 'other';

export type EntityKind =
  | 'Store'
  | 'Page'
  | 'Collection'
  | 'Product'
  | 'Variant'
  | 'Vendor'
  | 'ProductType'
  | 'Tag'
  | 'NavigationMenu'
  | 'NavigationItem'
  | 'HomepageSection'
  | 'Blog'
  | 'Article';

export type RelationshipType =
  | 'HAS_COLLECTION'
  | 'CONTAINS_PRODUCT'
  | 'HAS_VARIANT'
  | 'SOLD_BY_VENDOR'
  | 'HAS_PRODUCT_TYPE'
  | 'HAS_TAG'
  | 'LINKS_TO'
  | 'FEATURED_IN'
  | 'NAVIGATES_TO'
  | 'HAS_PAGE'
  | 'RELATED_TO'
  | 'PARENT_CATEGORY_OF';

export type ExtractionMethod =
  | 'html-dom'
  | 'html-nav-parser'
  | 'json-ld'
  | 'meta-og'
  | 'public-product-json'
  | 'sitemap-xml'
  | 'collection-pagination'
  | 'breadcrumb-parser'
  | 'section-dom'
  | 'playwright-render'
  | 'inferred-rule';

export interface ClassificationSignal {
  signal: string;
  weight: number;
  detail: string;
}

export interface BreadcrumbItem {
  label: string;
  url: string | null;
}

export interface EntityHealth {
  status: 'ok' | 'broken' | 'empty' | 'warning' | 'unchecked';
  httpStatus?: number;
  issue?: string;
  checkedAt?: string;
}

export interface StoreEntity {
  id: string;
  domain: string;
  origin: string;
  name: string;
  description: string | null;
  currency: string | null;
  themeHint: string | null;
}

export interface PageNode {
  id: string;
  url: string;
  canonicalUrl: string | null;
  path: string;
  title: string;
  metaDescription: string | null;
  pageType: PageCategory;
  confidence: number;
  signals: ClassificationSignal[];
  breadcrumbs: BreadcrumbItem[];
  internalLinksOut: string[];
  incomingLinks: string[];
  fetchMethod: 'http' | 'playwright';
  statusCode: number;
  health?: EntityHealth;
}

export interface CollectionEntity {
  id: string;
  handle: string;
  url: string;
  canonicalUrl: string | null;
  title: string;
  description: string | null;
  imageUrl: string | null;
  breadcrumbs: BreadcrumbItem[];
  parentCollectionId: string | null;
  relatedCollectionIds: string[];
  productIds: string[];
  completeness: 'complete' | 'partial' | 'capped';
  pagination: {
    pagesCrawled: number;
    hasMorePages: boolean;
    nextPageUrls: string[];
  };
  navigationPlacements: string[];
  homepagePlacements: string[];
  health?: EntityHealth;
}

export interface ProductVariant {
  id: string;
  title: string;
  sku: string | null;
  price: string | null;
  currency: string | null;
  available: boolean | null;
  options: string[];
}

export interface ProductEntity {
  id: string;
  dedupKey: string;
  handle: string;
  url: string;
  canonicalUrl: string;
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
  collectionIds: string[];
  relatedProductUrls: string[];
}

export interface VendorEntity {
  id: string;
  name: string;
  slug: string;
  url: string | null;
  productIds: string[];
  collectionIds: string[];
}

export interface ProductTypeEntity {
  id: string;
  name: string;
  slug: string;
  productIds: string[];
}

export interface TagEntity {
  id: string;
  name: string;
  slug: string;
  productIds: string[];
}

export interface NavigationItemEntity {
  id: string;
  menuId: string;
  parentId: string | null;
  title: string;
  url: string;
  resolvedUrl: string | null;
  depth: number;
  targetType: PageCategory | 'external' | 'unknown';
  health?: EntityHealth;
}

export interface NavigationMenuEntity {
  id: string;
  location: 'header' | 'footer' | 'mobile' | 'other';
  title: string;
  items: NavigationItemEntity[];
}

export interface HomepageSectionEntity {
  id: string;
  index: number;
  sectionType: string;
  heading: string | null;
  links: string[];
  featuredCollectionIds: string[];
  featuredProductIds: string[];
}

export interface BlogEntity {
  id: string;
  url: string;
  title: string;
  articleIds: string[];
}

export interface ArticleEntity {
  id: string;
  blogId: string;
  url: string;
  title: string;
  publishedAt: string | null;
  author: string | null;
  excerpt: string | null;
}

export interface GraphRelationship {
  id: string;
  type: RelationshipType;
  sourceId: string;
  targetId: string;
  sourceType: EntityKind;
  targetType: EntityKind;
  sourceUrl: string;
  extractionMethod: ExtractionMethod;
  confidence: number;
  observed: boolean;
  evidence: string;
}

export interface CrawlConfig {
  storeUrl: string;
  maxPages: number;
  maxCollectionPages: number;
  maxProducts: number;
  useBrowserFallback: boolean;
  respectRobotsTxt: boolean;
  crawlDelayMs: number;
}

export interface CrawlTelemetry {
  startedAt: string;
  completedAt: string;
  durationMs: number;
  mode: 'live-public-crawl' | 'sample-public-capture';
  robotsTxt: {
    found: boolean;
    url: string;
    disallowedRules: string[];
    sitemaps: string[];
    crawlDelayMs: number | null;
  };
  sitemaps: {
    discovered: string[];
    urlsExtracted: number;
  };
  queueStats: {
    discovered: number;
    crawled: number;
    skippedByRobots: number;
    failed: number;
    httpFetches: number;
    browserRenders: number;
  };
  errors: Array<{ url: string; reason: string }>;
}

export interface StoreGraphSnapshot {
  id: string;
  generatedAt: string;
  config: CrawlConfig;
  telemetry: CrawlTelemetry;
  store: StoreEntity;
  pages: PageNode[];
  collections: CollectionEntity[];
  products: ProductEntity[];
  vendors: VendorEntity[];
  productTypes: ProductTypeEntity[];
  tags: TagEntity[];
  navigationMenus: NavigationMenuEntity[];
  homepageSections: HomepageSectionEntity[];
  blogs: BlogEntity[];
  articles: ArticleEntity[];
  relationships: GraphRelationship[];
}
