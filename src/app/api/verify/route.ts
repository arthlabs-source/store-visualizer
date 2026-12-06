import { NextRequest, NextResponse } from 'next/server';
import { listSavedCrawls, loadLatestStoreGraph } from '@/lib/crawler/engine';
import { verifySnapshotHealth } from '@/lib/crawler/verifier';
import type { StoreGraphSnapshot } from '@/types/storegraph';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      snapshot?: StoreGraphSnapshot;
    };

    const target = body.snapshot ?? loadLatestStoreGraph();
    if (!target) {
      return NextResponse.json(
        { error: 'No crawled store snapshot found to verify.' },
        { status: 400 }
      );
    }

    const { snapshot, summary } = await verifySnapshotHealth(target);
    return NextResponse.json({
      snapshot,
      summary,
      savedCrawls: listSavedCrawls(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Verification failed.' },
      { status: 400 }
    );
  }
}
