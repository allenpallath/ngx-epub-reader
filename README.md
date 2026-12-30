# ngx-epub-reader

An SSR-safe Angular EPUB reader library wrapping [epub.js](https://github.com/futurepress/epub.js). Built for **Angular 18+** with standalone components, Signals, `afterNextRender()`, and an optional zero-dependency UI package styled with pure CSS custom properties and slot classes.

[![npm version](https://img.shields.io/npm/v/ngx-epub-reader.svg)](https://www.npmjs.com/package/ngx-epub-reader)
[![Live Demo](https://img.shields.io/badge/demo-live-brightgreen.svg)](https://allenpallath.github.io/ngx-epub-reader/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](projects/ngx-epub-reader/LICENSE)
[![Angular](https://img.shields.io/badge/Angular-18%2B-dd0031.svg)](https://angular.dev)

**[Try the Live Demo →](https://allenpallath.github.io/ngx-epub-reader/)**

---

## Features

- **Dual Entry Points**: Use the zero-CSS headless core (`ngx-epub-reader`) or the drop-in `<epub-reader>` UI (`ngx-epub-reader/ui`).
- **Full SSR Safety**: Guards browser execution with `isPlatformBrowser()`, dynamically imports `epubjs`, and initializes inside `afterNextRender()`.
- **Signal-Based State**: Read-only signals for loading state, active CFI, progress percentage, nested & flat TOC, active chapter, metadata, selections, and errors.
- **Reliable Theming & Typography**: Built-in **Light**, **Sepia**, and **Dark** themes plus custom theme registration, font family, font size (`50%`–`250%`), line height (`1.0`–`2.5`), and `ltr`/`rtl` direction. Uses a single managed `<style id="ngx-epub-active-theme">` per iframe so theme text colors update cleanly every time.
- **Highlights & Crisp Underlines**: Bottom-only SVG underlines via `marks-pane` (no 4-sided box), multi-paragraph text-node range accuracy, customizable default colors, auto-realignment on resize/reflow, and persistence events for rehydration on reopen.
- **Fast Search**: Full-book client-side search with cancellation, reactive `[searchQuery]` input, and zero-DOM-mutation highlighting via the native CSS Custom Highlight API (`CSS.highlights`).
- **Bookmarks & Instant Reopen**: Two-way `[(bookmarks)]` binding with add/remove events plus `locationsReady` / `cachedLocations` helpers for instant progress restoration.
- **Easy Styling**: Pure CSS custom properties (`--epub-*`) plus optional `[classes]` slot map (works seamlessly with Tailwind CSS, Bootstrap, or plain CSS — no `::ng-deep`).

---

## Packages

| Import Path | Contents | CSS Dependencies |
| :--- | :--- | :--- |
| **`ngx-epub-reader`** | Headless core: `<epub-viewer>`, services, `[epubPrev]`/`[epubNext]` directives, `provideNgxEpub()`, all TypeScript types | **None** |
| **`ngx-epub-reader/ui`** | Drop-in `<epub-reader>` component with Chapters, Bookmarks, Search, Appearance popover, Highlight/Underline bar, progress scrubber, and keyboard nav | Pure CSS variables (zero external frameworks) |

---

## Installation

```bash
npm install ngx-epub-reader epubjs jszip
```

> `epubjs` and `jszip` are declared as `peerDependencies` so your bundle stays small and version conflicts are avoided.

### Optional Global Config (`app.config.ts`)

```typescript
import { ApplicationConfig } from '@angular/core';
import { provideNgxEpub } from 'ngx-epub-reader';

export const appConfig: ApplicationConfig = {
  providers: [
    provideNgxEpub({
      defaultFlow: 'paginated',    // 'paginated' | 'scrolled' | 'scrolled-doc'
      defaultSpread: 'auto',       // 'auto' | 'none' | 'always'
      defaultDirection: 'ltr',     // 'ltr' | 'rtl'
      locationChars: 1024,         // lower = finer % granularity
      allowScriptedContent: false,
      requestHeaders: {},
      customThemes: [
        {
          name: 'midnight',
          styles: {
            body: { 'background-color': '#0b1120 !important', color: '#e2e8f0 !important' },
            'p, li, div, span': { color: '#e2e8f0 !important' },
          },
        },
      ],
    }),
  ],
};
```

---

## Quick Start

### Option A: Drop-in UI (`ngx-epub-reader/ui`)

```typescript
import { Component, signal, computed } from '@angular/core';
import { EpubReaderComponent } from 'ngx-epub-reader/ui';
import type {
  EpubSource,
  EpubThemeName,
  EpubBookmark,
  EpubAnnotation,
  EpubReaderConfig,
  EpubReaderClasses,
} from 'ngx-epub-reader';

@Component({
  selector: 'app-reader',
  standalone: true,
  imports: [EpubReaderComponent],
  template: `
    <epub-reader
      [src]="book()"
      [config]="readerConfig()"
      [classes]="readerClasses"
      [(theme)]="theme"
      [(fontSize)]="fontSize"
      [(fontFamily)]="fontFamily"
      [(lineHeight)]="lineHeight"
      [(highlightColor)]="highlightColor"
      [(underlineColor)]="underlineColor"
      [(bookmarks)]="bookmarks"
      (bookReady)="onBookReady($event)"
      (locationChanged)="onLocation($event)"
      (locationsReady)="saveLocations($event)"
      (annotationsChange)="saveAnnotations($event)"
      (bookmarkAdded)="onBookmarkAdded($event)"
      (bookmarkRemoved)="onBookmarkRemoved($event)"
    >
      <button epubToolbarEnd (click)="close()">Close</button>
    </epub-reader>
  `,
})
export class ReaderComponent {
  book = signal<EpubSource>('sample.epub');
  theme = signal<EpubThemeName>('light');
  fontSize = signal(100);
  fontFamily = signal('');
  lineHeight = signal<number | null>(null);
  highlightColor = signal('#fde047');
  underlineColor = signal('#dc2626');
  bookmarks = signal<EpubBookmark[]>([]);
  savedAnnotations = signal<EpubAnnotation[]>([]);

  readerConfig = computed<EpubReaderConfig>(() => ({
    flow: 'paginated',
    spread: 'auto',
    initialAnnotations: this.savedAnnotations(),
    cachedLocations: localStorage.getItem('book:locations'),
    showToolbar: true,
    showFooter: true,
    enableKeyboardNav: true,
  }));

  readerClasses: EpubReaderClasses = {
    toolbar: 'shadow-sm',
    footer: 'border-t',
  };
}
```

### Option B: Headless Core (`ngx-epub-reader`)

```typescript
import { Component, signal } from '@angular/core';
import {
  EpubViewerComponent,
  EpubNextDirective,
  EpubPrevDirective,
  type EpubViewerOptions,
} from 'ngx-epub-reader';

@Component({
  selector: 'app-custom-reader',
  standalone: true,
  imports: [EpubViewerComponent, EpubNextDirective, EpubPrevDirective],
  template: `
    <epub-viewer
      #reader
      [src]="book()"
      [options]="options"
      (locationChanged)="onLocation($event)"
      (annotationsChange)="saveAnnotations($event)"
    >
      <div epubLoading>Loading…</div>
      <div epubError>Could not open book.</div>
    </epub-viewer>

    <button [epubPrev]="reader">Previous</button>
    <span>{{ reader.core.progressPercentage() }}%</span>
    <button [epubNext]="reader">Next</button>
  `,
})
export class CustomReaderComponent {
  book = signal('https://example.com/book.epub');
  options: EpubViewerOptions = {
    flow: 'paginated',
    spread: 'auto',
    theme: 'sepia',
    fontSize: 110,
  };
}
```

---

## API Reference

See the full library documentation in [projects/ngx-epub-reader/README.md](projects/ngx-epub-reader/README.md) for all inputs, outputs, services, signals, CSS custom properties, and exported types.

### Exposed Events (Outputs)

| Output | Payload | Viewer | Reader | Description |
| :--- | :--- | :---: | :---: | :--- |
| `(locationChanged)` | `EpubLocation` | Yes | Yes | Full location object on every page turn |
| `(progressChange)` | `number` | Yes | Yes | Rounded `0`–`100` progress |
| `(activeChapterChange)` | `EpubTocItem \| null` | Yes | Yes | Current chapter item |
| `(bookReady)` | `EpubMetadata` | Yes | Yes | Book metadata & cover URL |
| `(tocLoaded)` | `EpubTocItem[]` | Yes | Yes | Nested TOC tree |
| `(loadingChange)` | `boolean` | Yes | Yes | Loading state transitions |
| `(loadError)` | `string` | Yes | Yes | Load or display error message |
| `(locationsReady)` | `string` | Yes | Yes | Cacheable locations JSON string |
| `(textSelected)` | `EpubSelectionEvent` | Yes | Yes | `{ cfiRange, text }` |
| `(annotationAdded)` | `EpubAnnotation` | Yes | Yes | Highlight or underline added |
| `(annotationRemoved)` | `EpubAnnotation` | Yes | Yes | Highlight or underline removed |
| `(annotationsChange)` | `EpubAnnotation[]` | Yes | Yes | Full persisted annotations list |
| `(annotationClicked)` | `EpubAnnotation` | Yes | Yes | User clicked an existing highlight/underline |
| `(searchResults)` | `EpubSearchResult[]` | Yes | Yes | Full-book search hits |
| `(bookmarkAdded)` | `EpubBookmark` | — | Yes | Bookmark added |
| `(bookmarkRemoved)` | `EpubBookmark` | — | Yes | Bookmark removed |
| `(keyPressed)` | `EpubKeyEvent` | Yes | — | Key event forwarded from iframe |
| `(contentClicked)` | `void` | Yes | — | Click/tap forwarded from iframe |

### Styling `ngx-epub-reader/ui`

```css
epub-reader {
  --epub-bg: #f3f4f6;
  --epub-surface: #ffffff;
  --epub-surface-elevated: #ffffff;
  --epub-fg: #16171a;
  --epub-fg-muted: #6b7280;
  --epub-border: rgba(22, 23, 26, 0.08);
  --epub-accent: #16171a;
  --epub-accent-fg: #e5f958;
  --epub-hover: #eef2d6;
  --epub-radius: 16px;
  --epub-font-sans: system-ui, -apple-system, sans-serif;
  --epub-toolbar-height: 58px;
  --epub-footer-height: 62px;
  --epub-sidebar-width: 310px;
}
```

---

## Workspace Development

```bash
# Install dependencies
npm install

# Build the library (core + /ui)
npm run build -- ngx-epub-reader --configuration production

# Run library unit tests
npm test -- ngx-epub-reader --watch=false

# Serve the interactive demo app
npm start

# Build the demo app for production
npm run build -- demo --configuration production
```

## Compatibility

- **Angular**: `>=18.0.0` (tested on Angular 21)
- **epub.js**: `^0.3.88`
- **jszip**: `^3.10.1`
- **SSR**: Full Node.js safety (`isPlatformBrowser` + `afterNextRender()` + dynamic `import('epubjs')`)

## License

MIT
