import { Injectable, effect, inject, signal } from '@angular/core';
import type Contents from 'epubjs/types/contents';
import { EpubAnnotation, EpubAnnotationType } from '../models/epub.models';
import { EpubCoreService } from './epub-core.service';

export interface EpubHighlightOptions {
  color?: string;
  opacity?: number;
  className?: string;
  data?: Record<string, unknown>;
}

export interface EpubUnderlineOptions {
  color?: string;
  thickness?: number;
  className?: string;
  data?: Record<string, unknown>;
}

export interface EpubAnnotationChangeEvent {
  action: 'added' | 'removed' | 'cleared' | 'loaded';
  annotation?: EpubAnnotation;
  annotations: EpubAnnotation[];
}

const SEARCH_HIGHLIGHT_STYLE_ID = 'ngx-epub-search-highlight-style';
const SEARCH_HIGHLIGHT_NAME = 'ngx-epub-search';
const SEARCH_ACTIVE_HIGHLIGHT_NAME = 'ngx-epub-search-active';

interface CssHighlightRegistryLike {
  set(name: string, highlight: unknown): void;
  delete(name: string): void;
}

interface HighlightConstructorLike {
  new (...ranges: Range[]): unknown;
}
interface MarksPaneMarkLike {
  range?: Range;
  filteredRanges?: () => DOMRect[];
  render?: () => void;
}

interface MarksPaneLike {
  element?: Element;
  marks?: MarksPaneMarkLike[];
  render?: () => void;
}

/**
 * Extracts tight line rects strictly from text nodes intersecting a Range.
 * Prevents marks-pane from dropping individual lines inside a multi-paragraph selection
 * when `range.getClientRects()` also includes the enclosing `<p>` block box.
 */
export function getTextNodeClientRects(range: Range): DOMRect[] {
  const doc = range.commonAncestorContainer.ownerDocument;
  if (!doc) {
    return Array.from(range.getClientRects()).filter((r) => r.width > 0 && r.height > 0);
  }

  const root =
    range.commonAncestorContainer.nodeType === 1
      ? range.commonAncestorContainer
      : range.commonAncestorContainer.parentNode ?? doc.body;

  const rects: DOMRect[] = [];
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node: Node | null = walker.nextNode();

  // Handle the case where commonAncestorContainer is itself a single Text node.
  if (range.commonAncestorContainer.nodeType === 3) {
    const sub = doc.createRange();
    sub.setStart(range.startContainer, range.startOffset);
    sub.setEnd(range.endContainer, range.endOffset);
    return Array.from(sub.getClientRects()).filter((r) => r.width > 0 && r.height > 0);
  }

  while (node) {
    if (node.textContent && node.textContent.trim().length > 0 && range.intersectsNode(node)) {
      const sub = doc.createRange();
      const start = node === range.startContainer ? range.startOffset : 0;
      const end = node === range.endContainer ? range.endOffset : node.textContent.length;
      if (end > start) {
        sub.setStart(node, start);
        sub.setEnd(node, end);
        for (const r of Array.from(sub.getClientRects())) {
          if (r.width > 0 && r.height > 0) {
            rects.push(r);
          }
        }
      }
    }
    node = walker.nextNode();
  }

  return rects.length > 0
    ? rects
    : Array.from(range.getClientRects()).filter((r) => r.width > 0 && r.height > 0);
}

@Injectable()
export class EpubAnnotationService {
  private readonly core = inject(EpubCoreService);
  private contentHookRegistered = false;

  private readonly _annotations = signal<EpubAnnotation[]>([]);
  private readonly _lastClicked = signal<EpubAnnotation | null>(null);
  private readonly _lastChange = signal<EpubAnnotationChangeEvent | null>(null);
  private readonly _defaultHighlightColor = signal('#fde047');
  private readonly _defaultUnderlineColor = signal('#dc2626');

  readonly annotations = this._annotations.asReadonly();
  readonly selectedRange = this.core.selectedRange;
  readonly lastClicked = this._lastClicked.asReadonly();
  readonly lastChange = this._lastChange.asReadonly();
  readonly defaultHighlightColor = this._defaultHighlightColor.asReadonly();
  readonly defaultUnderlineColor = this._defaultUnderlineColor.asReadonly();

