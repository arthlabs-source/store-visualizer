# StoreGraph — Public Storefront Discovery

StoreGraph discovers and visualizes the structure of any publicly accessible Shopify storefront **without** Shopify Admin API tokens, API keys, or store owner credentials.

## Capabilities

- **Public Storefront Crawler (`src/lib/crawler/`)**:
  - Domain normalization & SSRF guard (`url-utils.ts`)
  - `robots.txt` parsing & enforcement (`robots.ts`)
  - `sitemap.xml` & sitemap index discovery (`sitemap.ts`)
  - Fast HTTP + Cheerio HTML parsing with automatic Playwright JS-render fallback (`fetcher.ts`)
  - Multi-signal page classification with confidence scores & evidence (`extractors.ts`)
  - Collection pagination tracking (`complete`, `partial`, `capped`) and canonical product deduplication
  - Normalized relationship graph (`HAS_COLLECTION`, `CONTAINS_PRODUCT`, `HAS_VARIANT`, `SOLD_BY_VENDOR`, `HAS_PRODUCT_TYPE`, `HAS_TAG`, `LINKS_TO`, `FEATURED_IN`, `NAVIGATES_TO`, `HAS_PAGE`, `RELATED_TO`, `PARENT_CATEGORY_OF`) with `observed` vs `inferred` flags and extraction evidence (`engine.ts`)
- **Interactive React Flow Views**:
  - Store Overview, Collection Hierarchy, Products & Vendors, Navigation & Storefront Flow, Pages & Signals, Relationship Ledger, plus optional Local Theme Source inspection.

## Quick Start

```bash
npm install
npm run dev
```

Enter any public storefront URL in the top discovery bar and click **Discover Store**.
