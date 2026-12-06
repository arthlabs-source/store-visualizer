import fs from 'fs';
import * as cheerio from 'cheerio';
import type { Browser } from 'playwright-core';

export interface FetchPageResult {
  finalUrl: string;
  statusCode: number;
  html: string;
  fetchMethod: 'http' | 'playwright';
}

export class BrowserPool {
  private browser: Browser | null = null;
  private initFailed = false;

  async getBrowser(): Promise<Browser | null> {
    if (this.browser) return this.browser;
    if (this.initFailed) return null;

    try {
      const { chromium } = await import('playwright-core');
      const candidates = [
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
      ];
      const executablePath = candidates.find((p) => fs.existsSync(p));

      if (executablePath) {
        this.browser = await chromium.launch({
          executablePath,
          headless: true,
          args: ['--no-sandbox', '--disable-setuid-sandbox'],
        });
      } else {
        this.browser = await chromium.launch({
          headless: true,
          args: ['--no-sandbox', '--disable-setuid-sandbox'],
        });
      }
      return this.browser;
    } catch {
      this.initFailed = true;
      return null;
    }
  }

  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close().catch(() => {});
      this.browser = null;
    }
  }
}

function needsBrowserRendering(html: string, isHomepage: boolean): boolean {
  if (!html || html.length < 400) return true;
  const $ = cheerio.load(html);
  const bodyText = $('body').text().replace(/\s+/g, ' ').trim();
  const anchorCount = $('a[href]').length;

  if (bodyText.length < 120 && anchorCount < 4) return true;
  if (isHomepage && anchorCount < 4) return true;
  if ($('#root').children().length === 0 && $('script[src]').length > 0 && bodyText.length < 200) {
    return true;
  }
  return false;
}

export async function fetchPageHtml(
  url: string,
  options: {
    useBrowserFallback: boolean;
    browserPool: BrowserPool;
    isHomepage?: boolean;
  }
): Promise<FetchPageResult> {
  let statusCode = 0;
  let finalUrl = url;
  let html = '';

  try {
    const res = await fetch(url, {
      redirect: 'follow',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (compatible; StoreGraphCrawler/1.0; +public-storefront-discovery)',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      signal: AbortSignal.timeout(12000),
    });

    statusCode = res.status;
    finalUrl = res.url || url;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
      return { finalUrl, statusCode, html: '', fetchMethod: 'http' };
    }
    html = await res.text();
  } catch (err) {
    if (!options.useBrowserFallback) {
      throw err;
    }
  }

  if (
    options.useBrowserFallback &&
    (statusCode === 0 || needsBrowserRendering(html, Boolean(options.isHomepage)))
  ) {
    const browser = await options.browserPool.getBrowser();
    if (browser) {
      const page = await browser.newPage({
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      });
      try {
        const response = await page.goto(url, {
          waitUntil: 'domcontentloaded',
          timeout: 18000,
        });
        await page.waitForTimeout(1200);
        const renderedHtml = await page.content();
        return {
          finalUrl: page.url() || finalUrl,
          statusCode: response?.status() ?? (statusCode || 200),
          html: renderedHtml,
          fetchMethod: 'playwright',
        };
      } finally {
        await page.close().catch(() => {});
      }
    }
  }

  return {
    finalUrl,
    statusCode: statusCode || 200,
    html,
    fetchMethod: 'http',
  };
}
