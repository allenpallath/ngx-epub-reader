import { Injectable, inject, signal } from '@angular/core';
import { EpubSearchResult } from '../models/epub.models';
import { EpubCoreService } from './epub-core.service';

interface SearchableSection {
  href: string;
  load(loader: (path: string) => Promise<unknown>): Promise<unknown>;
  find(query: string): Array<{ cfi: string; excerpt: string }>;
  unload(): void;
}

@Injectable()
export class EpubSearchService {
  private readonly core = inject(EpubCoreService);
  private searchId = 0;

  private readonly _results = signal<EpubSearchResult[]>([]);
  private readonly _isSearching = signal(false);
  private readonly _query = signal('');

  readonly results = this._results.asReadonly();
  readonly isSearching = this._isSearching.asReadonly();
  readonly query = this._query.asReadonly();

  async search(rawQuery: string): Promise<EpubSearchResult[]> {
    const q = rawQuery.trim();
    this._query.set(q);
    if (!q) {
      this.clear();
      return [];
    }

    const book = this.core.getBook();
    if (!book) return [];

    const id = ++this.searchId;
    this._isSearching.set(true);
    this._results.set([]);

    try {
      await book.ready;
      if (id !== this.searchId) return [];

      const tocLabels = new Map(
        this.core.flatToc().map((item) => [item.href.split('#')[0], item.label]),
      );
      const sections =
        (book.spine as unknown as { spineItems?: SearchableSection[] }).spineItems ?? [];
      const found: EpubSearchResult[] = [];

      for (const section of sections) {
        if (id !== this.searchId) return [];
        try {
          await section.load(book.load.bind(book));
          const matches = section.find(q) ?? [];
          const baseHref = section.href.split('#')[0];
          const sectionLabel = tocLabels.get(baseHref) ?? section.href;

          for (const match of matches) {
            found.push({
              cfi: match.cfi,
              excerpt: match.excerpt,
              sectionLabel,
              sectionHref: section.href,
            });
          }
        } finally {
          section.unload();
        }
      }

      if (id === this.searchId) {
        this._results.set(found);
      }
      return found;
    } finally {
      if (id === this.searchId) {
        this._isSearching.set(false);
      }
    }
  }

  clear(): void {
    this.searchId++;
    this._results.set([]);
    this._query.set('');
    this._isSearching.set(false);
  }
}
