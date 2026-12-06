import fs from 'fs';
import path from 'path';
import type {
  ThemeInspectionData,
  ThemeLayoutFile,
  ThemeSectionDefinition,
  ThemeSectionGroup,
  ThemeSettingsSection,
  ThemeTemplate,
  ThemeTemplateSectionInstance,
} from '@/types/store';

/**
 * Strips /* ... *\/ and // comments from Shopify theme JSON files while preserving string literals.
 */
function stripJsonComments(raw: string): string {
  let out = '';
  let inString = false;
  let escaped = false;
  let i = 0;

  while (i < raw.length) {
    const ch = raw[i];
    const next = raw[i + 1];

    if (inString) {
      out += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      i += 1;
      continue;
    }

    if (ch === '"') {
      inString = true;
      out += ch;
      i += 1;
      continue;
    }

    if (ch === '/' && next === '*') {
      i += 2;
      while (i < raw.length && !(raw[i] === '*' && raw[i + 1] === '/')) {
        i += 1;
      }
      i += 2;
      continue;
    }

    if (ch === '/' && next === '/') {
      i += 2;
      while (i < raw.length && raw[i] !== '\n') {
        i += 1;
      }
      continue;
    }

    out += ch;
    i += 1;
  }

  return out;
}

function safeReadJson<T = Record<string, unknown>>(filePath: string): T | null {
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    const clean = stripJsonComments(raw).trim();
    if (!clean) return null;
    return JSON.parse(clean) as T;
  } catch {
    return null;
  }
}

