import { TestBed } from '@angular/core/testing';
import { PLATFORM_ID } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import { EpubCoreService } from './epub-core.service';
import { EpubNavigationService } from './epub-navigation.service';
import {
  EpubThemeService,
  BUILT_IN_THEMES,
  MIN_FONT_SIZE,
  MAX_FONT_SIZE,
} from './epub-theme.service';
import { EpubAnnotationService } from './epub-annotation.service';
import { EpubSearchService } from './epub-search.service';

describe('EpubCoreService (SSR safety & signals)', () => {
  it('returns false and never crashes when opening on server platform', async () => {
    TestBed.configureTestingModule({
      providers: [
        EpubCoreService,
        { provide: PLATFORM_ID, useValue: 'server' },
      ],
    });
    const core = TestBed.inject(EpubCoreService);
    const result = await core.open('sample.epub');

    expect(result).toBe(false);
    expect(core.isLoaded()).toBe(false);
    expect(core.currentLocation()).toBeNull();
    expect(core.progressPercentage()).toBe(0);
    expect(core.activeChapter()).toBeNull();
    expect(core.toc()).toEqual([]);
    expect(core.flatToc()).toEqual([]);
  });
});

describe('EpubThemeService', () => {
  it('clamps font size and line height, and toggles dark mode', () => {
    TestBed.configureTestingModule({
      providers: [EpubCoreService, EpubThemeService],
    });
    const theme = TestBed.inject(EpubThemeService);

    expect(theme.currentTheme()).toBe('light');
    theme.toggleDarkMode();
    expect(theme.currentTheme()).toBe('dark');
    theme.setTheme('sepia');
    expect(theme.currentTheme()).toBe('sepia');

    theme.setFontSize(10);
    expect(theme.fontSize()).toBe(MIN_FONT_SIZE);
    theme.setFontSize(999);
    expect(theme.fontSize()).toBe(MAX_FONT_SIZE);

    theme.setFontFamily('Georgia, serif');
    expect(theme.fontFamily()).toBe('Georgia, serif');
    theme.resetFontFamily();
    expect(theme.fontFamily()).toBe('');

    theme.setLineHeight(0.5);
    expect(theme.lineHeight()).toBe(1.0);
    theme.setLineHeight(3.5);
    expect(theme.lineHeight()).toBe(2.5);
    theme.setLineHeight(null);
    expect(theme.lineHeight()).toBeNull();
  });

  it('replaces a single <style> element when switching light -> dark -> light -> sepia', () => {
    TestBed.configureTestingModule({
      providers: [EpubCoreService, EpubThemeService],
    });
    const theme = TestBed.inject(EpubThemeService);
    const doc = document.implementation.createHTMLDocument('chapter');

    theme.injectThemeIntoDocument(doc, BUILT_IN_THEMES['light']);
    theme.injectThemeIntoDocument(doc, BUILT_IN_THEMES['dark']);
    theme.injectThemeIntoDocument(doc, BUILT_IN_THEMES['light']);
    theme.injectThemeIntoDocument(doc, BUILT_IN_THEMES['sepia']);

    const styles = doc.querySelectorAll('#ngx-epub-active-theme');
    expect(styles).toHaveLength(1);
    expect(styles[0].getAttribute('data-ngx-epub-theme')).toBe('sepia');
    expect(styles[0].textContent).toContain('#f5efe0');
    expect(styles[0].textContent).toContain('#433422');
  });
});

describe('EpubNavigationService', () => {
  it('delegates goToChapter to core.goToHref with fallback', async () => {
    TestBed.configureTestingModule({
      providers: [EpubCoreService, EpubNavigationService],
    });
    const core = TestBed.inject(EpubCoreService);
    const nav = TestBed.inject(EpubNavigationService);
    const spy = vi.spyOn(core, 'goToHref').mockResolvedValue();

    await nav.goToChapter('chapter-1.xhtml');
    expect(spy).toHaveBeenCalledWith('chapter-1.xhtml');
  });
});

describe('EpubAnnotationService', () => {
  it('creates visible bottom-line underline and emits added/removed change events', () => {
    TestBed.configureTestingModule({
      providers: [EpubCoreService, EpubAnnotationService],
    });
    const annotations = TestBed.inject(EpubAnnotationService);

    const ul = annotations.addUnderline('epubcfi(/6/4!/4/2/1:0,/4/2/1:5)', {
      color: '#dc2626',
      thickness: 2,
    });

    expect(ul).not.toBeNull();
    expect(ul?.type).toBe('underline');
    expect(ul?.styles?.['stroke']).toBe('#dc2626');
    expect(ul?.styles?.['stroke-opacity']).toBe('1');
    expect(ul?.styles?.['stroke-width']).toBe('2');
    expect(ul?.styles?.['fill']).toBe('none');
    expect(annotations.annotations()).toHaveLength(1);
    expect(annotations.lastChange()?.action).toBe('added');
    expect(annotations.lastChange()?.annotation?.cfi).toBe('epubcfi(/6/4!/4/2/1:0,/4/2/1:5)');

    annotations.remove('epubcfi(/6/4!/4/2/1:0,/4/2/1:5)', 'underline');
    expect(annotations.annotations()).toHaveLength(0);
    expect(annotations.lastChange()?.action).toBe('removed');
  });

  it('realigns marks-pane using epub.js Views wrapper (.all())', async () => {
    TestBed.configureTestingModule({
      providers: [EpubCoreService, EpubAnnotationService],
    });
    const core = TestBed.inject(EpubCoreService);
    const annotations = TestBed.inject(EpubAnnotationService);

    const paneRender = vi.fn();
    const fakeRendition = {
      views: () => ({ all: () => [{ pane: { render: paneRender } }] }),
    };
    vi.spyOn(core, 'getRendition').mockReturnValue(fakeRendition as any);

    annotations.realign();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

    expect(paneRender).toHaveBeenCalled();
  });
});

describe('EpubSearchService', () => {
  it('clears results for empty query', async () => {
    TestBed.configureTestingModule({
      providers: [EpubCoreService, EpubSearchService],
    });
    const search = TestBed.inject(EpubSearchService);

    const results = await search.search('   ');
    expect(results).toEqual([]);
    expect(search.results()).toEqual([]);
    expect(search.isSearching()).toBe(false);
  });
});
