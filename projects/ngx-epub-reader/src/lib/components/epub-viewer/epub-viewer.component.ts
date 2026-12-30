import {
  Component,
  ChangeDetectionStrategy,
  OnDestroy,
  ElementRef,
  inject,
  input,
  output,
  effect,
  viewChild,
  afterNextRender,
  untracked,
} from '@angular/core';
import {
  EpubSource,
  EpubFlowMode,
  EpubSpreadMode,
  EpubDirection,
  EpubMetadata,
  EpubLocation,
  EpubTocItem,
  EpubTheme,
  EpubThemeName,
  EpubSelectionEvent,
  EpubKeyEvent,
  EpubAnnotation,
  EpubSearchResult,
  EpubAnnotationType,
  EpubViewerOptions,
} from '../../models/epub.models';
import { EpubCoreService } from '../../services/epub-core.service';
import { EpubNavigationService } from '../../services/epub-navigation.service';
import { EpubThemeService } from '../../services/epub-theme.service';
import { EpubAnnotationService } from '../../services/epub-annotation.service';
import { EpubSearchService } from '../../services/epub-search.service';

@Component({
  selector: 'epub-viewer',
  standalone: true,
  providers: [
    EpubCoreService,
    EpubNavigationService,
    EpubThemeService,
    EpubAnnotationService,
    EpubSearchService,
  ],
  host: {
    '[class.is-loading]': 'core.isLoading()',
  },
  template: `
    <div class="epub-viewer-container">
      @if (core.isLoading()) {
        <div class="epub-loading">
          <ng-content select="[epubLoading]" />
        </div>
      }
      @if (core.error(); as err) {
        <div class="epub-error">
          <ng-content select="[epubError]" />
        </div>
      }
      <div
        class="epub-rendition"
        #renditionArea
        [class.epub-hidden]="core.isLoading() || core.error()"
      ></div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      position: relative;
      width: 100%;
      height: 100%;
    }
    .epub-viewer-container {
      width: 100%;
      height: 100%;
      overflow: hidden;
      position: relative;
    }
    .epub-rendition {
      width: 100%;
      height: 100%;
    }
    /* marks-pane renders both <rect> and <line> inside <g.epub-underline>; hide only the box outline. */
    :host ::ng-deep g.epub-underline,
    :host ::ng-deep g[class*='underline'] {
      mix-blend-mode: normal !important;
    }
    :host ::ng-deep g.epub-underline > rect,
    :host ::ng-deep g[class*='underline'] > rect {
      stroke: none !important;
      fill: transparent !important;
    }
    :host ::ng-deep g.epub-underline > line,
    :host ::ng-deep g[class*='underline'] > line {
      stroke-linecap: round;
    }
    .epub-hidden {
      visibility: hidden;
      position: absolute;
    }
    .epub-loading,
    .epub-error {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      height: 100%;
      position: absolute;
      top: 0;
      left: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EpubViewerComponent implements OnDestroy {
  readonly src = input.required<EpubSource>();
  /** Optional configuration object. Any omitted field falls back to its default value. */
  readonly options = input<EpubViewerOptions>({});

  readonly flow = input<EpubFlowMode>('paginated');
  readonly spread = input<EpubSpreadMode>('auto');
  readonly direction = input<EpubDirection | undefined>(undefined);
  readonly initialCfi = input<string>();
  readonly cachedLocations = input<string | null | undefined>(undefined);
  readonly width = input<string | number>('100%');
  readonly height = input<string | number>('100%');
  readonly theme = input<EpubThemeName>('light');
  readonly fontSize = input<number>(100);
  readonly fontFamily = input<string>('');
  readonly lineHeight = input<number | null>(null);
  readonly initialAnnotations = input<EpubAnnotation[]>([]);
  readonly customThemes = input<EpubTheme[]>([]);
  readonly highlightColor = input<string>('#fde047');
  readonly underlineColor = input<string>('#dc2626');
  readonly searchQuery = input<string>('');

  readonly locationChanged = output<EpubLocation>();
  readonly progressChange = output<number>();
  readonly activeChapterChange = output<EpubTocItem | null>();
  readonly bookReady = output<EpubMetadata>();
  readonly tocLoaded = output<EpubTocItem[]>();
  readonly loadError = output<string>();
  readonly loadingChange = output<boolean>();
  readonly locationsReady = output<string>();
  readonly textSelected = output<EpubSelectionEvent>();
  readonly keyPressed = output<EpubKeyEvent>();
  readonly contentClicked = output<void>();
  readonly annotationAdded = output<EpubAnnotation>();
  readonly annotationRemoved = output<EpubAnnotation>();
  readonly annotationsChange = output<EpubAnnotation[]>();
  readonly annotationClicked = output<EpubAnnotation>();
  readonly searchResults = output<EpubSearchResult[]>();

  readonly core = inject(EpubCoreService);
  readonly navigation = inject(EpubNavigationService);
  readonly themes = inject(EpubThemeService);
  readonly annotations = inject(EpubAnnotationService);
  readonly search = inject(EpubSearchService);

  private readonly renditionArea = viewChild.required<ElementRef<HTMLElement>>('renditionArea');
  private resizeObserver: ResizeObserver | null = null;
  private initialized = false;
  private lastClickCount = 0;
  private exportedLocations = false;
  private lastLoadedAnnotationsRef: EpubAnnotation[] | null = null;

  constructor() {
    afterNextRender(() => {
      this.initialized = true;
      void this.loadBook(this.src());
      this.setupResizeObserver();
    });

    effect(() => {
      const loc = this.core.location();
      if (loc) {
        this.locationChanged.emit(loc);
        this.progressChange.emit(Math.round(loc.percentage * 100));
      }
    });

    effect(() => {
      this.activeChapterChange.emit(this.core.activeChapter());
    });

    effect(() => {
      this.loadingChange.emit(this.core.isLoading());
    });

    effect(() => {
      const total = this.core.totalLocations();
      if (total > 0 && !this.exportedLocations) {
        const json = this.core.exportLocations();
        if (json) {
          this.exportedLocations = true;
          this.locationsReady.emit(json);
        }
      }
    });

    effect(() => {
      const clicked = this.annotations.lastClicked();
      if (clicked) this.annotationClicked.emit(clicked);
    });

    effect(() => {
      const meta = this.core.metadata();
      if (meta) this.bookReady.emit(meta);
    });

    effect(() => {
      const items = this.core.toc();
      if (items.length > 0) this.tocLoaded.emit(items);
    });

    effect(() => {
      const err = this.core.error();
      if (err) this.loadError.emit(err);
    });

    effect(() => {
      const selection = this.core.selectedRange();
      if (selection) this.textSelected.emit(selection);
    });

    effect(() => {
      const change = this.annotations.lastChange();
      if (!change) return;
      if (change.action === 'added' && change.annotation) {
        this.annotationAdded.emit(change.annotation);
      } else if (change.action === 'removed' && change.annotation) {
        this.annotationRemoved.emit(change.annotation);
      }
      if (change.action !== 'loaded') {
        this.annotationsChange.emit(change.annotations);
      }
    });

    effect(() => {
      const keyEvent = this.core.lastKeyEvent();
      if (keyEvent) this.keyPressed.emit(keyEvent);
    });

    effect(() => {
      const clicks = this.core.contentClickCount();
      if (clicks > this.lastClickCount) {
        this.lastClickCount = clicks;
        this.contentClicked.emit();
      }
    });

    effect(() => {
      const list = this.options().customThemes ?? this.customThemes();
      if (list.length > 0) {
        untracked(() => this.themes.registerThemes(list));
      }
    });

    effect(() => {
      const color = this.options().highlightColor ?? this.highlightColor();
      untracked(() => this.annotations.setDefaultHighlightColor(color));
    });

    effect(() => {
      const color = this.options().underlineColor ?? this.underlineColor();
      untracked(() => this.annotations.setDefaultUnderlineColor(color));
    });

    effect(() => {
      const flowMode = this.options().flow ?? this.flow();
      if (this.core.getRendition()) {
        untracked(() => this.core.setFlow(flowMode));
      }
    });

    effect(() => {
      const spreadMode = this.options().spread ?? this.spread();
      if (this.core.getRendition()) {
        untracked(() => this.core.setSpread(spreadMode));
      }
    });

    effect(() => {
      const q = this.searchQuery().trim();
      const loaded = this.core.isLoaded();
      if (!loaded) return;
      untracked(() => {
        if (!q) {
          this.search.clear();
          this.searchResults.emit([]);
        } else {
          void this.search.search(q).then((hits) => this.searchResults.emit(hits));
        }
      });
    });

    effect(() => {
      const themeName = this.options().theme ?? this.theme();
      untracked(() => this.themes.setTheme(themeName));
    });

    effect(() => {
      const size = this.options().fontSize ?? this.fontSize();
      untracked(() => this.themes.setFontSize(size));
    });

    effect(() => {
      const family = this.options().fontFamily ?? this.fontFamily();
      untracked(() => this.themes.setFontFamily(family));
    });

    effect(() => {
      const lh = this.options().lineHeight !== undefined ? this.options().lineHeight! : this.lineHeight();
      untracked(() => this.themes.setLineHeight(lh));
    });

    effect(() => {
      const dir = this.options().direction ?? this.direction();
      if (dir && this.core.getRendition()) {
        untracked(() => this.core.setDirection(dir));
      }
    });

    effect(() => {
      const source = this.src();
      if (this.initialized) {
        untracked(() => void this.loadBook(source));
      }
    });

    // Re-apply initialAnnotations only when the actual array reference changes
    // (never when unrelated fields in `options()` like highlightColor/fontSize update).
    effect(() => {
      const saved = this.options().initialAnnotations ?? this.initialAnnotations();
      const loaded = this.core.isLoaded();
      if (loaded && saved.length > 0 && saved !== this.lastLoadedAnnotationsRef) {
        this.lastLoadedAnnotationsRef = saved;
        untracked(() => this.annotations.load(saved));
      }
    });
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    this.core.destroy();
  }

  /** Convenience navigation & annotation methods so devs don't need to dig into services. */
  next(): Promise<void> {
    return this.navigation.next();
  }

  prev(): Promise<void> {
    return this.navigation.prev();
  }

  goToCfi(cfi: string): Promise<void> {
    return this.navigation.goToCfi(cfi);
  }

  goToChapter(target: string | EpubTocItem): Promise<void> {
    return this.navigation.goToChapter(target);
  }

  goToPercentage(pct: number): Promise<void> {
    return this.navigation.goToPercentage(pct);
  }

  removeAnnotation(cfi: string, type: EpubAnnotationType): void {
    this.annotations.remove(cfi, type);
  }

  private async loadBook(source: EpubSource): Promise<void> {
    try {
      this.exportedLocations = false;
      this.lastLoadedAnnotationsRef = null;
      const opened = await this.core.open(source);
      if (!opened) return;

      const opts = this.options();
      const cached = opts.cachedLocations ?? this.cachedLocations();
      if (cached) {
        this.core.importLocations(cached);
      }

      const el = this.renditionArea().nativeElement;
      const dir = opts.direction ?? this.direction();
      this.core.renderTo(el, {
        flow: opts.flow ?? this.flow(),
        spread: opts.spread ?? this.spread(),
        width: opts.width ?? this.width(),
        height: opts.height ?? this.height(),
        ...(dir ? { defaultDirection: dir } : {}),
      });

      const startTarget = (opts.initialCfi ?? this.initialCfi()) || undefined;
      await this.core.display(startTarget);
    } catch (err) {
      if (!this.core.error()) this.core.fail(err);
    }
  }

  private setupResizeObserver(): void {
    if (typeof ResizeObserver === 'undefined') return;
    const el = this.renditionArea().nativeElement;
    this.resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          this.core.resize(width, height);
        }
      }
    });
    this.resizeObserver.observe(el);
  }
}
