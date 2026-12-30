import {
  Injectable,
  OnDestroy,
  NgZone,
  inject,
  signal,
  computed,
  PLATFORM_ID,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import type { Book, Rendition } from 'epubjs';
import type { RenditionOptions, Location } from 'epubjs/types/rendition';
import type { NavItem } from 'epubjs/types/navigation';
import type Contents from 'epubjs/types/contents';
import {
  EpubSource,
  EpubFlowMode,
  EpubSpreadMode,
  EpubDirection,
  EpubMetadata,
  EpubLocation,
  EpubTocItem,
  EpubSelectionEvent,
  EpubKeyEvent,
  NGX_EPUB_CONFIG,
} from '../models/epub.models';

const SCREEN_READER_ONLY: [string, string][] = [
  ['position', 'absolute'],
  // `auto` keeps it at its in-flow spot; `0` would sit outside the body padding and widen the measured text.
  ['left', 'auto'],
  ['top', 'auto'],
  ['width', '1px'],
  ['height', '1px'],
  ['margin', '0'],
  ['padding', '0'],
  ['overflow', 'hidden'],
  ['clip-path', 'inset(50%)'],
  ['white-space', 'nowrap'],
];

function stripFragment(href: string): string {
  return href.split('#')[0];
}

function buildTocTree(items: NavItem[], level = 0): EpubTocItem[] {
  return items.map((item) => ({
    id: item.id,
    href: item.href,
    label: item.label?.trim() ?? '',
    level,
    children: item.subitems ? buildTocTree(item.subitems, level + 1) : [],
  }));
}

function flattenTocTree(items: EpubTocItem[]): EpubTocItem[] {
  const result: EpubTocItem[] = [];
  for (const item of items) {
    result.push(item);
    if (item.children.length > 0) {
      result.push(...flattenTocTree(item.children));
    }
  }
  return result;
}

@Injectable()
export class EpubCoreService implements OnDestroy {
  private readonly config = inject(NGX_EPUB_CONFIG, { optional: true });
  private readonly ngZone = inject(NgZone);
  private readonly platformId = inject(PLATFORM_ID);

  private book: Book | null = null;
  private rendition: Rendition | null = null;
  private displayTarget: string | number | undefined;
  private loadId = 0;
  private totalSections = 0;
  private renderedSections = 0;
  private locationsImported = false;

  // Internal writable state
  private readonly _isLoading = signal(true);
  private readonly _isReady = signal(false);
  private readonly _error = signal<string | null>(null);
  private readonly _metadata = signal<EpubMetadata | null>(null);
  private readonly _location = signal<EpubLocation | null>(null);
  private readonly _toc = signal<EpubTocItem[]>([]);
  private readonly _totalLocations = signal(0);
  private readonly _renditionVersion = signal(0);
  private readonly _layoutVersion = signal(0);
  private readonly _selectedRange = signal<EpubSelectionEvent | null>(null);
  private readonly _renderProgress = signal(0);
  private readonly _lastKeyEvent = signal<EpubKeyEvent | null>(null);
  private readonly _contentClickCount = signal(0);

  // Public read-only signals
  readonly isLoading = this._isLoading.asReadonly();
  readonly isLoaded = computed(() => this._isReady());
  readonly error = this._error.asReadonly();
  readonly metadata = this._metadata.asReadonly();
  readonly location = this._location.asReadonly();
  readonly currentLocation = computed<string | null>(() => this._location()?.startCfi ?? null);
  readonly progressPercentage = computed<number>(() =>
    Math.round((this._location()?.percentage ?? 0) * 100),
  );
  readonly toc = this._toc.asReadonly();
  readonly flatToc = computed<EpubTocItem[]>(() => flattenTocTree(this._toc()));
  readonly activeChapter = computed<EpubTocItem | null>(() => {
    const href = this._location()?.href;
    if (!href) return null;
    const base = stripFragment(href);
    const items = this.flatToc();
    const exact = items.find((item) => item.href === href);
    if (exact) return exact;
    return items.find((item) => stripFragment(item.href) === base) ?? null;
  });
  readonly totalLocations = this._totalLocations.asReadonly();
  readonly renditionVersion = this._renditionVersion.asReadonly();
  readonly layoutVersion = this._layoutVersion.asReadonly();
  readonly selectedRange = this._selectedRange.asReadonly();
  readonly renderProgress = this._renderProgress.asReadonly();
  readonly lastKeyEvent = this._lastKeyEvent.asReadonly();
  readonly contentClickCount = this._contentClickCount.asReadonly();

  /** Resolves to false if running on server or if a newer open() call replaced this one. */
  async open(source: EpubSource): Promise<boolean> {
    if (!isPlatformBrowser(this.platformId)) return false;

    this.destroy();
    this._isLoading.set(true);
    this._error.set(null);
    const loadId = ++this.loadId;

    try {
      const [input, epubModule] = await Promise.all([
        this.resolveSource(source),
        import('epubjs'),
      ]);
      if (loadId !== this.loadId) return false;

      const ePub = (epubModule.default ?? epubModule) as unknown as (
        urlOrData: string | ArrayBuffer,
        options?: Record<string, unknown>,
      ) => Book;

      const bookOptions = this.config?.requestHeaders
        ? { requestHeaders: this.config.requestHeaders }
        : undefined;
      const book = ePub(input, bookOptions);
      this.book = book;

      // epub.js reports a bad file only through this event; book.ready never settles.
      const openFailed = new Promise<never>((_, reject) =>
        book.on('openFailed', () =>
          reject(new Error('Could not open this file. It may not be a valid EPUB.')),
        ),
      );
      await Promise.race([book.ready, openFailed]);
      if (this.book !== book) return false;

      const meta = await book.loaded.metadata;
      const coverUrl = await book.coverUrl();
      if (this.book !== book) return false;
      this._metadata.set({
        title: meta.title || '',
        creator: meta.creator || '',
        description: meta.description || '',
        publisher: meta.publisher || '',
        pubdate: meta.pubdate || '',
        identifier: meta.identifier || '',
        language: meta.language || '',
        rights: meta.rights || '',
        coverUrl: coverUrl || null,
      });

      const nav = await book.loaded.navigation;
      if (this.book !== book) return false;
      this._toc.set(buildTocTree(nav.toc ?? []));

      const spine = (await book.loaded.spine) as unknown as { items?: unknown[] };
      if (this.book !== book) return false;
      this.totalSections = spine.items?.length ?? 0;

      if (!this.locationsImported) {
        this.generateLocationsInBackground(book);
      }
      return true;
    } catch (err) {
      if (loadId !== this.loadId) return false;
      this.fail(err);
      throw err;
    }
  }

  fail(err: unknown): void {
    this._error.set(err instanceof Error ? err.message : 'Failed to open EPUB');
    this._isLoading.set(false);
  }

  clearSelection(): void {
    this._selectedRange.set(null);
  }

  renderTo(element: HTMLElement, options?: Partial<RenditionOptions>): void {
    if (!isPlatformBrowser(this.platformId)) return;
    if (!this.book) throw new Error('No book loaded. Call open() first.');

    const flow = options?.flow ?? this.config?.defaultFlow ?? 'paginated';
    const spread = options?.spread ?? this.config?.defaultSpread ?? 'auto';
    const defaultDirection = options?.defaultDirection ?? this.config?.defaultDirection;

    this.rendition = this.book.renderTo(element, {
      width: '100%',
      height: '100%',
      flow,
      spread,
      ...(defaultDirection ? { defaultDirection } : {}),
      allowScriptedContent: this.config?.allowScriptedContent ?? false,
      ...options,
    });

    this.rendition.hooks.content.register((contents: Contents) =>
      this.collapseOffscreenText(contents),
    );
    this.redrawAfterEarlyResize(this.rendition);
    this.setupLocationTracking();
    this.setupSelectionTracking();
    this.setupRenderProgressTracking();
    this.setupIframeEvents();
    this.setupErrorHandling();
    this._renditionVersion.update((v) => v + 1);
  }

  async rerender(): Promise<void> {
    if (!this.rendition) return;
    const current = this.rendition.currentLocation() as unknown as Location | undefined;
    const cfi = current?.start?.cfi;
    await this.rendition.display((cfi ?? this.displayTarget) as string | undefined);
    this.notifyLayoutChanged();
  }

  async display(target?: string | number): Promise<void> {
    if (!this.rendition) throw new Error('No rendition. Call renderTo() first.');

    this.displayTarget = target;
    await this.rendition.display(target as string | undefined);
    this._isLoading.set(false);
    this._isReady.set(true);
  }

  async next(): Promise<void> {
    if (!this.rendition) return;
    await this.rendition.next();
  }

  async prev(): Promise<void> {
    if (!this.rendition) return;
    await this.rendition.prev();
  }

  async goToPercentage(pct: number): Promise<void> {
    if (!this.book || !this.rendition) return;
    const clamped = Math.min(1, Math.max(0, pct));
    const cfi = this.book.locations.cfiFromPercentage(clamped);
    await this.rendition.display(cfi);
  }

  async goToCfi(cfi: string): Promise<void> {
    if (!this.rendition) return;
    await this.rendition.display(cfi);
  }

  async goToHref(href: string): Promise<void> {
    if (!this.rendition) return;
    await this.rendition.display(href);
  }

  resize(width: number, height: number): void {
    if (!this.rendition) return;
    this.rendition.resize(width, height);
    this.notifyLayoutChanged();
  }

  setFlow(flow: EpubFlowMode): void {
    if (!this.rendition) return;
    this.rendition.flow(flow);
    this.notifyLayoutChanged();
  }

  setSpread(spread: EpubSpreadMode): void {
    if (!this.rendition) return;
    this.rendition.spread(spread);
    this.notifyLayoutChanged();
  }

  setDirection(direction: EpubDirection): void {
    if (!this.rendition) return;
    this.rendition.direction(direction);
    this.notifyLayoutChanged();
  }

  /** Exports the generated book locations JSON string for caching (e.g., localStorage). */
  exportLocations(): string | null {
    if (!this.book || this._totalLocations() === 0) return null;
    try {
      return this.book.locations.save();
    } catch {
      return null;
    }
  }

  /** Imports a previously cached locations JSON string so % progress works immediately. */
  importLocations(locationsJson: string): boolean {
    if (!this.book || !locationsJson) return false;
    try {
      this.book.locations.load(locationsJson);
      this.locationsImported = true;
      this._totalLocations.set(this.book.locations.length());
      this.rendition?.reportLocation();
      return true;
    } catch {
      return false;
    }
  }

  /** Resolves a CFI string into a DOM Range inside the rendered iframe, for positioning popovers/tooltips. */
  getRangeForCfi(cfi: string): Range | null {
    if (!this.rendition) return null;
    try {
      return this.rendition.getRange(cfi) ?? null;
    } catch {
      return null;
    }
  }

  /** Signals that typography or viewport layout changed so annotations can re-align. */
  notifyLayoutChanged(): void {
    this._layoutVersion.update((v) => v + 1);
  }

  getBook(): Book | null {
    return this.book;
  }

  getRendition(): Rendition | null {
    return this.rendition;
  }

  destroy(): void {
    if (this.rendition) {
      this.rendition.destroy();
      this.rendition = null;
    }
    if (this.book) {
      this.book.destroy();
      this.book = null;
    }
    this.locationsImported = false;
    this._isLoading.set(true);
    this._isReady.set(false);
    this._error.set(null);
    this._metadata.set(null);
    this._location.set(null);
    this._toc.set([]);
    this._totalLocations.set(0);
    this.totalSections = 0;
    this.renderedSections = 0;
    this._renditionVersion.set(0);
    this._layoutVersion.set(0);
    this._selectedRange.set(null);
    this._renderProgress.set(0);
    this._lastKeyEvent.set(null);
    this._contentClickCount.set(0);
  }

  ngOnDestroy(): void {
    this.destroy();
  }

  // Books like Standard Ebooks park screen-reader text at `left: -999em`. epub.js counts it when
  // sizing a chapter, which turns a one-page title page into dozens of blank pages.
  private collapseOffscreenText(contents: Contents): void {
    const body = contents.document?.body;
    if (!body) return;

    const offscreen: HTMLElement[] = [];
    for (const el of Array.from(body.querySelectorAll<HTMLElement>('*'))) {
      if (offscreen.some((parent) => parent.contains(el))) continue;
      if (el.getBoundingClientRect().right < 0) offscreen.push(el);
    }
    if (offscreen.length === 0) return;

    for (const el of offscreen) {
      for (const [prop, value] of SCREEN_READER_ONLY) {
        el.style.setProperty(prop, value, 'important');
      }
    }
    // Typed private in epubjs' .d.ts, but it is the call that makes the view re-measure.
    (contents as unknown as { expand(): void }).expand();
    this.rendition?.reportLocation();
  }

  // A resize clears the page, and epub.js only redraws it once a location is known, which happens
  // a frame after the first display. A resize in that gap would leave the reader blank.
  private redrawAfterEarlyResize(rendition: Rendition): void {
    rendition.on('resized', () => {
      if (this.rendition === rendition && !rendition.location) {
        rendition.display(this.displayTarget as string | undefined);
      }
    });
  }

  // Generating locations walks the whole book, so it must not block the first page.
  private generateLocationsInBackground(book: Book): void {
    const chars = this.config?.locationChars ?? 1024;
    book.locations.generate(chars).then(() => {
      if (this.book !== book || this.locationsImported) return;
      this.ngZone.run(() => this._totalLocations.set(book.locations.length()));
      this.rendition?.reportLocation();
    });
  }

  private async resolveSource(source: EpubSource): Promise<string | ArrayBuffer> {
    if (source instanceof File) {
      return new Promise<ArrayBuffer>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsArrayBuffer(source);
      });
    }
    return source;
  }

  private setupLocationTracking(): void {
    if (!this.rendition) return;

    this.rendition.on('relocated', (loc: Location) => {
      this.ngZone.run(() => {
        this._location.set({
          startCfi: loc.start.cfi,
          endCfi: loc.end.cfi,
          href: loc.start.href,
          percentage: loc.start.percentage,
          pageInChapter: loc.start.displayed.page,
          totalPagesInChapter: loc.start.displayed.total,
          atStart: loc.atStart,
          atEnd: loc.atEnd,
        });
      });
    });
  }

  private setupSelectionTracking(): void {
    if (!this.rendition) return;

    this.rendition.on('selected', (cfiRange: string, contents: Contents) => {
      const text = contents.window?.getSelection?.()?.toString().trim() ?? '';
      this.ngZone.run(() => {
        this._selectedRange.set({ cfiRange, text });
      });
    });
  }

  private setupRenderProgressTracking(): void {
    if (!this.rendition) return;

    this.rendition.on('rendered', () => {
      if (this.totalSections <= 0) return;
      this.renderedSections++;
      const pct = Math.min(100, Math.round((this.renderedSections / this.totalSections) * 100));
      this.ngZone.run(() => {
        this._renderProgress.set(pct);
      });
    });
  }

  private setupIframeEvents(): void {
    if (!this.rendition) return;

    this.rendition.on('keydown', (event: KeyboardEvent) => {
      this.ngZone.run(() => {
        this._lastKeyEvent.set({
          key: event.key,
          code: event.code,
          shiftKey: event.shiftKey,
          ctrlKey: event.ctrlKey,
          metaKey: event.metaKey,
          altKey: event.altKey,
        });
      });
    });

    this.rendition.on('click', () => {
      this.ngZone.run(() => {
        this._contentClickCount.update((n) => n + 1);
      });
    });
  }

  private setupErrorHandling(): void {
    if (!this.rendition) return;

    this.rendition.on('displayError', (err: Error) => {
      this.ngZone.run(() => {
        this._error.set(err?.message ?? 'Display error');
      });
    });
  }
}