function extractCollectionHandlesFromObject(obj: unknown, acc = new Set<string>()): string[] {
  if (!obj || typeof obj !== 'object') return Array.from(acc);

  if (Array.isArray(obj)) {
    for (const item of obj) {
      extractCollectionHandlesFromObject(item, acc);
    }
    return Array.from(acc);
  }

  const record = obj as Record<string, unknown>;
  for (const [key, val] of Object.entries(record)) {
    if (typeof val === 'string') {
      if (
        (key === 'collection' || key.startsWith('collection_')) &&
        val.trim() !== '' &&
        !val.includes('/')
      ) {
        acc.add(val.trim());
      }
      if (val.startsWith('shopify://collections/')) {
        const handle = val.replace('shopify://collections/', '').split(/[?#]/)[0];
        if (handle) acc.add(handle);
      }
    } else if (key === 'collection_list' && Array.isArray(val)) {
      for (const entry of val) {
        if (typeof entry === 'string' && entry.trim()) acc.add(entry.trim());
      }
    } else if (typeof val === 'object' && val !== null) {
      extractCollectionHandlesFromObject(val, acc);
    }
  }

  return Array.from(acc);
}

function extractLinksFromObject(obj: unknown, acc = new Set<string>()): string[] {
  if (!obj || typeof obj !== 'object') return Array.from(acc);

  if (Array.isArray(obj)) {
    for (const item of obj) extractLinksFromObject(item, acc);
    return Array.from(acc);
  }

  const record = obj as Record<string, unknown>;
  for (const [key, val] of Object.entries(record)) {
    if (typeof val === 'string') {
      if (val.startsWith('shopify://')) {
        acc.add(val.replace('shopify:/', ''));
      } else if (
        (key.includes('link') || key === 'url') &&
        (val.startsWith('/') || val.startsWith('http'))
      ) {
        acc.add(val);
      }
    } else if (typeof val === 'object' && val !== null) {
      extractLinksFromObject(val, acc);
    }
  }

  return Array.from(acc);
}

function parseTemplateSections(rawJson: Record<string, unknown>): {
  order: string[];
  sections: ThemeTemplateSectionInstance[];
  referencedCollections: string[];
} {
  const sectionsObj = (rawJson.sections ?? {}) as Record<string, Record<string, unknown>>;
  const rawOrder = Array.isArray(rawJson.order)
    ? (rawJson.order as string[])
    : Object.keys(sectionsObj);

  const allCollections = new Set<string>();
  const sections: ThemeTemplateSectionInstance[] = [];

  for (const id of rawOrder) {
    const def = sectionsObj[id];
    if (!def) continue;

    const blocksObj = (def.blocks ?? {}) as Record<string, Record<string, unknown>>;
    const blockTypes = Object.values(blocksObj)
      .map((b) => (typeof b.type === 'string' ? b.type : 'unknown'))
      .filter(Boolean);

    const referencedCollections = extractCollectionHandlesFromObject(def);
    referencedCollections.forEach((c) => allCollections.add(c));

    const referencedLinks = extractLinksFromObject(def);

    sections.push({
      id,
      type: typeof def.type === 'string' ? def.type : id,
      name: typeof def.name === 'string' ? def.name : undefined,
      disabled: Boolean(def.disabled),
      blocksCount: Object.keys(blocksObj).length,
      blockTypes: Array.from(new Set(blockTypes)),
      referencedCollections,
      referencedLinks,
    });
  }

  return {
    order: rawOrder,
    sections,
    referencedCollections: Array.from(allCollections),
  };
}

function classifyTemplateKind(fileName: string, relativePath: string): ThemeTemplate['kind'] {
  if (relativePath.includes('customers')) return 'customer';
  if (fileName.startsWith('index.')) return 'index';
  if (fileName.startsWith('collection.') || fileName.startsWith('list-collections.')) return 'collection';
  if (fileName.startsWith('product.')) return 'product';
  if (fileName.startsWith('page.')) return 'page';
  if (fileName.startsWith('blog.')) return 'blog';
  if (fileName.startsWith('article.')) return 'article';
  if (fileName.startsWith('cart.')) return 'cart';
  if (fileName.startsWith('search.')) return 'search';
  return 'system';
}

function parseLiquidSchema(liquidContent: string): Record<string, unknown> | null {
  const match = liquidContent.match(/\{%-?\s*schema\s*-?%\}([\s\S]*?)\{%-?\s*endschema\s*-?%\}/);
  if (!match?.[1]) return null;
  try {
    return JSON.parse(match[1].trim()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function inspectLocalTheme(themePath: string): ThemeInspectionData | null {
  if (!themePath || !fs.existsSync(themePath)) {
    return null;
  }

  const templatesDir = path.join(themePath, 'templates');
  const sectionsDir = path.join(themePath, 'sections');
  const configDir = path.join(themePath, 'config');
  const layoutDir = path.join(themePath, 'layout');

  if (!fs.existsSync(templatesDir) || !fs.existsSync(sectionsDir)) {
    return null;
  }

  // 1. Parse Layouts
  const layouts: ThemeLayoutFile[] = [];
  if (fs.existsSync(layoutDir)) {
    for (const fileName of fs.readdirSync(layoutDir)) {
      if (!fileName.endsWith('.liquid')) continue;
      const fullPath = path.join(layoutDir, fileName);
      const content = fs.readFileSync(fullPath, 'utf-8');
      const groups = Array.from(content.matchAll(/\{%-?\s*sections\s+['"]([^'"]+)['"]\s*-?%\}/g)).map(
        (m) => m[1]
      );
      const snippets = Array.from(
        content.matchAll(/\{%-?\s*(?:render|include)\s+['"]([^'"]+)['"]/g)
      ).map((m) => m[1]);

      layouts.push({
        fileName,
        relativePath: `layout/${fileName}`,
        referencedGroups: Array.from(new Set(groups)),
        referencedSnippets: Array.from(new Set(snippets)),
      });
    }
  }

  // 2. Parse Templates (top-level + customers/)
  const templates: ThemeTemplate[] = [];
  const collectTemplatesFromDir = (dir: string, relPrefix: string) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        collectTemplatesFromDir(path.join(dir, entry.name), `${relPrefix}/${entry.name}`);
        continue;
      }
      const fileName = entry.name;
      const relativePath = `${relPrefix}/${fileName}`;
      const fullPath = path.join(dir, fileName);
      if (fileName.endsWith('.json')) {
        const parsed = safeReadJson<Record<string, unknown>>(fullPath);
        if (!parsed) continue;
        const { order, sections, referencedCollections } = parseTemplateSections(parsed);
        templates.push({
          name: fileName.replace(/\.json$/, ''),
          fileName,
          relativePath,
          kind: classifyTemplateKind(fileName, relativePath),
          format: 'json',
          sectionOrder: order,
          sections,
          referencedCollections,
        });
      } else if (fileName.endsWith('.liquid')) {
        templates.push({
          name: fileName.replace(/\.liquid$/, ''),
          fileName,
          relativePath,
          kind: classifyTemplateKind(fileName, relativePath),
          format: 'liquid',
          sectionOrder: [],
          sections: [],
          referencedCollections: [],
        });
      }
    }
  };
  collectTemplatesFromDir(templatesDir, 'templates');

  // 3. Parse Section Groups (sections/*.json) and Liquid Sections (sections/*.liquid)
  const sectionGroups: ThemeSectionGroup[] = [];
  const sectionUsageByTemplates = new Map<string, Set<string>>();
  const sectionUsageByGroups = new Map<string, Set<string>>();

  for (const tpl of templates) {
    for (const sec of tpl.sections) {
      if (!sectionUsageByTemplates.has(sec.type)) {
        sectionUsageByTemplates.set(sec.type, new Set());
      }
      sectionUsageByTemplates.get(sec.type)!.add(tpl.name);
    }
  }

  const sectionEntries = fs.readdirSync(sectionsDir);
  for (const fileName of sectionEntries) {
    if (!fileName.endsWith('.json')) continue;
    const parsed = safeReadJson<Record<string, unknown>>(path.join(sectionsDir, fileName));
    if (!parsed) continue;
    const { order, sections } = parseTemplateSections(parsed);
    const groupName = fileName.replace(/\.json$/, '');

    for (const sec of sections) {
      if (!sectionUsageByGroups.has(sec.type)) {
        sectionUsageByGroups.set(sec.type, new Set());
      }
      sectionUsageByGroups.get(sec.type)!.add(groupName);
    }

    sectionGroups.push({
      name: groupName,
      fileName,
      groupType: typeof parsed.type === 'string' ? parsed.type : groupName,
      sectionOrder: order,
      sections,
    });
  }

  const sections: ThemeSectionDefinition[] = [];
  for (const fileName of sectionEntries) {
    if (!fileName.endsWith('.liquid')) continue;
    const type = fileName.replace(/\.liquid$/, '');
    const content = fs.readFileSync(path.join(sectionsDir, fileName), 'utf-8');
    const schema = parseLiquidSchema(content);
    const rawName = typeof schema?.name === 'string' ? schema.name : type;
    const displayName = rawName.startsWith('t:') ? type : rawName;

    const rawBlocks = Array.isArray(schema?.blocks)
      ? (schema.blocks as Array<Record<string, unknown>>)
      : [];
    const blocks = rawBlocks.map((b) => ({
      type: typeof b.type === 'string' ? b.type : 'block',
      name:
        typeof b.name === 'string' && !b.name.startsWith('t:')
          ? b.name
          : typeof b.type === 'string'
            ? b.type
            : 'block',
    }));

    const rawPresets = Array.isArray(schema?.presets)
      ? (schema.presets as Array<Record<string, unknown>>)
      : [];
    const presets = rawPresets
      .map((p) => (typeof p.name === 'string' ? p.name : ''))
      .filter((p) => p && !p.startsWith('t:'));

    const settingsArr = Array.isArray(schema?.settings) ? schema.settings : [];

    sections.push({
      type,
      name: displayName,
      fileName,
      relativePath: `sections/${fileName}`,
      blocks,
      presets,
      settingsCount: settingsArr.length,
      usedInTemplates: Array.from(sectionUsageByTemplates.get(type) ?? []),
      usedInGroups: Array.from(sectionUsageByGroups.get(type) ?? []),
    });
  }

  // 4. Parse config/settings_schema.json & config/settings_data.json
  const settingsSchemaRaw = safeReadJson<Array<Record<string, unknown>>>(
    path.join(configDir, 'settings_schema.json')
  );
  let themeName = 'Saxis Shopify Theme';
  const settingsSchema: ThemeSettingsSection[] = [];

  if (Array.isArray(settingsSchemaRaw)) {
    for (const group of settingsSchemaRaw) {
      if (group.name === 'theme_info' && typeof group.theme_name === 'string') {
        themeName = group.theme_name;
        continue;
      }
      const groupName = typeof group.name === 'string' ? group.name : 'General';
      const settingsList = Array.isArray(group.settings)
        ? (group.settings as Array<Record<string, unknown>>)
        : [];
      const settingIds = settingsList
        .map((s) => (typeof s.id === 'string' ? s.id : ''))
        .filter(Boolean);
      settingsSchema.push({
        name: groupName.startsWith('t:') ? groupName.split('.').pop() ?? groupName : groupName,
        settingsCount: settingIds.length,
        settingIds,
      });
    }
  }

  const settingsDataRaw = safeReadJson<Record<string, unknown>>(
    path.join(configDir, 'settings_data.json')
  );
  const currentSettings = (settingsDataRaw?.current ?? {}) as Record<string, unknown>;
  const colorSchemes = (currentSettings.color_schemes ?? {}) as Record<string, unknown>;

  // 5. Extract header & footer config from section groups
  const headerGroupRaw = safeReadJson<Record<string, unknown>>(
    path.join(sectionsDir, 'header-group.json')
  );
  const headerSec = ((headerGroupRaw?.sections as Record<string, Record<string, unknown>>)?.header ??
    {}) as Record<string, unknown>;
  const headerSettings = (headerSec.settings ?? {}) as Record<string, unknown>;
  const headerBlocks = (headerSec.blocks ?? {}) as Record<string, unknown>;

  const footerGroupRaw = safeReadJson<Record<string, unknown>>(
    path.join(sectionsDir, 'footer-group.json')
  );
  const footerSec = ((footerGroupRaw?.sections as Record<string, Record<string, unknown>>)?.footer ??
    {}) as Record<string, unknown>;
  const footerSettings = (footerSec.settings ?? {}) as Record<string, unknown>;
  const footerBlocks = (footerSec.blocks ?? {}) as Record<string, Record<string, unknown>>;

  const footerMenus = Object.values(footerBlocks)
    .filter((b) => b.type === 'link_list')
    .map((b) => ((b.settings as Record<string, unknown>)?.menu as string) ?? '')
    .filter(Boolean);

  const hasNewsletter = Object.values(footerBlocks).some((b) => b.type === 'newsletter');

  return {
    themeName,
    themePath,
    inspectedAt: new Date().toISOString(),
    source: 'theme-source',
    layouts,
    sectionGroups,
    templates: templates.sort((a, b) => a.name.localeCompare(b.name)),
    sections: sections.sort((a, b) => a.type.localeCompare(b.type)),
    settingsSchema,
    activeColorSchemesCount: Object.keys(colorSchemes).length,
    headerConfig: {
      megaMenuHandle:
        typeof headerSettings.mega_menu === 'string' ? headerSettings.mega_menu : null,
      collectionListHandles: Array.isArray(headerSettings.collection_list)
        ? (headerSettings.collection_list as string[])
        : [],
      blocksCount: Object.keys(headerBlocks).length,
      hasSearch: Boolean(headerSettings.show_search),
      hasAccountIcon: Boolean(headerSettings.show_account_icon),
      hasCartIcon: Boolean(headerSettings.show_shopping_cart),
    },
    footerConfig: {
      menuHandles: footerMenus,
      hasNewsletter,
      copyrightText:
        typeof footerSettings.copyright_text === 'string'
          ? footerSettings.copyright_text
          : null,
    },
  };
}
