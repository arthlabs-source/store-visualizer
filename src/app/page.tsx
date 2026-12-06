import { connection } from 'next/server';
import { StoreExplorerApp } from '@/components/explorer/StoreExplorerApp';
import { listSavedCrawls, loadLatestStoreGraph } from '@/lib/crawler/engine';
import { getSamplePublicCapture } from '@/lib/crawler/sample-capture';
import { inspectLocalTheme } from '@/lib/theme/parser';

export default async function HomePage() {
  await connection();
  const snapshot = loadLatestStoreGraph() ?? getSamplePublicCapture();
  const savedCrawls = listSavedCrawls();
  const themePath =
    process.env.SHOPIFY_THEME_PATH?.trim() || 'c:\\Users\\Hp\\Desktop\\saxis-shopify-theme';
  const localTheme = inspectLocalTheme(themePath);

  return (
    <StoreExplorerApp
      initialSnapshot={snapshot}
      initialSavedCrawls={savedCrawls}
      localTheme={localTheme}
    />
  );
}
