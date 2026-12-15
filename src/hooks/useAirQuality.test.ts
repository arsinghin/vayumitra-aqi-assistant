// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { INDIAN_CITIES } from '../data/indianCities';
import { clearAqiCache } from '../services/aqiService';
import { useAirQuality } from './useAirQuality';

function aqiJson(pm25: number): Response {
  return new Response(
    JSON.stringify({
      readings: { pm25, pm10: pm25 * 1.5, no2: 35, co: 1.1, o3: 30 },
      hourly: [],
      source: 'Open-Meteo Air Quality',
      measurementTimeIso: '2026-11-27T10:00:00+05:30',
      fetchedAtIso: '2026-11-27T04:30:00.000Z',
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
}

describe('useAirQuality hook', () => {
  afterEach(() => {
    clearAqiCache();
    vi.restoreAllMocks();
  });

  it('loads initial city AQI, bypasses cache on refresh(), and retains stale data if refresh fails', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(aqiJson(95))
      .mockResolvedValueOnce(aqiJson(130))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Temporary sensor timeout' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    const { result } = renderHook(() => useAirQuality('delhi'));
    expect(result.current.loading).toBe(true);

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    expect(result.current.selectedCity.id).toBe('delhi');
    expect(result.current.aqiData?.readings.pm25).toBe(95);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // refresh() forces a fresh network fetch bypassing cache
    act(() => {
      result.current.refresh();
    });
    await waitFor(() => {
      expect(result.current.aqiData?.readings.pm25).toBe(130);
    });
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    // Failed refresh surfaces error while preserving last valid reading
    act(() => {
      result.current.refresh();
    });
    await waitFor(() => {
      expect(result.current.error).toContain('Temporary sensor timeout');
    });
    expect(result.current.aqiData?.readings.pm25).toBe(130);
  });

  it('resolves GPS coordinates via detectLocation and handles permission denied / failure / unsupported', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => aqiJson(65));

    const getCurrentPosition = vi.fn();
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition },
    });

    const { result } = renderHook(() => useAirQuality(INDIAN_CITIES[0]));
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    // Success near Mumbai
    getCurrentPosition.mockImplementationOnce((success: PositionCallback) => {
      success({
        coords: { latitude: 19.08, longitude: 72.88 } as GeolocationCoordinates,
        timestamp: Date.now(),
        toJSON: () => ({}),
      });
    });

    act(() => {
      result.current.detectLocation();
    });
    await waitFor(() => {
      expect(result.current.selectedCity.id).toBe('mumbai');
    });
    expect(result.current.geoError).toBeNull();

    // Permission denied
    getCurrentPosition.mockImplementationOnce(
      (_success: PositionCallback, error: PositionErrorCallback) => {
        error({
          code: 1,
          PERMISSION_DENIED: 1,
          POSITION_UNAVAILABLE: 2,
          TIMEOUT: 3,
          message: 'Denied',
        });
      },
    );
    act(() => {
      result.current.detectLocation();
    });
    expect(result.current.geoError).toMatch(/permission denied/i);

    // Timeout / generic failure
    getCurrentPosition.mockImplementationOnce(
      (_success: PositionCallback, error: PositionErrorCallback) => {
        error({
          code: 3,
          PERMISSION_DENIED: 1,
          POSITION_UNAVAILABLE: 2,
          TIMEOUT: 3,
          message: 'Timeout',
        });
      },
    );
    act(() => {
      result.current.detectLocation();
    });
    expect(result.current.geoError).toMatch(/could not determine/i);

    // Unsupported browser geolocation
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: undefined,
    });
    act(() => {
      result.current.detectLocation();
    });
    expect(result.current.geoError).toMatch(/not supported/i);

    // Selecting a city clears geoError
    act(() => {
      result.current.selectCity(INDIAN_CITIES[3]);
    });
    expect(result.current.geoError).toBeNull();
  });
});
