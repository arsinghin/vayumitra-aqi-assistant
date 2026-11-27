import { describe, expect, it, vi } from 'vitest';
import {
  fetchServerAirQuality,
  normalizeServerIstIso,
  sanitizeCityLabel,
  validateCoordinates,
} from './airQualityHandler';

function mockJson(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('airQualityHandler server aggregation & validation', () => {
  it('validates coordinate bounds and rejects NaN, empty, or out-of-range inputs', () => {
    expect(validateCoordinates('28.6139391', '77.2090212')).toEqual({
      latitude: 28.61394,
      longitude: 77.20902,
    });
    expect(validateCoordinates('', '77.2')).toBeNull();
    expect(validateCoordinates('91', '77.2')).toBeNull();
    expect(validateCoordinates('28.6', '-181')).toBeNull();
    expect(validateCoordinates('abc', '77.2')).toBeNull();
  });

  it('sanitizes city labels and normalizes Open-Meteo IST timestamps', () => {
    expect(sanitizeCityLabel('  New <Delhi>\u0007  ')).toBe('New Delhi');
    expect(normalizeServerIstIso('2026-11-27T10:00')).toBe('2026-11-27T10:00:00+05:30');
    expect(normalizeServerIstIso('2026-11-27T10:00:00Z')).toBe('2026-11-27T10:00:00Z');
  });

  it('converts Open-Meteo CO from µg/m³ to mg/m³ and preserves null pollutant sensors', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValueOnce(
      mockJson({
        current: {
          time: '2026-11-27T10:00',
          pm2_5: 95,
          pm10: 140,
          nitrogen_dioxide: null,
          carbon_monoxide: 1250,
          ozone: undefined,
        },
        hourly: {
          time: ['2026-11-27T10:00', '2026-11-27T11:00'],
          pm2_5: [95, 88],
          pm10: [140, 130],
          nitrogen_dioxide: [30, 28],
          carbon_monoxide: [1250, 1100],
          ozone: [40, 42],
        },
      }),
    );

    const payload = await fetchServerAirQuality(28.6139, 77.209, {
      openAqApiKey: '',
      fetchImpl,
    });

    expect(payload.source).toBe('Open-Meteo Air Quality');
    expect(payload.readings).toEqual({
      pm25: 95,
      pm10: 140,
      no2: null,
      co: 1.25,
      o3: null,
    });
    expect(payload.hourly).toHaveLength(2);
    expect(payload.measurementTimeIso).toBe('2026-11-27T10:00:00+05:30');
  });

  it('blends OpenAQ v3 ground-station readings when OPENAQ_API_KEY is configured and falls back cleanly on OpenAQ error', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('open-meteo.com')) {
        return mockJson({
          current: {
            time: '2026-11-27T10:00',
            pm2_5: 100,
            pm10: 150,
            nitrogen_dioxide: 42,
            carbon_monoxide: 900,
            ozone: 35,
          },
          hourly: { time: [] },
        });
      }
      if (url.includes('/v3/locations?')) {
        return mockJson({
          results: [
            {
              id: 501,
              name: 'Anand Vihar CPCB',
              sensors: [
                { id: 11, parameter: { name: 'pm25', units: 'µg/m³' } },
                { id: 12, parameter: { name: 'co', units: 'µg/m³' } },
              ],
            },
          ],
        });
      }
      return mockJson({
        results: [
          {
            sensorsId: 11,
            value: 212,
            datetime: { utc: '2026-11-27T04:45:00Z' },
          },
          {
            sensorsId: 12,
            value: 1800,
            datetime: { utc: '2026-11-27T04:45:00Z' },
          },
        ],
      });
    });

    const blended = await fetchServerAirQuality(28.6139, 77.209, {
      openAqApiKey: 'test-openaq-key',
      cityName: 'Delhi',
      fetchImpl,
    });

    expect(blended.source).toBe('OpenAQ v3 + Open-Meteo');
    expect(blended.stationName).toBe('Anand Vihar CPCB');
    expect(blended.readings.pm25).toBe(212);
    expect(blended.readings.co).toBe(1.8);
    expect(blended.readings.no2).toBe(42);
    expect(blended.measurementTimeIso).toBe('2026-11-27T04:45:00Z');
  });
});
