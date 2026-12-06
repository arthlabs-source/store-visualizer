import fs from 'fs';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';
import {
  listSavedCrawls,
  loadLatestStoreGraph,
  runPublicStoreCrawl,
} from '@/lib/crawler/engine';
import { getSamplePublicCapture } from '@/lib/crawler/sample-capture';
import type { StoreGraphSnapshot } from '@/types/storegraph';

export async function GET(request: NextRequest) {
  try {
    const fileParam = request.nextUrl.searchParams.get('file');
    if (fileParam) {
      const safeName = path.basename(fileParam);
      const target = path.join(process.cwd(), 'data', 'crawls', safeName);
      if (fs.existsSync(target)) {
        const snap = JSON.parse(fs.readFileSync(target, 'utf-8')) as StoreGraphSnapshot;
        return NextResponse.json({ snapshot: snap, savedCrawls: listSavedCrawls() });
      }
      return NextResponse.json({ error: 'Saved crawl not found.' }, { status: 404 });
    }

    const snapshot = loadLatestStoreGraph() ?? getSamplePublicCapture();
    return NextResponse.json({ snapshot, savedCrawls: listSavedCrawls() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load StoreGraph.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      storeUrl?: string;
      maxPages?: number;
      maxCollectionPages?: number;
      maxProducts?: number;
      useBrowserFallback?: boolean;
      respectRobotsTxt?: boolean;
      crawlDelayMs?: number;
    };

    if (!body.storeUrl || typeof body.storeUrl !== 'string') {
      return NextResponse.json({ error: 'storeUrl is required.' }, { status: 400 });
    }

    const snapshot = await runPublicStoreCrawl({
      storeUrl: body.storeUrl,
      maxPages: body.maxPages,
      maxCollectionPages: body.maxCollectionPages,
      maxProducts: body.maxProducts,
      useBrowserFallback: body.useBrowserFallback,
      respectRobotsTxt: body.respectRobotsTxt,
      crawlDelayMs: body.crawlDelayMs,
    });

    return NextResponse.json({
      snapshot,
      savedCrawls: listSavedCrawls(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Public crawl failed.' },
      { status: 400 }
    );
  }
}
