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

/**
 * Custom hook managing live Indian city AQI telemetry with automatic request
 * cancellation via AbortController, 15-minute memory caching, and geolocation.
 */
export function useAirQuality(initialCityId = 'delhi'): UseAirQualityResult {
  const initialCity =
    INDIAN_CITIES.find((c) => c.id === initialCityId) ?? INDIAN_CITIES[0];

  const [selectedCity, setSelectedCity] = useState<IndianCity>(initialCity);
  const [aqiData, setAqiData] = useState<AirQualityData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [locating, setLocating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [refreshCounter, setRefreshCounter] = useState<number>(0);

  const forceNextRef = useRef<boolean>(false);

  useEffect(() => {
    const controller = new AbortController();
    const shouldForce = forceNextRef.current;
    forceNextRef.current = false;

    setLoading(true);
    setError(null);

    fetchLiveAirQuality(selectedCity, {
      signal: controller.signal,
      forceRefresh: shouldForce,
    })
      .then((data) => {
        if (!controller.signal.aborted) {
          setAqiData(data);
          setLoading(false);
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
        setError(message);
        setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [selectedCity, refreshCounter]);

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
          setGeoError(
            'Location permission denied. Please choose a city from the list.',
          );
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
