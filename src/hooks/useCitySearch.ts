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

interface RemoteSearchState {
  query: string;
  results: IndianCity[];
  error: string | null;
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
  const [remoteState, setRemoteState] = useState<RemoteSearchState>({
    query: '',
    results: [],
    error: null,
  });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (debouncedQuery.length < 2) {
      return;
    }

    const controller = new AbortController();

    searchIndianCitiesLive(debouncedQuery, { signal: controller.signal })
      .then((results) => {
        if (!controller.signal.aborted) {
          setRemoteState({ query: debouncedQuery, results, error: null });
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const message =
          err instanceof Error && err.message.trim() ? err.message : fallbackErrorText;
        setRemoteState({ query: debouncedQuery, results: [], error: message });
      });

    return () => {
      controller.abort();
    };
  }, [debouncedQuery, fallbackErrorText]);

  const activeQuery = debouncedQuery.length >= 2 ? debouncedQuery : '';
  const hasSettled = activeQuery.length === 0 || remoteState.query === activeQuery;
  const searchingRemote = activeQuery.length >= 2 && !hasSettled;
  const activeRemoteResults = useMemo(
    () => (activeQuery.length >= 2 && hasSettled ? remoteState.results : []),
    [activeQuery, hasSettled, remoteState.results],
  );
  const searchError = activeQuery.length >= 2 && hasSettled ? remoteState.error : null;

  const combinedSuggestions = useMemo(
    () => mergeCitySuggestions(localCities, activeRemoteResults, searchInput),
    [localCities, activeRemoteResults, searchInput],
  );

  const resetSearch = useCallback(() => {
    setSearchInput('');
    setDebouncedQuery('');
    setRemoteState({ query: '', results: [], error: null });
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
