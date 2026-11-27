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

/**
 * Custom hook managing live Indian city AQI telemetry with automatic request
 * cancellation via AbortController, 15-minute memory caching, and geolocation.
 */
export function useAirQuality(
  initialCityOrId: string | IndianCity = 'delhi',
): UseAirQualityResult {
  const initialCity =
    typeof initialCityOrId === 'string'
      ? (INDIAN_CITIES.find((c) => c.id === initialCityOrId) ?? INDIAN_CITIES[0])
      : initialCityOrId;

  const [selectedCity, setSelectedCity] = useState<IndianCity>(initialCity);
  const [refreshCounter, setRefreshCounter] = useState<number>(0);
  const [fetchState, setFetchState] = useState<AirQualityFetchState>({
    requestKey: '',
    data: null,
    error: null,
  });
  const [locating, setLocating] = useState<boolean>(false);
  const [geoError, setGeoError] = useState<string | null>(null);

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

  const selectCity = useCallback((city: IndianCity) => {
    setGeoError(null);
    setSelectedCity(city);
  }, []);

  const refresh = useCallback(() => {
    forceNextRef.current = true;
    setRefreshCounter((c) => c + 1);
  }, []);

  const detectLocation = useCallback(() => {
    setGeoError(null);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError('Browser geolocation is not supported on this device.');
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
          setGeoError('Location permission denied. Please choose a city from the list.');
        } else {
          setGeoError(
            'Could not determine your location. Please select a city manually.',
          );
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
