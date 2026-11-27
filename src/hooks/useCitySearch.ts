import { useCallback, useEffect, useMemo, useState } from 'react';
import type { IndianCity } from '../types/airQuality';
import { searchIndianCitiesLive } from '../services/citySearchService';

const SEARCH_DEBOUNCE_MS = 280;
const MAX_SUGGESTIONS = 10;

function cityDedupeKey(city: IndianCity): string {
  return `${city.name.trim().toLowerCase()}|${city.state.trim().toLowerCase()}`;
}

/**
 * Filters built-in cities and merges remote pan-India geocoding matches without
 * duplicating city/state pairs.
 */
export function mergeCitySuggestions(
  localCities: readonly IndianCity[],
  remoteCities: readonly IndianCity[],
  rawQuery: string,
): IndianCity[] {
  const q = rawQuery.trim().toLowerCase();
  const localMatches = !q
    ? localCities
    : localCities.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.state.toLowerCase().includes(q) ||
          c.nameHi.includes(q),
      );

  const merged: IndianCity[] = [];
  const seen = new Set<string>();

  for (const city of localMatches) {
    const key = cityDedupeKey(city);
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(city);
    }
  }

  for (const city of remoteCities) {
    const key = cityDedupeKey(city);
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(city);
    }
  }

  return merged.slice(0, MAX_SUGGESTIONS);
}

export interface UseCitySearchResult {
  searchInput: string;
  setSearchInput: (value: string) => void;
  combinedSuggestions: IndianCity[];
  searchingRemote: boolean;
  searchError: string | null;
  resetSearch: () => void;
}

/**
 * Custom hook encapsulating debounced live pan-India city search, AbortController
 * cancellation of stale requests, and local/remote suggestion deduplication.
 */
export function useCitySearch(
  localCities: readonly IndianCity[],
  fallbackErrorText: string,
): UseCitySearchResult {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [remoteResults, setRemoteResults] = useState<IndianCity[]>([]);
  const [searchingRemote, setSearchingRemote] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (debouncedQuery.length < 2) {
      setRemoteResults([]);
      setSearchingRemote(false);
      setSearchError(null);
      return;
    }

    const controller = new AbortController();
    setSearchingRemote(true);
    setSearchError(null);

    searchIndianCitiesLive(debouncedQuery, { signal: controller.signal })
      .then((results) => {
        if (!controller.signal.aborted) {
          setRemoteResults(results);
          setSearchingRemote(false);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const message =
          err instanceof Error && err.message.trim()
            ? err.message
            : fallbackErrorText;
        setSearchError(message);
        setRemoteResults([]);
        setSearchingRemote(false);
      });

    return () => {
      controller.abort();
    };
  }, [debouncedQuery, fallbackErrorText]);

  const combinedSuggestions = useMemo(
    () => mergeCitySuggestions(localCities, remoteResults, searchInput),
    [localCities, remoteResults, searchInput],
  );

  const resetSearch = useCallback(() => {
    setSearchInput('');
    setDebouncedQuery('');
    setRemoteResults([]);
    setSearchError(null);
  }, []);

  return {
    searchInput,
    setSearchInput,
    combinedSuggestions,
    searchingRemote,
    searchError,
    resetSearch,
  };
}
