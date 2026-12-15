import { describe, expect, it } from 'vitest';
import {
  ALLOWED_LANGUAGES,
  isAllowedValue,
  isRecord,
  LruTtlCache,
  normalizeIstIso,
  sanitizeText,
} from './primitives';

describe('shared/primitives', () => {
  it('detects plain records and rejects arrays, null, and primitives', () => {
    expect(isRecord({ ok: true })).toBe(true);
    expect(isRecord(null)).toBe(false);
    expect(isRecord(['a'])).toBe(false);
    expect(isRecord('text')).toBe(false);
    expect(isRecord(42)).toBe(false);
  });

  it('validates domain allowlist values strictly', () => {
    expect(isAllowedValue(ALLOWED_LANGUAGES, 'en')).toBe(true);
    expect(isAllowedValue(ALLOWED_LANGUAGES, 'hi')).toBe(true);
    expect(isAllowedValue(ALLOWED_LANGUAGES, 'fr')).toBe(false);
    expect(isAllowedValue(ALLOWED_LANGUAGES, 123)).toBe(false);
  });

  it('sanitizes control characters, XML delimiters, excess whitespace, and caps length', () => {
    expect(sanitizeText('  Hello\u0000 <script>World</script>   \n\t test  ', 25)).toBe(
      'Hello scriptWorld/script',
    );
    expect(sanitizeText(null, 50)).toBe('');
    expect(sanitizeText(123, 50)).toBe('');
  });

  it('normalizes Open-Meteo local IST timestamps without double-appending offsets', () => {
    expect(normalizeIstIso('2026-11-24T10:00')).toBe('2026-11-24T10:00:00+05:30');
    expect(normalizeIstIso('2026-11-24T10:00:30')).toBe('2026-11-24T10:00:30+05:30');
    expect(normalizeIstIso('2026-11-24T10:00:00Z')).toBe('2026-11-24T10:00:00Z');
    expect(normalizeIstIso('2026-11-24T10:00:00+05:30')).toBe(
      '2026-11-24T10:00:00+05:30',
    );
    expect(normalizeIstIso(undefined)).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('evicts least-recently-used entries and expires stale entries in LruTtlCache', () => {
    const cache = new LruTtlCache<string, number>(2, 1_000);
    const t0 = 10_000;

    cache.set('a', 1, t0);
    cache.set('b', 2, t0);
    // Access 'a' so 'b' becomes least recently used
    expect(cache.get('a', t0 + 100)).toBe(1);

    cache.set('c', 3, t0 + 200);
    expect(cache.size).toBe(2);
    expect(cache.get('b', t0 + 200)).toBeNull();
    expect(cache.get('a', t0 + 200)).toBe(1);
    expect(cache.get('c', t0 + 200)).toBe(3);

    // After TTL passes, entry expires and is pruned
    expect(cache.get('a', t0 + 1_001)).toBeNull();
    expect(cache.get('c', t0 + 1_201)).toBeNull();

    cache.set('d', 4, t0);
    cache.clear();
    expect(cache.size).toBe(0);
  });
});
