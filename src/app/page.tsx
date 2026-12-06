import { connection } from 'next/server';
import { StoreExplorerApp } from '@/components/explorer/StoreExplorerApp';
import { inspectLocalTheme } from '@/lib/theme/parser';

export default async function HomePage() {
  await connection();
  const themePath = process.env.SHOPIFY_THEME_PATH?.trim();
  const localTheme = themePath ? inspectLocalTheme(themePath) : null;

  return <StoreExplorerApp localTheme={localTheme} />;
}
