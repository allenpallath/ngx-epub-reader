import { InjectionToken } from '@angular/core';

export type EpubSource = string | ArrayBuffer | File;

export type EpubDirection = 'ltr' | 'rtl';

export interface EpubConfig {
  defaultFlow?: EpubFlowMode;
  defaultSpread?: EpubSpreadMode;
  defaultDirection?: EpubDirection;
  locationChars?: number;
  allowScriptedContent?: boolean;
  requestHeaders?: Record<string, string>;
  customThemes?: EpubTheme[];
}

export const NGX_EPUB_CONFIG = new InjectionToken<EpubConfig>('NGX_EPUB_CONFIG');

export type EpubFlowMode = 'paginated' | 'scrolled' | 'scrolled-doc';
export type EpubSpreadMode = 'auto' | 'none' | 'always';

export interface EpubMetadata {
  title: string;
  creator: string;
  description: string;
  publisher: string;
  pubdate: string;
  identifier: string;
  language: string;
  rights: string;
  coverUrl: string | null;
}

export interface EpubTocItem {
  id: string;
  href: string;
  label: string;
  level: number;
  children: EpubTocItem[];
}

export interface EpubLocation {
  startCfi: string;
  endCfi: string;
  href: string;
  percentage: number;
  pageInChapter: number;
  totalPagesInChapter: number;
  atStart: boolean;
  atEnd: boolean;
}

export interface EpubSearchResult {
  cfi: string;
  excerpt: string;
  sectionLabel: string;
  sectionHref: string;
}

export interface EpubBookmark {
  id: string;
  cfi: string;
  label: string;
  percentage: number;
  createdAt: number;
  metadata?: Record<string, unknown>;
}

export interface EpubTheme {
  name: string;
  styles: Record<string, Record<string, string>>;
}

export type EpubThemeName = 'light' | 'dark' | 'sepia' | (string & {});

export type EpubAnnotationType = 'highlight' | 'underline';

export interface EpubAnnotation {
  cfi: string;
  type: EpubAnnotationType;
  className?: string;
  styles?: Record<string, string>;
  data?: Record<string, unknown>;
}

export interface EpubSelectionEvent {
  cfiRange: string;
  text: string;
}

export interface EpubKeyEvent {
  key: string;
  code: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

/** Optional configuration object for `<epub-viewer>`. Omitted fields fall back to sensible defaults. */
export interface EpubViewerOptions {
  flow?: EpubFlowMode;
  spread?: EpubSpreadMode;
  direction?: EpubDirection;
  initialCfi?: string;
  cachedLocations?: string | null;
  width?: string | number;
  height?: string | number;
  theme?: EpubThemeName;
  fontSize?: number;
  fontFamily?: string;
  lineHeight?: number | null;
  initialAnnotations?: EpubAnnotation[];
  customThemes?: EpubTheme[];
  highlightColor?: string;
  underlineColor?: string;
}

/** Slot class map for styling `<epub-reader>` with Tailwind, Bootstrap, or custom CSS classes. */
export interface EpubReaderClasses {
  root?: string;
  toolbar?: string;
  sidebar?: string;
  stage?: string;
  viewerFrame?: string;
  footer?: string;
  navButton?: string;
}

/** Optional configuration object for `<epub-reader>`. Omitted fields fall back to sensible defaults. */
export interface EpubReaderConfig {
  flow?: EpubFlowMode;
  spread?: EpubSpreadMode;
  direction?: EpubDirection;
  initialCfi?: string;
  cachedLocations?: string | null;
  initialAnnotations?: EpubAnnotation[];
  showToolbar?: boolean;
  showFooter?: boolean;
  showAnnotationColors?: boolean;
  enableKeyboardNav?: boolean;
  customThemes?: EpubTheme[];
  highlightColor?: string;
  underlineColor?: string;
}