  constructor() {
    effect(() => {
      const version = this.core.renditionVersion();
      if (version > 0) {
        this.registerContentHook();
        this.reapplyAll();
      }
    });

    // Keep highlights & underlines aligned to the exact text range whenever typography or size changes.
    effect(() => {
      const layoutVersion = this.core.layoutVersion();
      if (layoutVersion > 0 && this._annotations().length > 0) {
        this.realign();
      }
    });
  }

  setDefaultHighlightColor(color: string): void {
    if (color) {
      this._defaultHighlightColor.set(color);
    }
  }

  setDefaultUnderlineColor(color: string): void {
    if (color) {
      this._defaultUnderlineColor.set(color);
    }
  }

  addHighlight(cfi?: string, options?: EpubHighlightOptions): EpubAnnotation | null {
    const targetCfi = cfi || this.core.selectedRange()?.cfiRange;
    if (!targetCfi) return null;

    const annotation: EpubAnnotation = {
      cfi: targetCfi,
      type: 'highlight',
      className: options?.className ?? 'epub-highlight',
      styles: {
        fill: options?.color ?? this._defaultHighlightColor(),
        'fill-opacity': String(options?.opacity ?? 0.35),
        'mix-blend-mode': 'normal',
      },
      data: options?.data,
    };

    this.applyAnnotation(annotation);
    const updated = [
      ...this._annotations().filter(
        (a) => !(a.cfi === annotation.cfi && a.type === annotation.type),
      ),
      annotation,
    ];
    this._annotations.set(updated);
    this._lastChange.set({
      action: 'added',
      annotation,
      annotations: updated,
    });
    if (!cfi) {
      this.clearSelection();
    }
    return annotation;
  }

  /**
   * Renders a clean bottom-line underline via marks-pane's <line> element.
   * The companion host CSS in EpubViewerComponent suppresses the <rect> box border.
   */
  addUnderline(cfi?: string, options?: EpubUnderlineOptions): EpubAnnotation | null {
    const targetCfi = cfi || this.core.selectedRange()?.cfiRange;
    if (!targetCfi) return null;

    const color = options?.color ?? this._defaultUnderlineColor();
    const thickness = options?.thickness ?? 2;

    const annotation: EpubAnnotation = {
      cfi: targetCfi,
      type: 'underline',
      className: options?.className ?? 'epub-underline',
      styles: {
        stroke: color,
        'stroke-width': String(thickness),
        'stroke-opacity': '1',
        fill: 'none',
        'fill-opacity': '0',
        'mix-blend-mode': 'normal',
      },
      data: {
        ...options?.data,
        color,
        thickness,
      },
    };

    this.applyAnnotation(annotation);
    const updated = [
      ...this._annotations().filter(
        (a) => !(a.cfi === annotation.cfi && a.type === annotation.type),
      ),
      annotation,
    ];
    this._annotations.set(updated);
    this._lastChange.set({
      action: 'added',
      annotation,
      annotations: updated,
    });
    if (!cfi) {
      this.clearSelection();
    }
    return annotation;
  }

  remove(cfi: string, type: EpubAnnotationType): void {
    const existing = this._annotations().find((a) => a.cfi === cfi && a.type === type);
    const rendition = this.core.getRendition();
    rendition?.annotations.remove(cfi, type);
    const updated = this._annotations().filter((a) => !(a.cfi === cfi && a.type === type));
    this._annotations.set(updated);
    if (existing) {
      this._lastChange.set({
        action: 'removed',
        annotation: existing,
        annotations: updated,
      });
    }
  }

  load(items: EpubAnnotation[]): void {
    const rendition = this.core.getRendition();
    if (rendition) {
      for (const annotation of this._annotations()) {
        rendition.annotations.remove(annotation.cfi, annotation.type);
      }
    }
    const copy = [...items];
    this._annotations.set(copy);
    this._lastClicked.set(null);
    this.reapplyAll();
    this._lastChange.set({
      action: 'loaded',
      annotations: copy,
    });
  }

