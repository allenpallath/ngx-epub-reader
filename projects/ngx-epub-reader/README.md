# ngx-epub-reader

SSR-safe Angular EPUB reader library wrapping [epub.js](https://github.com/futurepress/epub.js). Built with Angular 18+ standalone components, signal-based reactive state, `afterNextRender()`, and an optional zero-dependency UI package styled with pure CSS custom properties.

## Packages

- **`ngx-epub-reader`** — Headless core (lifecycle, SSR safety, read-only signals, directives, services). Zero CSS dependencies.
- **`ngx-epub-reader/ui`** — Ready-to-use `<epub-reader>` component with Chapters, Bookmarks, Full-book Search, Appearance settings (Light / Sepia / Dark, font family, font size, line height), progress scrubber, and keyboard navigation.

## Installation

```bash
npm install ngx-epub-reader epubjs jszip
```

`epubjs` and `jszip` are marked as `peerDependencies` to keep your bundle tiny and avoid version conflicts.

## Quick Start

### Option A: Drop-in UI (`ngx-epub-reader/ui`)

```typescript
import { Component, signal } from '@angular/core';
import { EpubReaderComponent } from 'ngx-epub-reader/ui';
import type { EpubSource, EpubThemeName, EpubBookmark } from 'ngx-epub-reader';

@Component({
  selector: 'app-reader',
  standalone: true,
  imports: [EpubReaderComponent],
  template: `
    <epub-reader
      [src]="book()"
      [(theme)]="theme"
      [(fontSize)]="fontSize"
      [(bookmarks)]="bookmarks"
    />
  `,
})
export class ReaderComponent {
  book = signal<EpubSource>('sample.epub');
  theme = signal<EpubThemeName>('light');
  fontSize = signal(100);
  bookmarks = signal<EpubBookmark[]>([]);
}
```

Customize with CSS custom properties:

```css
epub-reader {
  --epub-bg: #f8f9fb;
  --epub-surface: #ffffff;
  --epub-fg: #18181b;
  --epub-fg-muted: #64748b;
  --epub-border: #e5e7eb;
  --epub-accent: #2563eb;
  --epub-toolbar-height: 52px;
  --epub-footer-height: 56px;
  --epub-sidebar-width: 300px;
}
```

### Option B: Headless Core (`ngx-epub-reader`)

```typescript
import { Component, signal } from '@angular/core';
import {
  EpubViewerComponent,
  EpubNextDirective,
  EpubPrevDirective,
} from 'ngx-epub-reader';

@Component({
  selector: 'app-reader',
  standalone: true,
  imports: [EpubViewerComponent, EpubNextDirective, EpubPrevDirective],
  template: `
    <epub-viewer #reader [src]="book()" [theme]="'sepia'" [fontSize]="110">
      <div epubLoading>Loading...</div>
      <div epubError>Failed to load book</div>
    </epub-viewer>

    <button [epubPrev]="reader">Previous</button>
    <span>{{ reader.core.progressPercentage() }}%</span>
    <button [epubNext]="reader">Next</button>
  `,
})
export class ReaderComponent {
  book = signal('https://example.com/book.epub');
}
```

## Reactive Signals (`EpubCoreService`)

| Signal | Type | Description |
| :--- | :--- | :--- |
| `isLoaded()` | `Signal<boolean>` | `true` once the first page is rendered |
| `isLoading()` | `Signal<boolean>` | `true` while loading/parsing |
| `currentLocation()` | `Signal<string \| null>` | Active CFI string |
| `progressPercentage()` | `Signal<number>` | `0`–`100` rounded progress |
| `activeChapter()` | `Signal<EpubTocItem \| null>` | Currently displayed TOC chapter |
| `toc()` | `Signal<EpubTocItem[]>` | Clean nested TOC tree (no duplicates) |
| `flatToc()` | `Signal<EpubTocItem[]>` | Flat reading-order TOC with `level` |
| `metadata()` | `Signal<EpubMetadata \| null>` | Title, author, cover URL, language, etc. |
| `error()` | `Signal<string \| null>` | Load or display error message |

## Compatibility

- Angular 18+
- epub.js `^0.3.88`
- jszip `^3.10.1`
- Full SSR support (`isPlatformBrowser` + `afterNextRender()` + dynamic `import('epubjs')`)

## License

MIT
