import net from 'net';

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'mc_cid',
  'mc_eid',
  '_pos',
  '_sid',
  '_ss',
  '_v',
  'srsltid',
  'oseid',
  'pr_prod_strat',
  'pr_rec_id',
  'pr_rec_pid',
  'pr_ref_pid',
  'pr_seq',
]);

function isPrivateOrLocalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower === '0.0.0.0' ||
    lower === '::1'
  ) {
    return true;
  }

  if (net.isIPv4(lower)) {
    const parts = lower.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 0) return true;
  }

  if (net.isIPv6(lower)) {
    if (lower === '::1' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
      return true;
    }
  }

  return false;
}

export function normalizeStoreUrl(rawInput: string): {
  origin: string;
  domain: string;
  normalizedUrl: string;
} {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error('Please enter a public storefront URL.');
  }

  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withProtocol);
  } catch {
    throw new Error(`Invalid URL: "${rawInput}"`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// storefront URLs are supported.');
  }

  if (isPrivateOrLocalHostname(parsed.hostname)) {
    throw new Error(`Private or loopback host "${parsed.hostname}" is not allowed.`);
  }

  const origin = `${parsed.protocol}//${parsed.host}`;
  return {
    origin,
    domain: parsed.hostname.toLowerCase(),
    normalizedUrl: origin,
  };
}

export function stripHostWww(hostname: string): string {
  return hostname.toLowerCase().replace(/^www\./, '');
}

export function isSameStoreOrigin(candidateUrl: string, storeOrigin: string): boolean {
  try {
    const c = new URL(candidateUrl, storeOrigin);
    const s = new URL(storeOrigin);
    if (c.protocol !== 'http:' && c.protocol !== 'https:') return false;
    return stripHostWww(c.hostname) === stripHostWww(s.hostname);
  } catch {
    return false;
  }
}

export function canonicalizeUrl(rawUrl: string, baseOrigin: string): string | null {
  try {
    const trimmed = rawUrl.trim();
    if (
      !trimmed ||
      trimmed.startsWith('#') ||
      trimmed.startsWith('mailto:') ||
      trimmed.startsWith('tel:') ||
      trimmed.startsWith('javascript:')
    ) {
      return null;
    }

    const parsed = new URL(trimmed, baseOrigin);
    if (!isSameStoreOrigin(parsed.href, baseOrigin)) {
      return null;
    }

    // Normalize host to store base origin host so www/non-www don't duplicate
    const base = new URL(baseOrigin);
    parsed.protocol = base.protocol;
    parsed.host = base.host;
    parsed.hash = '';

    for (const key of Array.from(parsed.searchParams.keys())) {
      if (TRACKING_PARAMS.has(key.toLowerCase())) {
        parsed.searchParams.delete(key);
      }
    }

    if (parsed.pathname.length > 1 && parsed.pathname.endsWith('/')) {
      parsed.pathname = parsed.pathname.slice(0, -1);
    }

    return parsed.toString();
  } catch {
    return null;
  }
}

export function extractHandleFromPath(pathname: string, prefix: string): string | null {
  const clean = pathname.replace(/\/+$/, '');
  const parts = clean.split('/').filter(Boolean);
  const idx = parts.indexOf(prefix);
  if (idx !== -1 && parts[idx + 1]) {
    return parts[idx + 1].toLowerCase();
  }
  return null;
}
