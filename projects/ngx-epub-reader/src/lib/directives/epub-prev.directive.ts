import { Directive, computed, inject, input } from '@angular/core';
import { EpubNavigationService } from '../services/epub-navigation.service';
import { EpubViewerComponent } from '../components/epub-viewer/epub-viewer.component';

/**
 * Navigates to the previous page on click and auto-disables at the start of the book.
 * Pass a template ref (`[epubPrev]="reader"`) when placed outside `<epub-viewer>`.
 */
@Directive({
  selector: '[epubPrev]',
  standalone: true,
  host: {
    '[attr.disabled]': '!navigation()?.canGoPrev() || null',
    '(click)': 'navigation()?.prev()',
  },
})
export class EpubPrevDirective {
  readonly viewer = input<EpubViewerComponent | '' | undefined>(undefined, { alias: 'epubPrev' });
  private readonly injected = inject(EpubNavigationService, { optional: true });

  protected readonly navigation = computed(() => {
    const viewer = this.viewer();
    return viewer ? viewer.navigation : this.injected;
  });
}
