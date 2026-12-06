import { NextRequest, NextResponse } from 'next/server';
import { verifySnapshotHealth } from '@/lib/crawler/verifier';
import type { StoreGraphSnapshot } from '@/types/storegraph';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      snapshot?: StoreGraphSnapshot;
    };

    if (!body.snapshot) {
      return NextResponse.json(
        { error: 'No store snapshot provided to verify.' },
        { status: 400 }
      );
    }

    const { snapshot, summary } = await verifySnapshotHealth(body.snapshot);
    return NextResponse.json({ snapshot, summary });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Verification failed.' },
      { status: 400 }
    );
  }
}
