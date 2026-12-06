export type DataProvenance = 'shopify-admin-api' | 'theme-source' | 'demo-fallback';

export type DataSourceMode = 'live' | 'hybrid' | 'demo';

export interface ShopMetadata {
  name: string;
  myshopifyDomain: string;
  primaryDomainUrl: string;
  currencyCode: string;
  planName?: string;
}

export interface NavMenuItem {
  id: string;
  title: string;
  url: string;
  type: string;
  resourceHandle?: string;
  items: NavMenuItem[];
}

export interface NavMenu {
  id: string;
  handle: string;
  title: string;
  location: 'header' | 'footer' | 'account' | 'other';
  items: NavMenuItem[];
  source: DataProvenance;
}

export interface BrandPlacement {
  name: string;
  slug: string;
  productCount: number;
  collectionHandles: string[];
  source: DataProvenance;
}

export interface CategoryGroup {
  id: string;
  name: string;
  slug: string;
  collectionHandles: string[];
  totalProducts: number;
  source: DataProvenance;
}

export interface StoreCollection {
  id: string;
  handle: string;
  title: string;
  description: string;
  imageUrl: string | null;
  productsCount: number;
  isSmartCollection: boolean;
  templateSuffix: string | null;
  brands: string[];
  category: string;
  parentHandle: string | null;
  childHandles: string[];
  navigationPlacements: string[];
  homepagePlacements: string[];
  source: DataProvenance;
}

export interface StorePage {
  id: string;
  handle: string;
  title: string;
  url: string;
  pageType: 'homepage' | 'landing' | 'informational' | 'utility' | 'blog' | 'system';
  assignedTemplate: string;
  sections: string[];
  incomingLinks: string[];
  outgoingLinks: string[];
  source: DataProvenance;
}

export interface StoreBlog {
  id: string;
  handle: string;
  title: string;
  url: string;
  articlesCount: number;
  assignedTemplate: string;
  source: DataProvenance;
}

export interface ThemeTemplateSectionInstance {
  id: string;
  type: string;
  name?: string;
  disabled: boolean;
  blocksCount: number;
  blockTypes: string[];
  referencedCollections: string[];
  referencedLinks: string[];
}

export interface ThemeTemplate {
  name: string;
  fileName: string;
  relativePath: string;
  kind: 'index' | 'collection' | 'product' | 'page' | 'blog' | 'article' | 'cart' | 'search' | 'customer' | 'system';
  format: 'json' | 'liquid';
  sectionOrder: string[];
  sections: ThemeTemplateSectionInstance[];
  referencedCollections: string[];
}

export interface ThemeSectionGroup {
  name: string;
  fileName: string;
  groupType: string;
  sectionOrder: string[];
  sections: ThemeTemplateSectionInstance[];
}

export interface ThemeSectionDefinition {
  type: string;
  name: string;
  fileName: string;
  relativePath: string;
  blocks: Array<{ type: string; name: string }>;
  presets: string[];
  settingsCount: number;
  usedInTemplates: string[];
  usedInGroups: string[];
}

export interface ThemeSettingsSection {
  name: string;
  settingsCount: number;
  settingIds: string[];
}

export interface ThemeLayoutFile {
  fileName: string;
  relativePath: string;
  referencedGroups: string[];
  referencedSnippets: string[];
}

export interface ThemeInspectionData {
  themeName: string;
  themePath: string;
  inspectedAt: string;
  source: DataProvenance;
  layouts: ThemeLayoutFile[];
  sectionGroups: ThemeSectionGroup[];
  templates: ThemeTemplate[];
  sections: ThemeSectionDefinition[];
  settingsSchema: ThemeSettingsSection[];
  activeColorSchemesCount: number;
  headerConfig: {
    megaMenuHandle: string | null;
    collectionListHandles: string[];
    blocksCount: number;
    hasSearch: boolean;
    hasAccountIcon: boolean;
    hasCartIcon: boolean;
  };
  footerConfig: {
    menuHandles: string[];
    hasNewsletter: boolean;
    copyrightText: string | null;
  };
}

export type JourneyNodeKind =
  | 'entry'
  | 'navigation'
  | 'dropdown'
  | 'collection'
  | 'landing'
  | 'search'
  | 'brand'
  | 'info'
  | 'footer'
  | 'product-destination'
  | 'cart-checkout';

export interface JourneyNode {
  id: string;
  label: string;
  kind: JourneyNodeKind;
  url?: string;
  subtitle: string;
  verified: boolean;
  evidence: string;
}

export interface JourneyEdge {
  id: string;
  source: string;
  target: string;
  label: string;
  verified: boolean;
  evidence: string;
}

export interface StoreExplorerSnapshot {
  generatedAt: string;
  mode: DataSourceMode;
  dataSources: {
    shopifyApiConnected: boolean;
    themeSourceConnected: boolean;
    shopifyStoreDomain: string | null;
    themePath: string | null;
    apiWarning?: string;
  };
  shop: ShopMetadata;
  counts: {
    collections: number;
    categories: number;
    brands: number;
    pages: number;
    blogs: number;
    menus: number;
    templates: number;
    sections: number;
  };
  menus: NavMenu[];
  collections: StoreCollection[];
  categories: CategoryGroup[];
  brands: BrandPlacement[];
  pages: StorePage[];
  blogs: StoreBlog[];
  journey: {
    nodes: JourneyNode[];
    edges: JourneyEdge[];
  };
  theme: ThemeInspectionData;
}
