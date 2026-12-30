import { Component, signal, computed } from '@angular/core';
import { EpubReaderComponent } from 'ngx-epub-reader/ui';
import type {
  EpubSource,
  EpubMetadata,
  EpubTheme,
  EpubThemeName,
  EpubBookmark,
  EpubAnnotation,
  EpubReaderConfig,
  EpubFlowMode,
  EpubSpreadMode,
  EpubTocItem,
} from 'ngx-epub-reader';

const BOOKMARKS_KEY_PREFIX = 'ngx-epub-reader:bookmarks:';
const ANNOTATIONS_KEY_PREFIX = 'ngx-epub-reader:annotations:';
const LOCATIONS_KEY_PREFIX = 'ngx-epub-reader:locations:';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [EpubReaderComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  readonly bookSource = signal<EpubSource | null>(null);
  readonly cachedLocations = signal<string | null>(null);
  readonly theme = signal<EpubThemeName>('light');
  readonly fontSize = signal(100);
  readonly fontFamily = signal('');
  readonly lineHeight = signal<number | null>(null);
  readonly highlightColor = signal('#fde047');
  readonly underlineColor = signal('#dc2626');
  readonly flow = signal<EpubFlowMode>('paginated');
  readonly spread = signal<EpubSpreadMode>('auto');
  readonly currentProgress = signal(0);
  readonly currentChapter = signal<EpubTocItem | null>(null);
  readonly isBookLoading = signal(false);
  readonly bookmarks = signal<EpubBookmark[]>([]);
  readonly savedAnnotations = signal<EpubAnnotation[]>([]);
  readonly customThemes = signal<EpubTheme[]>([]);
  readonly dragging = signal(false);

  // Custom theme builder state
  readonly customThemeOpen = signal(false);
  readonly draftThemeName = signal('ocean');
  readonly draftBg = signal('#0f172a');
  readonly draftText = signal('#e2e8f0');
  readonly draftHeading = signal('#f8fafc');
  readonly draftLink = signal('#38bdf8');
  readonly draftHighlight = signal('#fde047');
  readonly draftUnderline = signal('#dc2626');
  private readonly customShellVars = new Map<string, Record<string, string>>();

  readonly readerConfig = computed<EpubReaderConfig>(() => ({
    flow: this.flow(),
    spread: this.spread(),
    showAnnotationColors: false,
    cachedLocations: this.cachedLocations(),
    initialAnnotations: this.savedAnnotations(),
    customThemes: this.customThemes(),
  }));

  private activeBookKey: string | null = null;

  openSampleBook(): void {
    this.prepareBook('sample.epub');
    this.bookSource.set('sample.epub');
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) this.openFile(file);
    input.value = '';
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    const file = event.dataTransfer?.files[0];
    if (file) this.openFile(file);
  }

  onBookReady(meta: EpubMetadata): void {
    const key = meta.identifier || meta.title || this.activeBookKey;
    if (!key) return;
    if (key !== this.activeBookKey) {
      this.activeBookKey = key;
      this.loadStoredState(key);
    }
  }

  persistBookmarks(): void {
    if (!this.activeBookKey || typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(BOOKMARKS_KEY_PREFIX + this.activeBookKey, JSON.stringify(this.bookmarks()));
    } catch {
      // Ignore storage quota errors in demo mode.
    }
  }

  onLocationsReady(locationsJson: string): void {
    if (!this.activeBookKey || typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(LOCATIONS_KEY_PREFIX + this.activeBookKey, locationsJson);
    } catch {
      // Ignore storage quota errors if book locations JSON is large.
    }
  }

  onAnnotationsChange(items: EpubAnnotation[]): void {
    if (!this.activeBookKey || typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(ANNOTATIONS_KEY_PREFIX + this.activeBookKey, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors in demo mode.
    }
  }

  onAnnotationClicked(_annotation: EpubAnnotation): void {
    // Hook ready for custom note/delete popovers.
  }

  toggleFlow(): void {
    this.flow.update((mode) => (mode === 'paginated' ? 'scrolled' : 'paginated'));
  }

  reset(): void {
    this.bookSource.set(null);
    this.cachedLocations.set(null);
    this.bookmarks.set([]);
    this.savedAnnotations.set([]);
    this.customThemeOpen.set(false);
    this.activeBookKey = null;
  }

  applyCustomTheme(event: Event): void {
    event.preventDefault();
    const name = this.draftThemeName().trim();
    if (!name) return;

    const bg = this.draftBg().trim() || '#0f172a';
    const text = this.draftText().trim() || '#e2e8f0';
    const heading = this.draftHeading().trim() || text;
    const link = this.draftLink().trim() || '#38bdf8';

    const customTheme: EpubTheme = {
      name,
      styles: {
        body: {
          'background-color': `${bg} !important`,
          color: `${text} !important`,
        },
        'p, li, div, span, blockquote, td, th, dt, dd': {
          color: `${text} !important`,
        },
        a: { color: `${link} !important` },
        'h1, h2, h3, h4, h5, h6': { color: `${heading} !important` },
      },
    };

    const surfaceElevated = `color-mix(in srgb, ${text} 6%, ${bg})`;
    const mutedInk = `color-mix(in srgb, ${text} 68%, ${bg})`;
    const hoverBg = `color-mix(in srgb, ${link} 18%, ${bg})`;
    const borderCol = `color-mix(in srgb, ${text} 16%, transparent)`;
    const accentHover = `color-mix(in srgb, ${link} 85%, ${text})`;

    this.customShellVars.set(name, {
      // Demo host shell vars (Custom Theme modal, Change Book button, landing screen)
      '--bg': bg,
      '--surface': surfaceElevated,
      '--surface-soft': `color-mix(in srgb, ${text} 10%, ${bg})`,
      '--ink': text,
      '--ink-muted': mutedInk,
      '--border': borderCol,
      '--accent': link,
      '--accent-hover': accentHover,
      '--accent-ink': bg,
      // <epub-reader> library vars
      '--epub-bg': bg,
      '--epub-surface': surfaceElevated,
      '--epub-surface-elevated': surfaceElevated,
      '--epub-fg': text,
      '--epub-fg-muted': mutedInk,
      '--epub-accent': link,
      '--epub-accent-fg': bg,
      '--epub-hover': hoverBg,
      '--epub-border': borderCol,
    });

    this.customThemes.update((list) => [...list.filter((t) => t.name !== name), customTheme]);
    this.highlightColor.set(this.draftHighlight().trim() || '#fde047');
    this.underlineColor.set(this.draftUnderline().trim() || '#dc2626');
    this.theme.set(name);
    this.customThemeOpen.set(false);
  }

  activeCustomStyles(): Record<string, string> | null {
    return this.customShellVars.get(this.theme()) ?? null;
  }

  private openFile(file: File): void {
    this.prepareBook(file.name);
    this.bookSource.set(file);
  }

  private prepareBook(key: string): void {
    this.activeBookKey = key;
    this.loadStoredState(key);
  }

  private loadStoredState(key: string): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const savedBookmarks = localStorage.getItem(BOOKMARKS_KEY_PREFIX + key);
      this.bookmarks.set(savedBookmarks ? JSON.parse(savedBookmarks) : []);
      const savedAnns = localStorage.getItem(ANNOTATIONS_KEY_PREFIX + key);
      this.savedAnnotations.set(savedAnns ? JSON.parse(savedAnns) : []);
      this.cachedLocations.set(localStorage.getItem(LOCATIONS_KEY_PREFIX + key));
    } catch {
      this.bookmarks.set([]);
      this.savedAnnotations.set([]);
      this.cachedLocations.set(null);
    }
  }
}
