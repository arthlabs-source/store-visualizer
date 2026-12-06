import { NextResponse } from 'next/server';
import { inspectLocalTheme } from '@/lib/theme/parser';

export async function GET() {
  const themePath = process.env.SHOPIFY_THEME_PATH?.trim();
  const localTheme = themePath ? inspectLocalTheme(themePath) : null;

  return NextResponse.json({ localTheme });
}