  clear(): void {
    const rendition = this.core.getRendition();
    if (rendition) {
      for (const annotation of this._annotations()) {
        rendition.annotations.remove(annotation.cfi, annotation.type);
      }
    }
    this._annotations.set([]);
    this._lastClicked.set(null);
    this._lastChange.set({
      action: 'cleared',
      annotations: [],
    });
  }

  clearSelection(): void {
    this.core.clearSelection();
  }

  /**
   * Highlights all search matches on the currently displayed page using the native
   * CSS Custom Highlight API — zero SVG overlays, zero DOM mutations, atomic replacement
   * (no duplicate stacking), and automatic alignment across font-size / resize changes.
   */
  setSearchHighlights(cfis: string[], activeCfi?: string): void {
    const rendition = this.core.getRendition();
    if (!rendition) return;

    const rawContents = rendition.getContents() as unknown;
    const contentsList = Array.isArray(rawContents) ? rawContents : rawContents ? [rawContents] : [];
    const uniqueCfis = Array.from(new Set(cfis));

    for (const contents of contentsList) {
      const doc = (contents as Contents | null)?.document;
      const win = doc?.defaultView as
        | (Window & {
            CSS?: { highlights?: CssHighlightRegistryLike };
            Highlight?: HighlightConstructorLike;
          })
        | null;
      if (!doc || !win) continue;

      const registry = win.CSS?.highlights;
      const HighlightCtor = win.Highlight;
      if (!registry || !HighlightCtor) continue;

      // Always clear previous highlights atomically before setting new ones.
      registry.delete(SEARCH_HIGHLIGHT_NAME);
      registry.delete(SEARCH_ACTIVE_HIGHLIGHT_NAME);

      this.ensureSearchHighlightStyles(doc);

      const otherRanges: Range[] = [];
      const activeRanges: Range[] = [];

      for (const cfi of uniqueCfis) {
        try {
          const range = rendition.getRange(cfi);
          if (!range) continue;
          if (activeCfi && cfi === activeCfi) {
            activeRanges.push(range);
          } else {
            otherRanges.push(range);
          }
        } catch {
          // CFI belongs to a different spine section than this iframe.
        }
      }

      if (otherRanges.length > 0) {
        registry.set(SEARCH_HIGHLIGHT_NAME, new HighlightCtor(...otherRanges));
      }
      if (activeRanges.length > 0) {
        registry.set(SEARCH_ACTIVE_HIGHLIGHT_NAME, new HighlightCtor(...activeRanges));
      }
    }
  }

  /** Clears all temporary search highlights from every displayed iframe. */
  clearSearchHighlights(): void {
    const rendition = this.core.getRendition();
    if (!rendition) return;

    const rawContents = rendition.getContents() as unknown;
    const contentsList = Array.isArray(rawContents) ? rawContents : rawContents ? [rawContents] : [];

    for (const contents of contentsList) {
      const win = (contents as Contents | null)?.document?.defaultView as
        | (Window & { CSS?: { highlights?: CssHighlightRegistryLike } })
        | null;
      win?.CSS?.highlights?.delete(SEARCH_HIGHLIGHT_NAME);
      win?.CSS?.highlights?.delete(SEARCH_ACTIVE_HIGHLIGHT_NAME);
    }
  }

  private ensureSearchHighlightStyles(doc: Document): void {
    if (doc.getElementById(SEARCH_HIGHLIGHT_STYLE_ID)) return;
    const head = doc.head ?? doc.documentElement;
    if (!head) return;

    const style = doc.createElement('style');
    style.id = SEARCH_HIGHLIGHT_STYLE_ID;
    style.textContent = `
      ::highlight(${SEARCH_HIGHLIGHT_NAME}) {
        background-color: rgba(251, 146, 60, 0.30);
        color: inherit;
      }
      ::highlight(${SEARCH_ACTIVE_HIGHLIGHT_NAME}) {
        background-color: rgba(249, 115, 22, 0.58);
        color: inherit;
      }
    `;
    head.appendChild(style);
  }

