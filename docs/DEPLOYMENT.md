# StoreGraph Deployment & Crawling Guide

## 1. Zero Credentials Required

StoreGraph **does not** integrate with the Shopify Admin API and requires **no** access tokens, API keys, or collaborator permissions. All storefront discovery runs strictly against public web URLs (`robots.txt`, `sitemap.xml`, public HTML, JSON-LD, OpenGraph, and public storefront JSON when exposed).

## 2. Optional Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `SHOPIFY_THEME_PATH` | Optional | Local path to a Shopify theme directory if you also want to browse `templates/*.json` and `sections/*.liquid` locally. |

## 3. HTTP vs Playwright Browser Fallback

- By default, StoreGraph fetches pages via HTTP (`fetch` + `cheerio`) to avoid unnecessary browser overhead.
- If a page returns sparse HTML / requires client-side JS rendering and **Playwright JS Fallback** is enabled in crawl options, StoreGraph automatically launches headless Chrome/Edge via `playwright-core`.
- On Linux/Docker servers without preinstalled Chrome/Edge, install Chromium once via:
  ```bash
  npx playwright-core install chromium
  ```

## 4. Saved Crawl Snapshots

Completed crawls are persisted locally as lightweight JSON files under `data/crawls/<domain>.json` and `data/latest-storegraph.json` so you can switch between discovered stores instantly.
