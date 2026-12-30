import { Injectable, inject, computed } from '@angular/core';
import { EpubCoreService } from './epub-core.service';
import { EpubTocItem } from '../models/epub.models';

@Injectable()
export class EpubNavigationService {
  private readonly core = inject(EpubCoreService);

  readonly toc = this.core.toc;
  readonly flatToc = this.core.flatToc;
  readonly activeChapter = this.core.activeChapter;
  readonly location = this.core.location;

  readonly canGoNext = computed(() => {
    const loc = this.core.location();
    return loc ? !loc.atEnd : false;
  });

  readonly canGoPrev = computed(() => {
    const loc = this.core.location();
    return loc ? !loc.atStart : false;
  });

  readonly progressPercentage = this.core.progressPercentage;

  async next(): Promise<void> {
    await this.core.next();
  }

  async prev(): Promise<void> {
    await this.core.prev();
  }

  async goToTocItem(item: EpubTocItem): Promise<void> {
    await this.core.goToHref(item.href);
  }

  async goToChapter(target: string | EpubTocItem): Promise<void> {
    if (typeof target !== 'string') {
      await this.core.goToHref(target.href);
      return;
    }

    const trimmed = target.trim();
    const base = trimmed.split('#')[0];
    const normalized = trimmed.toLowerCase();
    const items = this.core.flatToc();

    const match =
      items.find((item) => item.href === trimmed) ??
      items.find((item) => item.id === trimmed) ??
      items.find((item) => item.href.split('#')[0] === base) ??
      items.find((item) => item.label.trim().toLowerCase() === normalized);

    await this.core.goToHref(match ? match.href : trimmed);
  }

  async goToPercentage(pct: number): Promise<void> {
    await this.core.goToPercentage(pct);
  }

  async goToCfi(cfi: string): Promise<void> {
    await this.core.goToCfi(cfi);
  }
}