  /** Re-measures annotation overlay marks after font-size, line-height, or viewport changes. */
  realign(): void {
    const rendition = this.core.getRendition();
    if (!rendition) return;

    const rerenderPane = () => {
      const viewsObj = (
        rendition as unknown as {
          views?: () => { all?: () => Array<{ pane?: MarksPaneLike }> } | Array<{ pane?: MarksPaneLike }>;
        }
      ).views?.();
      if (!viewsObj) return;

      // epub.js's `rendition.views()` returns a `Views` wrapper (not an Array) with `.all()` / `.forEach()`.
      const list = Array.isArray(viewsObj)
        ? viewsObj
        : typeof viewsObj.all === 'function'
          ? viewsObj.all()
          : [];

      for (const view of list) {
        const marks = view.pane?.marks;
        if (marks) {
          for (const mark of marks) {
            if (mark.range && !(mark as { __ngxPatched?: boolean }).__ngxPatched) {
              (mark as { __ngxPatched?: boolean }).__ngxPatched = true;
              mark.filteredRanges = () => getTextNodeClientRects(mark.range!);
            }
          }
        }
        view.pane?.render?.();
        // marks-pane hardcodes `stroke="black"` and `stroke-width="1"` directly on each <line>.
        // Copy the parent <g>'s chosen stroke & stroke-width onto every <line> after render.
        const svg = view.pane?.element;
        if (svg) {
          for (const group of Array.from(svg.querySelectorAll('g.epub-underline, g[class*="underline"]'))) {
            const stroke = group.getAttribute('stroke');
            const strokeWidth = group.getAttribute('stroke-width');
            const strokeOpacity = group.getAttribute('stroke-opacity');
            for (const line of Array.from(group.querySelectorAll('line'))) {
              if (stroke && stroke !== 'none') {
                line.setAttribute('stroke', stroke);
                line.style.setProperty('stroke', stroke, 'important');
              }
              if (strokeWidth) {
                line.setAttribute('stroke-width', strokeWidth);
                line.style.setProperty('stroke-width', strokeWidth, 'important');
              }
              if (strokeOpacity) {
                line.setAttribute('stroke-opacity', strokeOpacity);
                line.style.setProperty('stroke-opacity', strokeOpacity, 'important');
              }
              line.setAttribute('stroke-linecap', 'round');
            }
          }
        }
      }
    };

    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        rerenderPane();
        // Second tick catches delayed iframe reflow after font-size / line-height changes.
        requestAnimationFrame(rerenderPane);
      });
    } else {
      rerenderPane();
    }
  }

  private registerContentHook(): void {
    const rendition = this.core.getRendition();
    if (!rendition || this.contentHookRegistered) return;
    this.contentHookRegistered = true;
    rendition.hooks.content.register((_contents: Contents) => {
      this.realign();
    });
    rendition.on('relocated', () => {
      if (this._annotations().length > 0) {
        this.realign();
      }
    });
    rendition.on('resized', () => {
      if (this._annotations().length > 0) {
        this.realign();
      }
    });
  }

  private reapplyAll(): void {
    for (const annotation of this._annotations()) {
      this.applyAnnotation(annotation);
    }
    this.realign();
  }

  private applyAnnotation(annotation: EpubAnnotation): void {
    const rendition = this.core.getRendition();
    if (!rendition) return;

    const onClick = () => this._lastClicked.set(annotation);
    const data = annotation.data ?? {};
    const className =
      annotation.className ??
      (annotation.type === 'highlight' ? 'epub-highlight' : 'epub-underline');
    const styles = annotation.styles ?? {};

    // Always remove any existing mark for this (cfi, type) so re-applying replaces instead of stacking.
    rendition.annotations.remove(annotation.cfi, annotation.type);

    if (annotation.type === 'highlight') {
      rendition.annotations.highlight(annotation.cfi, data, onClick, className, styles);
    } else {
      rendition.annotations.underline(annotation.cfi, data, onClick, className, styles);
    }
    // Patch marks-pane's filteredRanges immediately so multi-paragraph selections underline every line.
    this.realign();
  }
}
