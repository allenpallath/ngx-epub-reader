import { Injectable, effect, inject, signal } from '@angular/core';
import type Contents from 'epubjs/types/contents';
import { EpubTheme, EpubThemeName, NGX_EPUB_CONFIG } from '../models/epub.models';
import { EpubCoreService } from './epub-core.service';

export const MIN_FONT_SIZE = 50;
export const MAX_FONT_SIZE = 250;
export const MIN_LINE_HEIGHT = 1.0;
export const MAX_LINE_HEIGHT = 2.5;

const ACTIVE_THEME_STYLE_ID = 'ngx-epub-active-theme';

export const BUILT_IN_THEMES: Record<string, EpubTheme> = {
  light: {
    name: 'light',
    styles: {
      body: {
        'background-color': '#ffffff !important',
        color: '#1a1a1a !important',
      },
      'p, li, div, span, blockquote, td, th, dt, dd': {
        color: '#1a1a1a !important',
      },
      a: { color: '#1d4ed8 !important' },
      'h1, h2, h3, h4, h5, h6': { color: '#111111 !important' },
    },
  },
  dark: {
    name: 'dark',
    styles: {
      body: {
        'background-color': '#18181b !important',
        color: '#e4e4e7 !important',
      },
      'p, li, div, span, blockquote, td, th, dt, dd': {
        color: '#e4e4e7 !important',
      },
      a: { color: '#60a5fa !important' },
      'h1, h2, h3, h4, h5, h6': { color: '#fafafa !important' },
    },
  },
  sepia: {
    name: 'sepia',
    styles: {
      body: {
        'background-color': '#f5efe0 !important',
        color: '#433422 !important',
      },
      'p, li, div, span, blockquote, td, th, dt, dd': {
        color: '#433422 !important',
      },
      a: { color: '#8b4513 !important' },
      'h1, h2, h3, h4, h5, h6': { color: '#2f2214 !important' },
    },
  },
};

function serializeThemeCss(theme: EpubTheme): string {
  return Object.entries(theme.styles)
    .map(([selector, rules]) => {
      const decls = Object.entries(rules)
        .map(([prop, val]) => `${prop}: ${val};`)
        .join(' ');
      return `${selector} { ${decls} }`;
    })
    .join('\n');
}

@Injectable()
export class EpubThemeService {
  private readonly core = inject(EpubCoreService);
  private readonly config = inject(NGX_EPUB_CONFIG, { optional: true });
  private readonly customThemes = new Map<string, EpubTheme>();
  private registeredRenditionVersion = 0;

  private readonly _currentTheme = signal<EpubThemeName>('light');
  private readonly _fontSize = signal(100);
  private readonly _fontFamily = signal('');
  private readonly _lineHeight = signal<number | null>(null);
  private readonly _registeredCustomThemes = signal<EpubTheme[]>([]);

  readonly currentTheme = this._currentTheme.asReadonly();
  readonly fontSize = this._fontSize.asReadonly();
  readonly fontFamily = this._fontFamily.asReadonly();
  readonly lineHeight = this._lineHeight.asReadonly();
  readonly registeredCustomThemes = this._registeredCustomThemes.asReadonly();

  constructor() {
    if (this.config?.customThemes?.length) {
      this.registerThemes(this.config.customThemes);
    }

    effect(() => {
      const version = this.core.renditionVersion();
      if (version > 0) {
        this.registerContentHook(version);
        this.applyAllToRendition();
      }
    });
  }

  registerTheme(theme: EpubTheme): void {
    this.customThemes.set(theme.name, theme);
    this._registeredCustomThemes.set(Array.from(this.customThemes.values()));
    if (this._currentTheme() === theme.name) {
      this.applyActiveThemeToContents();
    }
  }

  registerThemes(themes: EpubTheme[]): void {
    if (themes.length === 0) return;
    let shouldReapply = false;
    const current = this._currentTheme();
    for (const theme of themes) {
      this.customThemes.set(theme.name, theme);
      if (theme.name === current) {
        shouldReapply = true;
      }
    }
    this._registeredCustomThemes.set(Array.from(this.customThemes.values()));
    if (shouldReapply) {
      this.applyActiveThemeToContents();
    }
  }

