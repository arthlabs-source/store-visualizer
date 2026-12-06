import { NextResponse } from 'next/server';
import { listSavedCrawls, loadLatestStoreGraph } from '@/lib/crawler/engine';
import { getSamplePublicCapture } from '@/lib/crawler/sample-capture';
import { inspectLocalTheme } from '@/lib/theme/parser';

export async function GET() {
  const snapshot = loadLatestStoreGraph() ?? getSamplePublicCapture();
  const themePath =
    process.env.SHOPIFY_THEME_PATH?.trim() || 'c:\\Users\\Hp\\Desktop\\saxis-shopify-theme';
  const localTheme = inspectLocalTheme(themePath);

  return NextResponse.json({
    snapshot,
    savedCrawls: listSavedCrawls(),
    localTheme,
  });
}
