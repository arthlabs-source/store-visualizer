export interface RobotsRules {
  found: boolean;
  url: string;
  allowRules: string[];
  disallowRules: string[];
  sitemaps: string[];
  crawlDelayMs: number | null;
}

export async function fetchAndParseRobots(origin: string): Promise<RobotsRules> {
  const robotsUrl = `${origin}/robots.txt`;
  const empty: RobotsRules = {
    found: false,
    url: robotsUrl,
    allowRules: [],
    disallowRules: [],
    sitemaps: [],
    crawlDelayMs: null,
  };

  try {
    const res = await fetch(robotsUrl, {
      headers: {
        'User-Agent': 'StoreGraphCrawler/1.0 (+public-storefront-discovery)',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) return empty;
    const text = await res.text();
    const lines = text.split(/\r?\n/);

    let currentApplies = false;
    const allowRules: string[] = [];
    const disallowRules: string[] = [];
    const sitemaps: string[] = [];
    let crawlDelayMs: number | null = null;

    for (const rawLine of lines) {
      const line = rawLine.split('#')[0].trim();
      if (!line) continue;

      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) continue;

      const directive = line.slice(0, colonIdx).trim().toLowerCase();
      const value = line.slice(colonIdx + 1).trim();

      if (directive === 'sitemap' && value) {
        sitemaps.push(value);
        continue;
      }

      if (directive === 'user-agent') {
        const ua = value.toLowerCase();
        currentApplies = ua === '*' || ua.includes('storegraph');
        continue;
      }

      if (!currentApplies) continue;

      if (directive === 'disallow' && value) {
        disallowRules.push(value);
      } else if (directive === 'allow' && value) {
        allowRules.push(value);
      } else if (directive === 'crawl-delay') {
        const sec = Number(value);
        if (!Number.isNaN(sec) && sec >= 0) {
          crawlDelayMs = Math.min(Math.round(sec * 1000), 5000);
        }
      }
    }

    return {
      found: true,
      url: robotsUrl,
      allowRules,
      disallowRules,
      sitemaps: Array.from(new Set(sitemaps)),
      crawlDelayMs,
    };
  } catch {
    return empty;
  }
}

function matchesRobotsPattern(pathAndQuery: string, pattern: string): boolean {
  if (!pattern) return false;
  // Convert robots wildcard pattern (* and $) into a safe RegExp
  const escaped = pattern
    .replace(/[.+?^{}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*');
  const anchoredEnd = pattern.endsWith('$') ? escaped.slice(0, -2) + '$' : escaped;
  try {
    const regex = new RegExp(`^${anchoredEnd}`);
    return regex.test(pathAndQuery);
  } catch {
    return pathAndQuery.startsWith(pattern);
  }
}

export function isUrlAllowedByRobots(urlStr: string, rules: RobotsRules): boolean {
  if (!rules.found) return true;
  try {
    const parsed = new URL(urlStr);
    const target = `${parsed.pathname}${parsed.search}`;

    let longestAllow = -1;
    for (const rule of rules.allowRules) {
      if (matchesRobotsPattern(target, rule)) {
        longestAllow = Math.max(longestAllow, rule.length);
      }
    }

    let longestDisallow = -1;
    for (const rule of rules.disallowRules) {
      if (matchesRobotsPattern(target, rule)) {
        longestDisallow = Math.max(longestDisallow, rule.length);
      }
    }

    if (longestDisallow === -1) return true;
    return longestAllow >= longestDisallow;
  } catch {
    return true;
  }
}
