// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  THEME_STORAGE_KEY,
  applyThemeToDocument,
  resolveInitialTheme,
  useTheme,
} from './useTheme';

type MediaChangeListener = (event: MediaQueryListEvent) => void;

function mockMatchMedia(initialMatches: boolean): {
  triggerChange: (matches: boolean) => void;
} {
  let currentMatches = initialMatches;
  const listeners = new Set<MediaChangeListener>();

  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn((query: string) => ({
      get matches() {
        return currentMatches;
      },
      media: query,
      onchange: null,
      addEventListener: (_event: string, listener: MediaChangeListener) => {
        listeners.add(listener);
      },
      removeEventListener: (_event: string, listener: MediaChangeListener) => {
        listeners.delete(listener);
      },
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });

  return {
    triggerChange(matches: boolean) {
      currentMatches = matches;
      const event = { matches } as MediaQueryListEvent;
      for (const listener of listeners) {
        listener(event);
      }
    },
  };
}

describe('useTheme hook', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    document.documentElement.style.colorScheme = '';
    document.head.innerHTML = '<meta name="theme-color" content="#f6f4ef" />';
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('defaults to the OS color scheme when no explicit theme is stored', () => {
    mockMatchMedia(true);
    expect(resolveInitialTheme()).toBe('dark');

    const { result } = renderHook(() => useTheme());
    expect(result.current.theme).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(
      document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
    ).toBe('#1b1a18');
  });

  it('honors a stored localStorage override over the OS preference', () => {
    mockMatchMedia(true);
    window.localStorage.setItem(THEME_STORAGE_KEY, 'light');

    const { result } = renderHook(() => useTheme());
    expect(result.current.theme).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(
      document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
    ).toBe('#f6f4ef');
  });

  it('toggles between light and dark and persists the explicit override', () => {
    mockMatchMedia(false);

    const { result } = renderHook(() => useTheme());
    expect(result.current.theme).toBe('light');

    act(() => {
      result.current.toggleTheme();
    });

    expect(result.current.theme).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    act(() => {
      result.current.toggleTheme();
    });

    expect(result.current.theme).toBe('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('tracks live OS theme changes until the user sets an explicit override', () => {
    const media = mockMatchMedia(false);
    const { result } = renderHook(() => useTheme());

    expect(result.current.theme).toBe('light');

    act(() => {
      media.triggerChange(true);
    });
    expect(result.current.theme).toBe('dark');

    act(() => {
      result.current.setTheme('light');
    });
    expect(result.current.theme).toBe('light');

    act(() => {
      media.triggerChange(true);
    });
    expect(result.current.theme).toBe('light');
  });

  it('applies document class and theme-color metadata cleanly', () => {
    applyThemeToDocument('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(
      document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
    ).toBe('#1b1a18');

    applyThemeToDocument('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(
      document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
    ).toBe('#f6f4ef');
  });

  it('keeps toggleTheme callback identity stable across theme flips to preserve memoized children', () => {
    mockMatchMedia(false);
    const { result } = renderHook(() => useTheme());
    const initialToggle = result.current.toggleTheme;

    act(() => {
      result.current.toggleTheme();
    });

    expect(result.current.theme).toBe('dark');
    expect(result.current.toggleTheme).toBe(initialToggle);
  });

  it('pre-paint public/theme-init.js applies dark class and theme-color before React mounts', () => {
    const scriptSource = readFileSync(resolve('public/theme-init.js'), 'utf-8');
    const runBootScript = new Function(scriptSource) as () => void;

    mockMatchMedia(true);
    runBootScript();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(
      document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
    ).toBe('#1b1a18');

    window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
    runBootScript();
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(
      document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
    ).toBe('#f6f4ef');
  });
});
