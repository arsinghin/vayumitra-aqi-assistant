/**
 * Shared pure runtime primitives and domain allowlists used by both the
 * browser client (`src/`) and server handlers (`api/`, `server.ts`).
 * Keep this module strictly environment-agnostic (no DOM or Node-only APIs).
 */

export const PRODUCTION_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'";

export const ALLOWED_PERSONAS = new Set([
  'parents_young_children',
  'senior_citizens',
  'working_commuter',
  'student_athlete',
  'rwa_coordinator',
] as const);

export const ALLOWED_COMMUTES = new Set([
  'car',
  'two_wheeler',
  'metro_transit',
  'walk_cycle',
] as const);

export const ALLOWED_ROUTINES = new Set(['morning', 'afternoon', 'evening'] as const);
export const ALLOWED_LANGUAGES = new Set(['en', 'hi'] as const);
export const ALLOWED_NAQI_CATEGORIES = new Set([
  'Good',
  'Satisfactory',
  'Moderate',
  'Poor',
  'Very Poor',
  'Severe',
] as const);
export const ALLOWED_DOMINANT_LABELS = new Set([
  'PM2.5',
  'PM10',
  'NO₂',
  'CO',
  'O₃',
] as const);

export type SharedPersona =
  | 'parents_young_children'
  | 'senior_citizens'
  | 'working_commuter'
  | 'student_athlete'
  | 'rwa_coordinator';

export type SharedCommute = 'car' | 'two_wheeler' | 'metro_transit' | 'walk_cycle';
export type SharedRoutine = 'morning' | 'afternoon' | 'evening';
export type SharedLanguage = 'en' | 'hi';
export type SharedNaqiCategory =
  'Good' | 'Satisfactory' | 'Moderate' | 'Poor' | 'Very Poor' | 'Severe';

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isAllowedValue<T extends string>(
  allowed: ReadonlySet<T>,
  value: unknown,
): value is T {
  return typeof value === 'string' && (allowed as ReadonlySet<string>).has(value);
}

/**
 * Strips ASCII control characters and XML/HTML angle-bracket delimiters (<, >),
 * collapses excess whitespace, and caps output length.
 */
export function sanitizeText(raw: unknown, maxLength: number): string {
  if (typeof raw !== 'string') {
    return '';
  }
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

/**
 * Normalizes Open-Meteo local IST timestamps ("2026-11-24T10:00") into explicit
 * ISO 8601 strings with +05:30 offset so formatting is consistent across timezones.
 */
export function normalizeIstIso(timeStr: string | undefined): string {
  if (!timeStr) {
    return new Date().toISOString();
  }
  if (/[Zz]|[+-]\d{2}:\d{2}$/.test(timeStr)) {
    return timeStr;
  }
  return `${timeStr}:00+05:30`.replace(/(\d{2}:\d{2}:\d{2}):00\+05:30$/, '$1+05:30');
}

interface CacheEntry<V> {
  value: V;
  expiresAt: number | null;
}

/**
 * Bounded LRU cache with optional per-cache TTL expiration.
 * Refreshes recency on hit and evicts the least-recently-used key when full.
 */
export class LruTtlCache<K, V> {
  private readonly store = new Map<K, CacheEntry<V>>();
  private readonly maxEntries: number;
  private readonly ttlMs: number | null;

  constructor(maxEntries: number, ttlMs: number | null = null) {
    this.maxEntries = maxEntries;
    this.ttlMs = ttlMs;
  }

  get(key: K, now = Date.now()): V | null {
    const entry = this.store.get(key);
    if (!entry) {
      return null;
    }
    if (entry.expiresAt !== null && entry.expiresAt <= now) {
      this.store.delete(key);
      return null;
    }
    // Refresh LRU recency
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  set(key: K, value: V, now = Date.now()): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    const expiresAt = this.ttlMs !== null ? now + this.ttlMs : null;
    this.store.set(key, { value, expiresAt });
  }

  clear(): void {
    this.store.clear();
  }

  get size(): number {
    return this.store.size;
  }
}
