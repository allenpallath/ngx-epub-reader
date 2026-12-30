import { Provider } from '@angular/core';
import { EpubConfig, NGX_EPUB_CONFIG } from './epub.models';

/**
 * Registers default configuration for `ngx-epub-reader` at the application or route level.
 * Any omitted field falls back to its built-in default.
 */
export function provideNgxEpub(config?: Partial<EpubConfig>): Provider[] {
  const defaultConfig: EpubConfig = {
    defaultFlow: 'paginated',
    defaultSpread: 'auto',
    locationChars: 1024,
    allowScriptedContent: false,
  };
  return [
    { provide: NGX_EPUB_CONFIG, useValue: { ...defaultConfig, ...config } },
  ];
}
