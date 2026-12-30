import { Directive, computed, inject, input } from '@angular/core';
import { EpubNavigationService } from '../services/epub-navigation.service';
import { EpubViewerComponent } from '../components/epub-viewer/epub-viewer.component';

/**
 * Advances to the next page on click and auto-disables at the end of the book.
 * Pass a template ref (`[epubNext]="reader"`) when placed outside `<epub-viewer>`.
 */
@Directive({
  selector: '[epubNext]',
  standalone: true,
  host: {
    '[attr.disabled]': '!navigation()?.canGoNext() || null',
    '(click)': 'navigation()?.next()',
  },
})
export class EpubNextDirective {
  readonly viewer = input<EpubViewerComponent | '' | undefined>(undefined, { alias: 'epubNext' });
  private readonly injected = inject(EpubNavigationService, { optional: true });

  protected readonly navigation = computed(() => {
    const viewer = this.viewer();
    return viewer ? viewer.navigation : this.injected;
  });
}
