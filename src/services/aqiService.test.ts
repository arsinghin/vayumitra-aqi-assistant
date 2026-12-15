import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAqiCache, fetchLiveAirQuality, normalizeIstIsoString } from './aqiService';
import {
  fetchServerAirQuality,
  validateCoordinates,
} from '../../api/_lib/airQualityHandler';
import { formatIstTimestamp } from '../utils/formatters';
import { ServiceError } from '../utils/safeFetchJson';
import { INDIAN_CITIES } from '../data/indianCities';

const DELHI = INDIAN_CITIES[0];

function mockJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('aqiService (client proxy + server Open-Meteo/OpenAQ aggregator)', () => {
  beforeEach(() => {
    clearAqiCache();
  });

  it('fetches from /api/air-quality, computes Indian NAQI, and caches for 15 minutes', async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      expect(url).toContain('/api/air-quality?');
      expect(url).toContain(`lat=${Number(DELHI.latitude.toFixed(3))}`);
      expect(url).toContain(`lon=${Number(DELHI.longitude.toFixed(3))}`);
      return mockJsonResponse({
        readings: {
          pm25: 145,
          pm10: 260,
          no2: 62,
          co: 1.8,
          o3: 42,
        },
        hourly: [
          {
            timeIso: '2026-11-24T09:00:00+05:30',
            readings: { pm25: 145, pm10: 260, no2: 62, co: 1.8, o3: 42 },
          },
          {
            timeIso: '2026-11-24T10:00:00+05:30',
            readings: { pm25: 130, pm10: 240, no2: 58, co: 1.6, o3: 48 },
          },
        ],
        source: 'Open-Meteo Air Quality',
        measurementTimeIso: '2026-11-24T09:00:00+05:30',
        fetchedAtIso: '2026-11-24T09:00:00+05:30',
      });
    });

    const first = await fetchLiveAirQuality(DELHI, {
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(first.source).toBe('Open-Meteo Air Quality');
    expect(first.fromCache).toBe(false);
    expect(first.readings.pm25).toBe(145);
    expect(first.naqi.category).toBe('Very Poor');
    expect(first.hourlyForecast).toHaveLength(2);
    expect(formatIstTimestamp(first.measurementTimeIso)).toContain('IST');

    const second = await fetchLiveAirQuality(DELHI, {
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    expect(second.fromCache).toBe(true);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('server handler blends OpenAQ v3 station data when OPENAQ_API_KEY is supplied and falls back gracefully on 403', async () => {
    const mergedFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('open-meteo.com')) {
        return mockJsonResponse({
          current: {
            time: '2026-11-24T14:30',
            pm2_5: 95,
            pm10: 180,
            nitrogen_dioxide: 40,
            carbon_monoxide: 1200,
            ozone: 30,
          },
          hourly: { time: [] },
        });
      }
      if (url.includes('openaq.org/v3/locations?')) {
        const headers = init?.headers as Record<string, string>;
        expect(headers['X-API-Key']).toBe('server-secret-openaq');
        return mockJsonResponse({
          results: [
            {
              id: 777,
              name: 'Anand Vihar CPCB',
              sensors: [{ id: 101, parameter: { name: 'pm25', units: 'µg/m³' } }],
            },
          ],
        });
      }
      if (url.includes('openaq.org/v3/locations/777/latest')) {
        return mockJsonResponse({
          results: [
            {
              sensorsId: 101,
              value: 210,
              datetime: { utc: '2026-11-24T09:15:00Z' },
            },
          ],
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const merged = await fetchServerAirQuality(DELHI.latitude, DELHI.longitude, {
      openAqApiKey: 'server-secret-openaq',
      fetchImpl: mergedFetch as unknown as typeof fetch,
    });

    expect(merged.source).toBe('OpenAQ v3 + Open-Meteo');
    expect(merged.stationName).toBe('Anand Vihar CPCB');
    expect(merged.readings.pm25).toBe(210);
    expect(merged.readings.co).toBe(1.2);

    // Now test graceful fallback when OpenAQ returns 403 and some pollutants are null
    const fallbackFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('openaq.org')) {
        return mockJsonResponse({ message: 'Forbidden' }, 403);
      }
      return mockJsonResponse({
        current: {
          time: '2026-11-24T14:30',
          pm2_5: 45,
          pm10: null,
          nitrogen_dioxide: null,
          carbon_monoxide: null,
          ozone: 30,
        },
        hourly: { time: [] },
      });
    });

    const fallback = await fetchServerAirQuality(DELHI.latitude, DELHI.longitude, {
      openAqApiKey: 'invalid-key',
      fetchImpl: fallbackFetch as unknown as typeof fetch,
    });

    expect(fallback.source).toBe('Open-Meteo Air Quality');
    expect(fallback.readings.pm25).toBe(45);
    expect(fallback.readings.pm10).toBeNull();
  });

  it('rejects out-of-range coordinates and normalizes IST timestamps', () => {
    expect(validateCoordinates('28.6139', '77.209')).toEqual({
      latitude: 28.6139,
      longitude: 77.209,
    });
    expect(validateCoordinates('999', '77.209')).toBeNull();
    expect(validateCoordinates('abc', '77.209')).toBeNull();
    expect(validateCoordinates('', '77.209')).toBeNull();

    const normalized = normalizeIstIsoString('2026-11-24T08:30');
    expect(normalized).toBe('2026-11-24T08:30:00+05:30');
    expect(formatIstTimestamp(normalized)).toMatch(/08:30 AM IST/i);
  });

  it('throws a typed ServiceError without fabricating AQI data when /api/air-quality returns HTTP 500', async () => {
    const failingFetch = vi.fn(async () =>
      mockJsonResponse({ error: 'Upstream telemetry failure' }, 500),
    );

    let caught: unknown;
    try {
      await fetchLiveAirQuality(DELHI, {
        fetchImpl: failingFetch as unknown as typeof fetch,
        forceRefresh: true,
      });
    } catch (err: unknown) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(ServiceError);
    if (caught instanceof ServiceError) {
      expect(caught.code).toBe('HTTP_ERROR');
      expect(caught.status).toBe(500);
      expect(caught.retryable).toBe(true);
      expect(caught.message).toMatch(/Upstream telemetry failure/i);
    }
  });

  it('coalesces concurrent identical city fetches and keeps shared request alive if one waiter aborts', async () => {
    let resolveFetch!: (res: Response) => void;
    const globalFetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    );

    const controller1 = new AbortController();
    const controller2 = new AbortController();

    const p1 = fetchLiveAirQuality(DELHI, { signal: controller1.signal });
    const p2 = fetchLiveAirQuality(DELHI, { signal: controller2.signal });

    expect(globalFetchSpy).toHaveBeenCalledTimes(1);

    controller1.abort();
    await expect(p1).rejects.toThrow();

    resolveFetch(
      mockJsonResponse({
        readings: { pm25: 80, pm10: 140, no2: 32, co: 0.9, o3: 28 },
        hourly: [],
        source: 'Open-Meteo Air Quality',
        measurementTimeIso: '2026-11-24T09:00:00+05:30',
        fetchedAtIso: '2026-11-24T09:00:00+05:30',
      }),
    );

    const data = await p2;
    expect(data.readings.pm25).toBe(80);
    globalFetchSpy.mockRestore();
  });
});