  setTheme(name: EpubThemeName): void {
    this._currentTheme.set(name);
    this.applyActiveThemeToContents();
  }

  toggleDarkMode(): void {
    this.setTheme(this._currentTheme() === 'dark' ? 'light' : 'dark');
  }

  setFontSize(percent: number): void {
    const clamped = Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.round(percent)));
    this._fontSize.set(clamped);
    const rendition = this.core.getRendition();
    if (rendition) {
      rendition.themes.fontSize(`${clamped}%`);
      this.core.notifyLayoutChanged();
    }
  }

  increaseFontSize(step = 10): void {
    this.setFontSize(this._fontSize() + step);
  }

  decreaseFontSize(step = 10): void {
    this.setFontSize(this._fontSize() - step);
  }

  setFontFamily(family: string): void {
    this._fontFamily.set(family);
    const rendition = this.core.getRendition();
    if (rendition) {
      if (family) {
        rendition.themes.font(family);
      } else {
        rendition.themes.override('font-family', '');
      }
      this.core.notifyLayoutChanged();
    }
  }

  resetFontFamily(): void {
    this.setFontFamily('');
  }

  setLineHeight(value: number | null): void {
    if (value === null) {
      this._lineHeight.set(null);
      const rendition = this.core.getRendition();
      if (rendition) {
        rendition.themes.override('line-height', '');
        this.core.notifyLayoutChanged();
      }
      return;
    }

    const clamped = Math.min(MAX_LINE_HEIGHT, Math.max(MIN_LINE_HEIGHT, Number(value.toFixed(2))));
    this._lineHeight.set(clamped);
    const rendition = this.core.getRendition();
    if (rendition) {
      rendition.themes.override('line-height', String(clamped));
      this.core.notifyLayoutChanged();
    }
  }

  private getActiveTheme(): EpubTheme {
    const name = this._currentTheme();
    return this.customThemes.get(name) ?? BUILT_IN_THEMES[name] ?? BUILT_IN_THEMES['light'];
  }

  private registerContentHook(version: number): void {
    const rendition = this.core.getRendition();
    if (!rendition || this.registeredRenditionVersion === version) return;
    this.registeredRenditionVersion = version;
    rendition.hooks.content.register((contents: Contents) => {
      this.injectThemeIntoDocument(contents.document, this.getActiveTheme());
    });
  }

  private applyAllToRendition(): void {
    const rendition = this.core.getRendition();
    if (!rendition) return;

    this.applyActiveThemeToContents();
    rendition.themes.fontSize(`${this._fontSize()}%`);
    const family = this._fontFamily();
    if (family) {
      rendition.themes.font(family);
    }
    const lh = this._lineHeight();
    if (lh !== null) {
      rendition.themes.override('line-height', String(lh));
    }
  }

  /**
   * Uses a SINGLE <style id="ngx-epub-active-theme"> tag per iframe instead of epub.js's
   * stacked per-theme stylesheets, so switching light <-> sepia <-> dark works every time.
   */
  private applyActiveThemeToContents(): void {
    const rendition = this.core.getRendition();
    if (!rendition) return;

    const theme = this.getActiveTheme();
    const rawContents = rendition.getContents() as unknown;
    const contentsList = Array.isArray(rawContents) ? rawContents : rawContents ? [rawContents] : [];

    for (const contents of contentsList) {
      const doc = (contents as Contents | null)?.document;
      if (doc) {
        this.injectThemeIntoDocument(doc, theme);
      }
    }
  }

  /** Exposed internally via tests to verify single-tag replacement behavior. */
  injectThemeIntoDocument(doc: Document, theme: EpubTheme): void {
    const head = doc.head ?? doc.documentElement;
    if (!head) return;

    let styleEl = doc.getElementById(ACTIVE_THEME_STYLE_ID) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = doc.createElement('style');
      styleEl.id = ACTIVE_THEME_STYLE_ID;
      styleEl.setAttribute('data-ngx-epub-theme', theme.name);
      head.appendChild(styleEl);
    } else {
      styleEl.setAttribute('data-ngx-epub-theme', theme.name);
      // Keep the active theme stylesheet last in <head> so it always wins specificity ties.
      head.appendChild(styleEl);
    }

    styleEl.textContent = serializeThemeCss(theme);
  }
}
