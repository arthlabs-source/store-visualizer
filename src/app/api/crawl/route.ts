import { NextRequest, NextResponse } from 'next/server';
import { runPublicStoreCrawl } from '@/lib/crawler/engine';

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

    return NextResponse.json({ snapshot });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Public crawl failed.' },
      { status: 400 }
    );
  }
}
