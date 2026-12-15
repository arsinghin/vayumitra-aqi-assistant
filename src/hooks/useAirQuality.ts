import { useCallback, useEffect, useRef, useState } from 'react';
import type { AirQualityData, IndianCity } from '../types/airQuality';
import { INDIAN_CITIES, resolveCityFromCoords } from '../data/indianCities';
import { fetchLiveAirQuality } from '../services/aqiService';

const GEO_TIMEOUT_MS = 8_000;
const GEO_MAX_AGE_MS = 5 * 60 * 1000;

export interface UseAirQualityResult {
  selectedCity: IndianCity;
  aqiData: AirQualityData | null;
  loading: boolean;
  locating: boolean;
  error: string | null;
  geoError: string | null;
  selectCity: (city: IndianCity) => void;
  refresh: () => void;
  detectLocation: () => void;
}

interface AirQualityFetchState {
  requestKey: string;
  data: AirQualityData | null;
  error: string | null;
}

export interface GeoErrorMessages {
  unsupported: string;
  denied: string;
  failed: string;
}

const DEFAULT_GEO_MESSAGES: GeoErrorMessages = {
  unsupported: 'Browser geolocation is not supported on this device.',
  denied: 'Location permission denied. Please choose a city from the list.',
  failed: 'Could not determine your location. Please select a city manually.',
};

type GeoErrorCode = 'unsupported' | 'denied' | 'failed';

/**
 * Custom hook managing live Indian city AQI telemetry with automatic request
 * cancellation via AbortController, 15-minute memory caching, and geolocation.
 */
export function useAirQuality(
  initialCityOrId: string | IndianCity = 'delhi',
  geoMessages: GeoErrorMessages = DEFAULT_GEO_MESSAGES,
): UseAirQualityResult {
  const [selectedCity, setSelectedCity] = useState<IndianCity>(() =>
    typeof initialCityOrId === 'string'
      ? (INDIAN_CITIES.find((c) => c.id === initialCityOrId) ?? INDIAN_CITIES[0])
      : initialCityOrId,
  );
  const [refreshCounter, setRefreshCounter] = useState<number>(0);
  const [fetchState, setFetchState] = useState<AirQualityFetchState>({
    requestKey: '',
    data: null,
    error: null,
  });
  const [locating, setLocating] = useState<boolean>(false);
  const [geoErrorCode, setGeoErrorCode] = useState<GeoErrorCode | null>(null);

  const forceNextRef = useRef<boolean>(false);
  const activeRequestKey = `${selectedCity.id}:${refreshCounter}`;

  useEffect(() => {
    const controller = new AbortController();
    const shouldForce = forceNextRef.current;
    forceNextRef.current = false;

    fetchLiveAirQuality(selectedCity, {
      signal: controller.signal,
      forceRefresh: shouldForce,
    })
      .then((data) => {
        if (!controller.signal.aborted) {
          setFetchState({ requestKey: activeRequestKey, data, error: null });
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to fetch live air quality readings right now.';
        setFetchState((prev) => ({
          requestKey: activeRequestKey,
          data: prev.data,
          error: message,
        }));
      });

    return () => {
      controller.abort();
    };
  }, [selectedCity, activeRequestKey]);

  const loading = fetchState.requestKey !== activeRequestKey;
  const error = fetchState.requestKey === activeRequestKey ? fetchState.error : null;
  const aqiData = fetchState.data;
  const geoError = geoErrorCode ? geoMessages[geoErrorCode] : null;

  const selectCity = useCallback((city: IndianCity) => {
    setGeoErrorCode(null);
    setSelectedCity(city);
  }, []);

  const refresh = useCallback(() => {
    forceNextRef.current = true;
    setRefreshCounter((c) => c + 1);
  }, []);

  const detectLocation = useCallback(() => {
    setGeoErrorCode(null);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoErrorCode('unsupported');
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const resolved = resolveCityFromCoords(
          position.coords.latitude,
          position.coords.longitude,
        );
        setSelectedCity(resolved);
        setLocating(false);
      },
      (geoErr) => {
        setLocating(false);
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setGeoErrorCode('denied');
        } else {
          setGeoErrorCode('failed');
        }
      },
      {
        enableHighAccuracy: false,
        timeout: GEO_TIMEOUT_MS,
        maximumAge: GEO_MAX_AGE_MS,
      },
    );
  }, []);

  return {
    selectedCity,
    aqiData,
    loading,
    locating,
    error,
    geoError,
    selectCity,
    refresh,
    detectLocation,
  };
}
