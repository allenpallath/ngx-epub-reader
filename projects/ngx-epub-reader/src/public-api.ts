// Models
export type {
  EpubSource,
  EpubConfig,
  EpubFlowMode,
  EpubSpreadMode,
  EpubDirection,
  EpubMetadata,
  EpubLocation,
  EpubTocItem,
  EpubSearchResult,
  EpubBookmark,
  EpubTheme,
  EpubThemeName,
  EpubAnnotation,
  EpubAnnotationType,
  EpubSelectionEvent,
  EpubKeyEvent,
  EpubViewerOptions,
  EpubReaderConfig,
  EpubReaderClasses,
} from './lib/models/epub.models';
export { NGX_EPUB_CONFIG } from './lib/models/epub.models';
export { provideNgxEpub } from './lib/models/epub-config';

// Services
export { EpubCoreService } from './lib/services/epub-core.service';
export { EpubNavigationService } from './lib/services/epub-navigation.service';
export {
  EpubThemeService,
  BUILT_IN_THEMES,
  MIN_FONT_SIZE,
  MAX_FONT_SIZE,
  MIN_LINE_HEIGHT,
  MAX_LINE_HEIGHT,
} from './lib/services/epub-theme.service';
export { EpubAnnotationService } from './lib/services/epub-annotation.service';
export type {
  EpubHighlightOptions,
  EpubUnderlineOptions,
  EpubAnnotationChangeEvent,
} from './lib/services/epub-annotation.service';
export { EpubSearchService } from './lib/services/epub-search.service';

// Components
export { EpubViewerComponent } from './lib/components/epub-viewer/epub-viewer.component';

// Directives
export { EpubNextDirective } from './lib/directives/epub-next.directive';
export { EpubPrevDirective } from './lib/directives/epub-prev.directive';
