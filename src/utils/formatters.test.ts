import { describe, expect, it } from 'vitest';
import type { UserProfile } from '../types/airQuality';
import {
  buildProfileHash,
  buildRecommendationCacheKey,
  formatIstHour,
  formatIstTimestamp,
  formatPollutantValue,
  getAqiCacheBucket,
  sanitizeUserInput,
} from './formatters';

const SAMPLE_PROFILE: UserProfile = {
  persona: 'working_commuter',
  commuteMode: 'two_wheeler',
  routineFocus: 'evening',
  hasAirPurifier: false,
  language: 'en',
};

describe('formatters utility', () => {
  it('formats valid ISO timestamps into IST and handles invalid inputs safely', () => {
    expect(formatIstTimestamp('2026-11-24T05:06:00.000Z')).toContain('IST');
    expect(formatIstTimestamp('not-a-date')).toBe('Unavailable (IST)');
    expect(formatIstHour('2026-11-24T05:06:00.000Z')).toMatch(/AM|PM/);
    expect(formatIstHour('invalid')).toBe('--');
  });

  it('formats pollutant concentrations with proper precision and em-dash for null', () => {
    expect(formatPollutantValue('pm25', null)).toBe('—');
    expect(formatPollutantValue('pm25', Number.NaN)).toBe('—');
    expect(formatPollutantValue('co', 1.2345)).toBe('1.23');
    expect(formatPollutantValue('pm25', 8.44)).toBe('8.4');
    expect(formatPollutantValue('pm10', 142.6)).toBe('143');
  });

  it('sanitizes control characters, XML/HTML angle brackets, whitespace, and length', () => {
    const dirty = '  Hello\u0000\u001F <script>alert(1)</script>   world!  ';
    expect(sanitizeUserInput(dirty)).toBe('Hello scriptalert(1)/script world!');
    expect(sanitizeUserInput('a'.repeat(50), 10)).toHaveLength(10);
  });

  it('computes deterministic 10-point AQI cache buckets and recommendation keys', () => {
    expect(getAqiCacheBucket(undefined)).toBe('any');
    expect(getAqiCacheBucket(-20)).toBe(0);
    expect(getAqiCacheBucket(247)).toBe(240);
    expect(getAqiCacheBucket(999)).toBe(500);

    expect(buildProfileHash(SAMPLE_PROFILE)).toBe(
      'working_commuter|two_wheeler|evening|purifier_no',
    );
    expect(buildRecommendationCacheKey('delhi', 'Poor', SAMPLE_PROFILE, 247)).toBe(
      'delhi::Poor::b240::working_commuter|two_wheeler|evening|purifier_no::en',
    );
  });
});
