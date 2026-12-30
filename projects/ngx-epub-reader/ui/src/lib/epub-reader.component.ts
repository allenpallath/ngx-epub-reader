import {
  Component,
  ChangeDetectionStrategy,
  computed,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  EpubViewerComponent,
  EpubNextDirective,
  EpubPrevDirective,
  type EpubSource,
  type EpubFlowMode,
  type EpubSpreadMode,
  type EpubDirection,
  type EpubMetadata,
  type EpubLocation,
  type EpubTocItem,
  type EpubTheme,
  type EpubThemeName,
  type EpubBookmark,
  type EpubSearchResult,
  type EpubSelectionEvent,
  type EpubKeyEvent,
  type EpubAnnotation,
  type EpubAnnotationType,
  type EpubReaderConfig,
  type EpubReaderClasses,
} from 'ngx-epub-reader';

export type EpubReaderTab = 'chapters' | 'bookmarks' | 'search';

@Component({
  selector: 'epub-reader',
  standalone: true,
  imports: [EpubViewerComponent, EpubNextDirective, EpubPrevDirective],
  host: {
    '[attr.data-theme]': 'theme()',
    '(document:keydown)': 'onDocumentKeydown($event)',
  },
  template: `
    <div class="epub-ui-shell" [class]="classes().root || ''">
      @if (effectiveShowToolbar()) {
        <header class="epub-ui-toolbar" [class]="classes().toolbar || ''">
          <div class="epub-ui-toolbar-left">
            <button
              type="button"
              class="epub-ui-icon-btn"
              [class.is-active]="sidebarOpen()"
              (click)="toggleSidebar()"
              aria-label="Toggle sidebar"
              title="Chapters, Bookmarks & Search"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>

            <button
              type="button"
              class="epub-ui-icon-btn"
              [class.is-active]="sidebarOpen() && activeTab() === 'search'"
              (click)="openTab('search')"
              aria-label="Search book"
              title="Search in book"
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            </button>

            <div class="epub-ui-title-group">
              <span class="epub-ui-book-title">{{ bookTitle() || 'Reader' }}</span>
              @if (activeChapterLabel(); as chapter) {
                <span class="epub-ui-chapter-subtitle">{{ chapter }}</span>
              }
            </div>
          </div>

          <div class="epub-ui-toolbar-right">
            <button
              type="button"
              class="epub-ui-icon-btn"
              [class.is-bookmarked]="isCurrentPageBookmarked()"
              [disabled]="!currentCfi()"
              (click)="toggleBookmark()"
              [attr.aria-label]="isCurrentPageBookmarked() ? 'Remove bookmark' : 'Bookmark this page'"
              [title]="isCurrentPageBookmarked() ? 'Remove bookmark' : 'Bookmark this page'"
            >
              @if (isCurrentPageBookmarked()) {
                <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                </svg>
              } @else {
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                </svg>
              }
            </button>

            <div class="epub-ui-popover-anchor">
              <button
                type="button"
                class="epub-ui-icon-btn"
                [class.is-active]="settingsOpen()"
                (click)="settingsOpen.set(!settingsOpen())"
                aria-label="Appearance settings"
                title="Theme & typography"
              >
                <span class="epub-ui-aa">Aa</span>
              </button>

              @if (settingsOpen()) {
                <div class="epub-ui-popover" role="dialog" aria-label="Reading settings">
                  <div class="epub-ui-setting-row">
                    <span class="epub-ui-setting-label">Theme</span>
                    <div class="epub-ui-theme-swatches">
                      <button
                        type="button"
                        class="epub-ui-swatch epub-ui-swatch-light"
                        [class.is-selected]="theme() === 'light'"
                        (click)="setTheme('light')"
                        title="Light"
                      >Light</button>
                      <button
                        type="button"
                        class="epub-ui-swatch epub-ui-swatch-sepia"
                        [class.is-selected]="theme() === 'sepia'"
                        (click)="setTheme('sepia')"
                        title="Sepia"
                      >Sepia</button>
                      <button
                        type="button"
                        class="epub-ui-swatch epub-ui-swatch-dark"
                        [class.is-selected]="theme() === 'dark'"
                        (click)="setTheme('dark')"
                        title="Dark"
                      >Dark</button>
                      @for (ct of effectiveCustomThemes(); track ct.name) {
                        <button
                          type="button"
                          class="epub-ui-swatch"
                          [class.is-selected]="theme() === ct.name"
                          [style.background]="getThemeColor(ct, 'background-color', '#ffffff')"
                          [style.color]="getThemeColor(ct, 'color', '#18181b')"
                          (click)="setTheme(ct.name)"
                          [title]="ct.name"
                        >{{ ct.name }}</button>
                      }
                    </div>
                  </div>

                  <div class="epub-ui-setting-row">
                    <span class="epub-ui-setting-label">Font Size</span>
                    <div class="epub-ui-stepper">
                      <button type="button" (click)="changeFontSize(-10)" aria-label="Decrease font size">A-</button>
                      <span class="epub-ui-stepper-val">{{ fontSize() }}%</span>
                      <button type="button" (click)="changeFontSize(10)" aria-label="Increase font size">A+</button>
                    </div>
                  </div>

                  <div class="epub-ui-setting-row">
                    <span class="epub-ui-setting-label">Font</span>
                    <select
                      class="epub-ui-select"
                      [value]="fontFamily()"
                      (change)="onFontFamilySelect($event)"
                      aria-label="Font family"
                    >
                      <option value="">Publisher Default</option>
                      <option value="Georgia, serif">Georgia (Serif)</option>
                      <option value="'Palatino Linotype', Palatino, serif">Palatino</option>
                      <option value="system-ui, -apple-system, sans-serif">System Sans</option>
                      <option value="'Courier New', monospace">Monospace</option>
                    </select>
                  </div>

                  <div class="epub-ui-setting-row">
                    <span class="epub-ui-setting-label">Line Height</span>
                    <select
                      class="epub-ui-select"
                      [value]="lineHeight() ?? ''"
                      (change)="onLineHeightSelect($event)"
                      aria-label="Line height"
                    >
                      <option value="">Default</option>
                      <option value="1.3">Compact (1.3)</option>
                      <option value="1.5">Normal (1.5)</option>
                      <option value="1.75">Relaxed (1.75)</option>
                      <option value="2.0">Loose (2.0)</option>
                    </select>
                  </div>

                  @if (effectiveShowAnnotationColors()) {
                    <div class="epub-ui-setting-row">
                      <span class="epub-ui-setting-label">Highlight</span>
                      <label class="epub-ui-color-control">
                        <input
                          type="color"
                          class="epub-ui-color-input"
                          [value]="highlightColor()"
                          (input)="onHighlightColorChange($event)"
                          aria-label="Highlight color"
                        />
                        <span class="epub-ui-color-hex">{{ highlightColor() }}</span>
                      </label>
                    </div>

                    <div class="epub-ui-setting-row">
                      <span class="epub-ui-setting-label">Underline</span>
                      <label class="epub-ui-color-control">
                        <input
                          type="color"
                          class="epub-ui-color-input"
                          [value]="underlineColor()"
                          (input)="onUnderlineColorChange($event)"
                          aria-label="Underline color"
                        />
                        <span class="epub-ui-color-hex">{{ underlineColor() }}</span>
                      </label>
                    </div>
                  }
                </div>
              }
            </div>

            <ng-content select="[epubToolbarEnd]" />
          </div>
        </header>
      }

      @if (hasSelection()) {
        <div class="epub-ui-selection-bar" role="toolbar" aria-label="Text selection actions">
          <button
            type="button"
            class="epub-ui-pill-btn epub-ui-pill-highlight"
            [style.background]="highlightColor() + '66'"
            (click)="addHighlight()"
          >
            Highlight
          </button>
          <button
            type="button"
            class="epub-ui-pill-btn epub-ui-pill-underline"
            [style.text-decoration-color]="underlineColor()"
            (click)="addUnderline()"
          >
            Underline
          </button>
          <button type="button" class="epub-ui-pill-btn" (click)="clearSelection()" aria-label="Dismiss selection actions">
            ✕
          </button>
        </div>
      }

      <div class="epub-ui-body">
        @if (sidebarOpen()) {
          <aside class="epub-ui-sidebar" [class]="classes().sidebar || ''" aria-label="Book navigation">
            <div class="epub-ui-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                [attr.aria-selected]="activeTab() === 'chapters'"
                [class.is-active]="activeTab() === 'chapters'"
                (click)="activeTab.set('chapters')"
              >Chapters</button>
              <button
                type="button"
                role="tab"
                [attr.aria-selected]="activeTab() === 'bookmarks'"
                [class.is-active]="activeTab() === 'bookmarks'"
                (click)="activeTab.set('bookmarks')"
              >Bookmarks ({{ bookmarks().length }})</button>
              <button
                type="button"
                role="tab"
                [attr.aria-selected]="activeTab() === 'search'"
                [class.is-active]="activeTab() === 'search'"
                (click)="activeTab.set('search')"
              >Search</button>
            </div>

            <div class="epub-ui-sidebar-content">
              @if (activeTab() === 'chapters') {
                @if (flatToc().length === 0) {
                  <p class="epub-ui-empty">No table of contents available.</p>
                } @else {
                  <ul class="epub-ui-list">
                    @for (item of flatToc(); track item.id || item.href) {
                      <li>
                        <button
                          type="button"
                          class="epub-ui-list-btn"
                          [class.is-active]="activeChapter()?.href === item.href"
                          [style.padding-left.rem]="0.9 + item.level * 0.9"
                          (click)="selectChapter(item)"
                        >
                          {{ item.label }}
                        </button>
                      </li>
                    }
                  </ul>
                }
              }

              @if (activeTab() === 'bookmarks') {
                <div class="epub-ui-bookmark-action">
                  <button
                    type="button"
                    class="epub-ui-primary-btn"
                    [disabled]="!currentCfi()"
                    (click)="toggleBookmark()"
                  >
                    {{ isCurrentPageBookmarked() ? 'Remove Current Bookmark' : '+ Bookmark Current Page' }}
                  </button>
                </div>

                @if (bookmarks().length === 0) {
                  <p class="epub-ui-empty">No bookmarks yet. Tap the bookmark icon to save your spot.</p>
                } @else {
                  <ul class="epub-ui-list">
                    @for (bm of bookmarks(); track bm.id) {
                      <li class="epub-ui-bookmark-row">
                        <button type="button" class="epub-ui-list-btn" (click)="goToBookmark(bm)">
                          <span class="epub-ui-bm-label">{{ bm.label }}</span>
                          <span class="epub-ui-bm-meta">{{ bm.percentage }}%</span>
                        </button>
                        <button
                          type="button"
                          class="epub-ui-delete-btn"
                          (click)="removeBookmark(bm.id)"
                          aria-label="Delete bookmark"
                          title="Delete bookmark"
                        >✕</button>
                      </li>
                    }
                  </ul>
                }
              }

              @if (activeTab() === 'search') {
                <form class="epub-ui-search-form" (submit)="runSearch($event)">
                  <input
                    type="search"
                    class="epub-ui-search-input"
                    placeholder="Search in book..."
                    [value]="searchQuery()"
                    (input)="onSearchInput($event)"
                    aria-label="Search query"
                  />
                  <button type="submit" class="epub-ui-search-submit" [disabled]="isSearching()">
                    {{ isSearching() ? '...' : 'Go' }}
                  </button>
                </form>

                @if (isSearching()) {
                  <p class="epub-ui-empty">Searching...</p>
                } @else if (searchQuery() && searchResults().length === 0) {
                  <p class="epub-ui-empty">No matches found.</p>
                } @else {
                  @if (searchResults().length > 0) {
                    <div class="epub-ui-search-meta">
                      <span>{{ searchResults().length }} match{{ searchResults().length === 1 ? '' : 'es' }}</span>
                      <button type="button" class="epub-ui-link-btn" (click)="clearSearch()">Clear</button>
                    </div>
                  }
                  <ul class="epub-ui-list">
                    @for (hit of searchResults(); track hit.cfi) {
                      <li>
                        <button
                          type="button"
                          class="epub-ui-search-hit"
                          [class.is-active]="activeSearchCfi() === hit.cfi"
                          (click)="goToSearchResult(hit)"
                        >
                          <span class="epub-ui-hit-chapter">{{ hit.sectionLabel }}</span>
                          <span class="epub-ui-hit-excerpt">{{ hit.excerpt }}</span>
                        </button>
                      </li>
                    }
                  </ul>
                }
              }
            </div>
          </aside>
        }

        <main class="epub-ui-stage" [class]="classes().stage || ''" (click)="onStageClick()">
          <div class="epub-ui-viewer-frame" [class]="classes().viewerFrame || ''">
            <epub-viewer
              #viewer
              [src]="src()"
              [options]="viewerOptions()"
              [theme]="theme()"
              [fontSize]="fontSize()"
              [fontFamily]="fontFamily()"
              [lineHeight]="lineHeight()"
              [highlightColor]="highlightColor()"
              [underlineColor]="underlineColor()"
              [searchQuery]="searchQueryInput()"
              (searchResults)="onExternalSearchResults($event)"
              (locationChanged)="onLocationChanged($event)"
              (progressChange)="progressChange.emit($event)"
              (activeChapterChange)="activeChapterChange.emit($event)"
              (loadingChange)="loadingChange.emit($event)"
              (locationsReady)="onViewerLocationsReady($event)"
              (annotationClicked)="annotationClicked.emit($event)"
              (bookReady)="onBookReady($event)"
              (tocLoaded)="tocLoaded.emit($event)"
              (loadError)="onLoadError($event)"
              (textSelected)="onTextSelected($event)"
              (keyPressed)="onIframeKeyPressed($event)"
              (contentClicked)="settingsOpen.set(false)"
              (annotationAdded)="onAnnotationAdded($event)"
              (annotationRemoved)="onAnnotationRemoved($event)"
              (annotationsChange)="onAnnotationsChange($event)"
            >
              <div epubLoading class="epub-ui-state">
                <ng-content select="[epubLoading]">
                  <div class="epub-ui-spinner"></div>
                  <p>Opening book…</p>
                </ng-content>
              </div>
              <div epubError class="epub-ui-state epub-ui-error">
                <ng-content select="[epubError]">
                  <p>{{ errorMessage() || 'Could not load this EPUB file.' }}</p>
                </ng-content>
              </div>
            </epub-viewer>
          </div>
        </main>
      </div>

      @if (effectiveShowFooter()) {
        <footer class="epub-ui-footer" [class]="classes().footer || ''">
          <button type="button" class="epub-ui-nav-btn" [class]="classes().navButton || ''" [epubPrev]="viewer" aria-label="Previous page">
            ← Prev
          </button>

          <div class="epub-ui-progress-wrap">
            <input
              type="range"
              class="epub-ui-scrubber"
              min="0"
              max="100"
              step="1"
              [value]="progressPercentage()"
              [disabled]="!hasLocations()"
              (change)="onScrub($event)"
              aria-label="Reading progress"
            />
            <div class="epub-ui-progress-labels">
              <span>{{ progressPercentage() }}%</span>
              @if (pageIndicator(); as pages) {
                <span>{{ pages }}</span>
              }
            </div>
          </div>

          <button type="button" class="epub-ui-nav-btn" [class]="classes().navButton || ''" [epubNext]="viewer" aria-label="Next page">
            Next →
          </button>
        </footer>
      }
    </div>
  `,
  styles: `
    :host {
      --epub-bg: #f8f9fb;
      --epub-surface: #ffffff;
      --epub-surface-elevated: #ffffff;
      --epub-fg: #18181b;
      --epub-fg-muted: #64748b;
      --epub-border: #e5e7eb;
      --epub-accent: #2563eb;
      --epub-accent-fg: #ffffff;
      --epub-hover: #f1f5f9;
      --epub-radius: 8px;
      --epub-font-sans: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Inter, sans-serif;
      --epub-toolbar-height: 52px;
      --epub-footer-height: 56px;
      --epub-sidebar-width: 300px;

      display: block;
      width: 100%;
      height: 100%;
      font-family: var(--epub-font-sans);
      color: var(--epub-fg);
      background: var(--epub-bg);
    }

    :host([data-theme='sepia']) {
      --epub-bg: #efe6d1;
      --epub-surface: #f5efe0;
      --epub-surface-elevated: #faf5e8;
      --epub-fg: #433422;
      --epub-fg-muted: #7c664a;
      --epub-border: #ddd0b3;
      --epub-accent: #9a5b25;
      --epub-accent-fg: #fffaf0;
      --epub-hover: #e7dbc0;
    }

    :host([data-theme='dark']) {
      --epub-bg: #0f0f12;
      --epub-surface: #18181b;
      --epub-surface-elevated: #222227;
      --epub-fg: #e4e4e7;
      --epub-fg-muted: #9ca3af;
      --epub-border: #2c2c34;
      --epub-accent: #60a5fa;
      --epub-accent-fg: #0b1120;
      --epub-hover: #27272f;
    }

    *, *::before, *::after {
      box-sizing: border-box;
    }

    .epub-ui-shell {
      display: flex;
      flex-direction: column;
      height: 100%;
      width: 100%;
      position: relative;
      background: var(--epub-bg);
      color: var(--epub-fg);
      transition: background 0.2s ease, color 0.2s ease;
    }

    /* Toolbar */
    .epub-ui-toolbar {
      height: var(--epub-toolbar-height);
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 0 0.875rem;
      background: var(--epub-surface);
      border-bottom: 1px solid var(--epub-border);
      z-index: 20;
    }

    .epub-ui-toolbar-left,
    .epub-ui-toolbar-right {
      display: flex;
      align-items: center;
      gap: 0.375rem;
      min-width: 0;
    }

    .epub-ui-title-group {
      display: flex;
      flex-direction: column;
      min-width: 0;
      margin-left: 0.35rem;
    }

    .epub-ui-book-title {
      font-size: 0.875rem;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      line-height: 1.25;
    }

    .epub-ui-chapter-subtitle {
      font-size: 0.72rem;
      color: var(--epub-fg-muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      line-height: 1.2;
    }

    .epub-ui-icon-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 34px;
      height: 34px;
      padding: 0 0.45rem;
      border: 1px solid transparent;
      border-radius: var(--epub-radius);
      background: transparent;
      color: var(--epub-fg);
      cursor: pointer;
      transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
    }

    .epub-ui-icon-btn:hover:not(:disabled) {
      background: var(--epub-hover);
    }

    .epub-ui-icon-btn:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }

    .epub-ui-icon-btn.is-active {
      background: var(--epub-hover);
      border-color: var(--epub-border);
      color: var(--epub-accent);
    }

    .epub-ui-icon-btn.is-bookmarked {
      color: var(--epub-accent);
    }

    .epub-ui-aa {
      font-family: Georgia, serif;
      font-size: 0.95rem;
      font-weight: 600;
    }

    /* Appearance popover */
    .epub-ui-popover-anchor {
      position: relative;
    }

    .epub-ui-popover {
      position: absolute;
      top: calc(100% + 8px);
      right: 0;
      width: 270px;
      padding: 0.9rem;
      background: var(--epub-surface-elevated);
      border: 1px solid var(--epub-border);
      border-radius: calc(var(--epub-radius) + 4px);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.14);
      display: flex;
      flex-direction: column;
      gap: 0.85rem;
      z-index: 40;
    }

    .epub-ui-setting-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
    }

    .epub-ui-setting-label {
      font-size: 0.78rem;
      font-weight: 500;
      color: var(--epub-fg-muted);
    }

    .epub-ui-theme-swatches {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 0.35rem;
    }

    .epub-ui-swatch {
      padding: 0.3rem 0.55rem;
      border-radius: 6px;
      border: 1px solid var(--epub-border);
      font-size: 0.72rem;
      font-weight: 500;
      cursor: pointer;
    }

    .epub-ui-swatch-light {
      background: #ffffff;
      color: #18181b;
    }

    .epub-ui-swatch-sepia {
      background: #f5efe0;
      color: #433422;
    }

    .epub-ui-swatch-dark {
      background: #18181b;
      color: #e4e4e7;
    }

    .epub-ui-swatch.is-selected {
      outline: 2px solid var(--epub-accent);
      outline-offset: 1px;
    }

    .epub-ui-stepper {
      display: inline-flex;
      align-items: center;
      border: 1px solid var(--epub-border);
      border-radius: 6px;
      overflow: hidden;
    }

    .epub-ui-stepper button {
      border: none;
      background: transparent;
      color: var(--epub-fg);
      padding: 0.28rem 0.6rem;
      font-size: 0.78rem;
      font-weight: 600;
      cursor: pointer;
    }

    .epub-ui-stepper button:hover {
      background: var(--epub-hover);
    }

    .epub-ui-stepper-val {
      font-size: 0.75rem;
      min-width: 44px;
      text-align: center;
      color: var(--epub-fg-muted);
      border-left: 1px solid var(--epub-border);
      border-right: 1px solid var(--epub-border);
      padding: 0.28rem 0;
    }

    .epub-ui-select {
      font-size: 0.78rem;
      padding: 0.3rem 0.45rem;
      border-radius: 6px;
      border: 1px solid var(--epub-border);
      background: var(--epub-surface);
      color: var(--epub-fg);
      max-width: 150px;
    }

    .epub-ui-color-control {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      cursor: pointer;
    }

    .epub-ui-color-input {
      width: 26px;
      height: 26px;
      padding: 0;
      border: 1px solid var(--epub-border);
      border-radius: 6px;
      background: transparent;
      cursor: pointer;
    }

    .epub-ui-color-hex {
      font-size: 0.74rem;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      color: var(--epub-fg-muted);
      text-transform: lowercase;
    }

    /* Selection bar */
    .epub-ui-selection-bar {
      position: absolute;
      top: calc(var(--epub-toolbar-height) + 10px);
      left: 50%;
      transform: translateX(-50%);
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      padding: 0.35rem;
      background: var(--epub-surface-elevated);
      border: 1px solid var(--epub-border);
      border-radius: 999px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.14);
      z-index: 30;
    }

    .epub-ui-pill-btn {
      border: none;
      border-radius: 999px;
      padding: 0.3rem 0.75rem;
      font-size: 0.78rem;
      font-weight: 500;
      cursor: pointer;
      background: transparent;
      color: var(--epub-fg);
    }

    .epub-ui-pill-btn:hover {
      background: var(--epub-hover);
    }

    .epub-ui-pill-highlight {
      background: rgba(253, 224, 71, 0.45);
      color: #422006;
    }

    .epub-ui-pill-underline {
      text-decoration: underline;
      text-decoration-color: #dc2626;
      text-decoration-thickness: 2px;
      text-underline-offset: 3px;
    }

    /* Body & Sidebar */
    .epub-ui-body {
      flex: 1;
      display: flex;
      min-height: 0;
      overflow: hidden;
      position: relative;
    }

    .epub-ui-sidebar {
      width: var(--epub-sidebar-width);
      flex-shrink: 0;
      display: flex;
      flex-direction: column;
      background: var(--epub-surface);
      border-right: 1px solid var(--epub-border);
      z-index: 15;
    }

    .epub-ui-tabs {
      display: flex;
      border-bottom: 1px solid var(--epub-border);
      flex-shrink: 0;
    }

    .epub-ui-tabs button {
      flex: 1;
      border: none;
      background: transparent;
      color: var(--epub-fg-muted);
      padding: 0.65rem 0.25rem;
      font-size: 0.75rem;
      font-weight: 600;
      cursor: pointer;
      border-bottom: 2px solid transparent;
      transition: color 0.15s ease, border-color 0.15s ease;
    }

    .epub-ui-tabs button:hover {
      color: var(--epub-fg);
    }

    .epub-ui-tabs button.is-active {
      color: var(--epub-accent);
      border-bottom-color: var(--epub-accent);
    }

    .epub-ui-sidebar-content {
      flex: 1;
      overflow-y: auto;
      padding: 0.5rem 0;
    }

    .epub-ui-empty {
      margin: 1.25rem 1rem;
      font-size: 0.8rem;
      color: var(--epub-fg-muted);
      line-height: 1.5;
      text-align: center;
    }

    .epub-ui-list {
      list-style: none;
      margin: 0;
      padding: 0;
    }

    .epub-ui-list-btn {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      border: none;
      background: transparent;
      color: var(--epub-fg);
      text-align: left;
      padding: 0.6rem 0.9rem;
      font-size: 0.82rem;
      line-height: 1.35;
      cursor: pointer;
      transition: background 0.12s ease, color 0.12s ease;
    }

    .epub-ui-list-btn:hover {
      background: var(--epub-hover);
    }

    .epub-ui-list-btn.is-active {
      background: var(--epub-hover);
      color: var(--epub-accent);
      font-weight: 600;
    }

    .epub-ui-bookmark-action {
      padding: 0.5rem 0.85rem 0.75rem;
    }

    .epub-ui-primary-btn {
      width: 100%;
      border: none;
      border-radius: var(--epub-radius);
      padding: 0.55rem 0.8rem;
      background: var(--epub-accent);
      color: var(--epub-accent-fg);
      font-size: 0.8rem;
      font-weight: 600;
      cursor: pointer;
    }

    .epub-ui-primary-btn:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }

    .epub-ui-bookmark-row {
      display: flex;
      align-items: center;
      border-bottom: 1px solid var(--epub-border);
    }

    .epub-ui-bookmark-row .epub-ui-list-btn {
      flex: 1;
      min-width: 0;
    }

    .epub-ui-bm-label {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .epub-ui-bm-meta {
      font-size: 0.72rem;
      color: var(--epub-fg-muted);
      flex-shrink: 0;
    }

    .epub-ui-delete-btn {
      border: none;
      background: transparent;
      color: var(--epub-fg-muted);
      padding: 0.55rem 0.7rem;
      cursor: pointer;
      font-size: 0.75rem;
    }

    .epub-ui-delete-btn:hover {
      color: #dc2626;
    }

    /* Search */
    .epub-ui-search-form {
      display: flex;
      gap: 0.4rem;
      padding: 0.5rem 0.8rem 0.65rem;
      border-bottom: 1px solid var(--epub-border);
    }

    .epub-ui-search-input {
      flex: 1;
      min-width: 0;
      padding: 0.45rem 0.65rem;
      border: 1px solid var(--epub-border);
      border-radius: var(--epub-radius);
      background: var(--epub-bg);
      color: var(--epub-fg);
      font-size: 0.82rem;
    }

    .epub-ui-search-input:focus {
      outline: 2px solid var(--epub-accent);
      outline-offset: -1px;
    }

    .epub-ui-search-submit {
      border: none;
      border-radius: var(--epub-radius);
      padding: 0 0.75rem;
      background: var(--epub-accent);
      color: var(--epub-accent-fg);
      font-size: 0.78rem;
      font-weight: 600;
      cursor: pointer;
    }

    .epub-ui-search-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0.45rem 0.85rem;
      font-size: 0.74rem;
      color: var(--epub-fg-muted);
      border-bottom: 1px solid var(--epub-border);
    }

    .epub-ui-link-btn {
      border: none;
      background: none;
      color: var(--epub-accent);
      font-size: 0.74rem;
      cursor: pointer;
      padding: 0;
    }

    .epub-ui-search-hit {
      width: 100%;
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      text-align: left;
      border: none;
      border-bottom: 1px solid var(--epub-border);
      background: transparent;
      color: var(--epub-fg);
      padding: 0.65rem 0.85rem;
      cursor: pointer;
    }

    .epub-ui-search-hit:hover,
    .epub-ui-search-hit.is-active {
      background: var(--epub-hover);
    }

    .epub-ui-hit-chapter {
      font-size: 0.74rem;
      font-weight: 600;
      color: var(--epub-accent);
    }

    .epub-ui-hit-excerpt {
      font-size: 0.78rem;
      color: var(--epub-fg-muted);
      line-height: 1.4;
    }

    /* Reading Stage */
    .epub-ui-stage {
      flex: 1;
      min-width: 0;
      display: flex;
      padding: 1rem 1.25rem;
      overflow: hidden;
      background: var(--epub-bg);
    }

    .epub-ui-viewer-frame {
      flex: 1;
      min-width: 0;
      min-height: 0;
      border-radius: var(--epub-radius);
      background: var(--epub-surface);
      border: 1px solid var(--epub-border);
      overflow: hidden;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.04);
    }

    .epub-ui-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 0.75rem;
      color: var(--epub-fg-muted);
      font-size: 0.875rem;
    }

    .epub-ui-error {
      color: #dc2626;
      padding: 1.5rem;
      text-align: center;
    }

    .epub-ui-spinner {
      width: 32px;
      height: 32px;
      border: 3px solid var(--epub-border);
      border-top-color: var(--epub-accent);
      border-radius: 50%;
      animation: epub-spin 0.8s linear infinite;
    }

    @keyframes epub-spin {
      to { transform: rotate(360deg); }
    }

    /* Footer */
    .epub-ui-footer {
      height: var(--epub-footer-height);
      flex-shrink: 0;
      display: flex;
      align-items: center;
      gap: 1rem;
      padding: 0 1rem;
      background: var(--epub-surface);
      border-top: 1px solid var(--epub-border);
    }

    .epub-ui-nav-btn {
      padding: 0.42rem 0.9rem;
      border: 1px solid var(--epub-border);
      border-radius: var(--epub-radius);
      background: transparent;
      color: var(--epub-fg);
      font-size: 0.8rem;
      font-weight: 500;
      cursor: pointer;
      white-space: nowrap;
      transition: background 0.15s ease, border-color 0.15s ease;
    }

    .epub-ui-nav-btn:hover:not([disabled]) {
      background: var(--epub-hover);
      border-color: var(--epub-fg-muted);
    }

    .epub-ui-nav-btn[disabled] {
      opacity: 0.35;
      cursor: not-allowed;
    }

    .epub-ui-progress-wrap {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.2rem;
      min-width: 0;
    }

    .epub-ui-scrubber {
      width: 100%;
      max-width: 540px;
      height: 5px;
      accent-color: var(--epub-accent);
      cursor: pointer;
    }

    .epub-ui-scrubber:disabled {
      cursor: default;
      opacity: 0.4;
    }

    .epub-ui-progress-labels {
      display: flex;
      gap: 0.75rem;
      font-size: 0.72rem;
      color: var(--epub-fg-muted);
      font-variant-numeric: tabular-nums;
    }

    @media (max-width: 768px) {
      .epub-ui-sidebar {
        position: absolute;
        top: 0;
        bottom: 0;
        left: 0;
        width: min(85vw, var(--epub-sidebar-width));
        box-shadow: 4px 0 24px rgba(0, 0, 0, 0.18);
      }

      .epub-ui-stage {
        padding: 0.5rem;
      }

      .epub-ui-chapter-subtitle {
        display: none;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EpubReaderComponent {
  readonly src = input.required<EpubSource>();
  /** Optional configuration object. Omitted fields fall back to sensible defaults. */
  readonly config = input<EpubReaderConfig>({});
  /** Optional slot classes for Tailwind, Bootstrap, or custom CSS without `::ng-deep`. */
  readonly classes = input<EpubReaderClasses>({});

  readonly flow = input<EpubFlowMode>('paginated');
  readonly spread = input<EpubSpreadMode>('auto');
  readonly direction = input<EpubDirection | undefined>(undefined);
  readonly initialCfi = input<string>();
  readonly cachedLocations = input<string | null | undefined>(undefined);
  readonly initialAnnotations = input<EpubAnnotation[]>([]);
  readonly showToolbar = input<boolean>(true);
  readonly showFooter = input<boolean>(true);
  readonly showAnnotationColors = input<boolean>(true);
  readonly enableKeyboardNav = input<boolean>(true);
  readonly customThemes = input<EpubTheme[]>([]);
  readonly searchQueryInput = input<string>('', { alias: 'searchQuery' });

  readonly theme = model<EpubThemeName>('light');
  readonly fontSize = model<number>(100);
  readonly fontFamily = model<string>('');
  readonly lineHeight = model<number | null>(null);
  readonly highlightColor = model<string>('#fde047');
  readonly underlineColor = model<string>('#dc2626');
  readonly bookmarks = model<EpubBookmark[]>([]);

  readonly locationChanged = output<EpubLocation>();
  readonly progressChange = output<number>();
  readonly activeChapterChange = output<EpubTocItem | null>();
  readonly loadingChange = output<boolean>();
  readonly bookReady = output<EpubMetadata>();
  readonly tocLoaded = output<EpubTocItem[]>();
  readonly loadError = output<string>();
  readonly textSelected = output<EpubSelectionEvent>();
  readonly locationsReady = output<string>();
  readonly annotationAdded = output<EpubAnnotation>();
  readonly annotationRemoved = output<EpubAnnotation>();
  readonly annotationsChange = output<EpubAnnotation[]>();
  readonly annotationClicked = output<EpubAnnotation>();
  readonly bookmarkAdded = output<EpubBookmark>();
  readonly bookmarkRemoved = output<EpubBookmark>();
  readonly searchResultsChange = output<EpubSearchResult[]>({ alias: 'searchResults' });

  readonly viewerRef = viewChild<EpubViewerComponent>('viewer');

  readonly sidebarOpen = signal(false);
  readonly activeTab = signal<EpubReaderTab>('chapters');
  readonly settingsOpen = signal(false);
  readonly searchQuery = signal('');
  readonly activeSearchCfi = signal<string | null>(null);
  private searchJumpId = 0;
  readonly hasSelection = signal(false);
  readonly errorMessage = signal('');
  readonly bookTitle = signal('');
  readonly currentCfi = signal<string | null>(null);
  readonly progressPercentage = signal(0);
  readonly pageInChapter = signal(0);
  readonly totalPagesInChapter = signal(0);
  readonly hasLocations = signal(false);

  readonly effectiveShowToolbar = computed(() => this.config().showToolbar ?? this.showToolbar());
  readonly effectiveShowFooter = computed(() => this.config().showFooter ?? this.showFooter());
  readonly effectiveShowAnnotationColors = computed(
    () => this.config().showAnnotationColors ?? this.showAnnotationColors(),
  );
  readonly effectiveKeyboardNav = computed(
    () => this.config().enableKeyboardNav ?? this.enableKeyboardNav(),
  );
  readonly effectiveCustomThemes = computed(
    () => this.config().customThemes ?? this.customThemes(),
  );
  readonly viewerOptions = computed(() => {
    const cfg = this.config();
    return {
      flow: cfg.flow ?? this.flow(),
      spread: cfg.spread ?? this.spread(),
      direction: cfg.direction ?? this.direction(),
      initialCfi: cfg.initialCfi ?? this.initialCfi(),
      cachedLocations: cfg.cachedLocations ?? this.cachedLocations(),
      initialAnnotations: cfg.initialAnnotations ?? this.initialAnnotations(),
      customThemes: cfg.customThemes ?? this.customThemes(),
      highlightColor: cfg.highlightColor ?? this.highlightColor(),
      underlineColor: cfg.underlineColor ?? this.underlineColor(),
    };
  });

  readonly flatToc = computed(() => this.viewerRef()?.core.flatToc() ?? []);
  readonly activeChapter = computed(() => this.viewerRef()?.core.activeChapter() ?? null);
  readonly activeChapterLabel = computed(() => this.activeChapter()?.label ?? '');
  readonly searchResults = computed(() => this.viewerRef()?.search.results() ?? []);
  readonly isSearching = computed(() => this.viewerRef()?.search.isSearching() ?? false);

  readonly isCurrentPageBookmarked = computed(() => {
    const cfi = this.currentCfi();
    if (!cfi) return false;
    return this.bookmarks().some((bm) => bm.cfi === cfi);
  });

  readonly pageIndicator = computed(() => {
    const page = this.pageInChapter();
    const total = this.totalPagesInChapter();
    if (page <= 0 || total <= 0) return '';
    return `Page ${page} of ${total}`;
  });

  onViewerLocationsReady(json: string): void {
    this.hasLocations.set(true);
    this.locationsReady.emit(json);
  }

  /** Convenience navigation & annotation methods so devs don't need to dig into services. */
  next(): Promise<void> {
    return this.viewerRef()?.next() ?? Promise.resolve();
  }

  prev(): Promise<void> {
    return this.viewerRef()?.prev() ?? Promise.resolve();
  }

  goToCfi(cfi: string): Promise<void> {
    return this.viewerRef()?.goToCfi(cfi) ?? Promise.resolve();
  }

  goToChapter(target: string | EpubTocItem): Promise<void> {
    return this.viewerRef()?.goToChapter(target) ?? Promise.resolve();
  }

  goToPercentage(pct: number): Promise<void> {
    return this.viewerRef()?.goToPercentage(pct) ?? Promise.resolve();
  }

  removeAnnotation(cfi: string, type: EpubAnnotationType): void {
    this.viewerRef()?.removeAnnotation(cfi, type);
  }

  toggleSidebar(): void {
    this.sidebarOpen.update((v) => !v);
    this.settingsOpen.set(false);
  }

  openTab(tab: EpubReaderTab): void {
    if (this.sidebarOpen() && this.activeTab() === tab) {
      this.sidebarOpen.set(false);
      return;
    }
    this.activeTab.set(tab);
    this.sidebarOpen.set(true);
    this.settingsOpen.set(false);
  }

  setTheme(name: EpubThemeName): void {
    this.theme.set(name);
  }

  getThemeColor(theme: EpubTheme, prop: string, fallback: string): string {
    const raw = theme.styles?.['body']?.[prop];
    return raw ? raw.replace(/\s*!important\s*/gi, '').trim() : fallback;
  }

  changeFontSize(delta: number): void {
    this.fontSize.update((size) => Math.min(250, Math.max(50, size + delta)));
  }

  onFontFamilySelect(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.fontFamily.set(value);
  }

  onLineHeightSelect(event: Event): void {
    const raw = (event.target as HTMLSelectElement).value;
    this.lineHeight.set(raw ? parseFloat(raw) : null);
  }

  onHighlightColorChange(event: Event): void {
    const color = (event.target as HTMLInputElement).value;
    if (color) {
      this.highlightColor.set(color);
    }
  }

  onUnderlineColorChange(event: Event): void {
    const color = (event.target as HTMLInputElement).value;
    if (color) {
      this.underlineColor.set(color);
    }
  }

  toggleBookmark(): void {
    const cfi = this.currentCfi();
    if (!cfi) return;

    const existing = this.bookmarks().find((bm) => bm.cfi === cfi);
    if (existing) {
      this.removeBookmark(existing.id);
      return;
    }

    const label =
      this.activeChapterLabel() ||
      (this.progressPercentage() > 0 ? `Position ${this.progressPercentage()}%` : 'Saved page');
    const newBookmark: EpubBookmark = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      cfi,
      label,
      percentage: this.progressPercentage(),
      createdAt: Date.now(),
    };
    this.bookmarks.update((list) => [newBookmark, ...list]);
    this.bookmarkAdded.emit(newBookmark);
  }

  removeBookmark(id: string): void {
    const existing = this.bookmarks().find((bm) => bm.id === id);
    this.bookmarks.update((list) => list.filter((bm) => bm.id !== id));
    if (existing) {
      this.bookmarkRemoved.emit(existing);
    }
  }

  goToBookmark(bookmark: EpubBookmark): void {
    void this.viewerRef()?.navigation.goToCfi(bookmark.cfi);
    this.closeSidebarOnMobile();
  }

  selectChapter(item: EpubTocItem): void {
    void this.viewerRef()?.navigation.goToChapter(item);
    this.closeSidebarOnMobile();
  }

  onSearchInput(event: Event): void {
    this.searchQuery.set((event.target as HTMLInputElement).value);
  }

  async runSearch(event: Event): Promise<void> {
    event.preventDefault();
    const hits = (await this.viewerRef()?.search.search(this.searchQuery())) ?? [];
    this.searchResultsChange.emit(hits);
  }

  onExternalSearchResults(hits: EpubSearchResult[]): void {
    const q = this.searchQueryInput().trim();
    this.searchQuery.set(q);
    if (!q) {
      this.clearSearchHighlight();
    }
    this.searchResultsChange.emit(hits);
  }

  clearSearch(): void {
    this.clearSearchHighlight();
    this.searchQuery.set('');
    this.viewerRef()?.search.clear();
    this.searchResultsChange.emit([]);
  }

  async goToSearchResult(hit: EpubSearchResult): Promise<void> {
    const viewer = this.viewerRef();
    if (!viewer) return;

    const jumpId = ++this.searchJumpId;
    this.activeSearchCfi.set(hit.cfi);
    viewer.annotations.clearSearchHighlights();

    await viewer.navigation.goToCfi(hit.cfi);
    // Guard against rapid clicks stacking stale highlights.
    if (jumpId !== this.searchJumpId) return;

    const sectionBase = hit.sectionHref.split('#')[0];
    const pageCfis = Array.from(
      new Set(
        this.searchResults()
          .filter((r) => r.sectionHref.split('#')[0] === sectionBase)
          .map((r) => r.cfi),
      ),
    );
    viewer.annotations.setSearchHighlights(pageCfis, hit.cfi);
    this.closeSidebarOnMobile();
  }

  onAnnotationAdded(annotation: EpubAnnotation): void {
    if (this.isTemporarySearchAnnotation(annotation)) return;
    this.annotationAdded.emit(annotation);
  }

  onAnnotationRemoved(annotation: EpubAnnotation): void {
    if (this.isTemporarySearchAnnotation(annotation)) return;
    this.annotationRemoved.emit(annotation);
  }

  onAnnotationsChange(list: EpubAnnotation[]): void {
    this.annotationsChange.emit(list.filter((a) => !this.isTemporarySearchAnnotation(a)));
  }

  private clearSearchHighlight(): void {
    this.searchJumpId++;
    this.viewerRef()?.annotations.clearSearchHighlights();
    this.activeSearchCfi.set(null);
  }

  private isTemporarySearchAnnotation(annotation: EpubAnnotation): boolean {
    return (
      annotation.className === 'epub-search-highlight' ||
      annotation.data?.['temporarySearch'] === true
    );
  }

  addHighlight(): void {
    this.viewerRef()?.annotations.addHighlight(undefined, { color: this.highlightColor() });
    this.hasSelection.set(false);
  }

  addUnderline(): void {
    this.viewerRef()?.annotations.addUnderline(undefined, { color: this.underlineColor() });
    this.hasSelection.set(false);
  }

  clearSelection(): void {
    this.viewerRef()?.annotations.clearSelection();
    this.hasSelection.set(false);
  }

  onScrub(event: Event): void {
    const pct = Number((event.target as HTMLInputElement).value);
    void this.viewerRef()?.navigation.goToPercentage(pct / 100);
  }

  onLocationChanged(loc: EpubLocation): void {
    this.currentCfi.set(loc.startCfi);
    this.progressPercentage.set(Math.round(loc.percentage * 100));
    this.pageInChapter.set(loc.pageInChapter);
    this.totalPagesInChapter.set(loc.totalPagesInChapter);
    this.locationChanged.emit(loc);
  }

  onBookReady(meta: EpubMetadata): void {
    this.bookTitle.set(meta.title);
    this.errorMessage.set('');
    this.bookReady.emit(meta);
  }

  onLoadError(err: string): void {
    this.errorMessage.set(err);
    this.loadError.emit(err);
  }

  onTextSelected(selection: EpubSelectionEvent): void {
    this.hasSelection.set(Boolean(selection.cfiRange));
    this.textSelected.emit(selection);
  }

  onStageClick(): void {
    this.settingsOpen.set(false);
  }

  onIframeKeyPressed(event: EpubKeyEvent): void {
    if (!this.effectiveKeyboardNav()) return;
    if (event.key === 'ArrowRight') {
      void this.viewerRef()?.navigation.next();
    } else if (event.key === 'ArrowLeft') {
      void this.viewerRef()?.navigation.prev();
    } else if (event.key === 'Escape') {
      this.settingsOpen.set(false);
    }
  }

  onDocumentKeydown(event: KeyboardEvent): void {
    if (!this.effectiveKeyboardNav()) return;
    const tag = (event.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (event.key === 'ArrowRight') {
      void this.viewerRef()?.navigation.next();
    } else if (event.key === 'ArrowLeft') {
      void this.viewerRef()?.navigation.prev();
    } else if (event.key === 'Escape') {
      this.settingsOpen.set(false);
    }
  }

  private closeSidebarOnMobile(): void {
    if (typeof window !== 'undefined' && window.innerWidth <= 768) {
      this.sidebarOpen.set(false);
    }
  }
}
