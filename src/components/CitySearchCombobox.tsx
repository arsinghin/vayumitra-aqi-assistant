import {
  memo,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { Loader2, MapPin, Search, X } from 'lucide-react';
import type { IndianCity, LanguageCode } from '../types/airQuality';
import type { UiCopy } from '../data/i18n';
import { useCitySearch } from '../hooks/useCitySearch';

const MAX_CITY_QUERY_LEN = 60;

export interface CitySearchComboboxProps {
  cities: readonly IndianCity[];
  selectedCityId: string;
  language: LanguageCode;
  copy: UiCopy;
  onChooseCity: (city: IndianCity) => void;
}

/**
 * Accessible WAI-ARIA combobox for live pan-India city search with keyboard navigation
 * (ArrowUp, ArrowDown, Enter, Escape) and outside-click dismissal.
 */
function CitySearchComboboxComponent({
  cities,
  selectedCityId,
  language,
  copy,
  onChooseCity,
}: CitySearchComboboxProps): ReactNode {
  const {
    searchInput,
    setSearchInput,
    combinedSuggestions,
    searchingRemote,
    searchError,
    resetSearch,
  } = useCitySearch(cities, copy.citySearchError);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const comboboxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!dropdownOpen) {
      return;
    }
    function handleOutsideClick(event: MouseEvent): void {
      if (
        comboboxRef.current &&
        event.target instanceof Node &&
        !comboboxRef.current.contains(event.target)
      ) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [dropdownOpen]);

  const safeHighlightedIndex =
    combinedSuggestions.length === 0
      ? -1
      : highlightedIndex >= 0 && highlightedIndex < combinedSuggestions.length
        ? highlightedIndex
        : 0;

  const selectSuggestion = (city: IndianCity): void => {
    onChooseCity(city);
    resetSearch();
    setDropdownOpen(false);
    setHighlightedIndex(0);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (!dropdownOpen && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      setDropdownOpen(true);
      return;
    }
    if (event.key === 'Escape') {
      setDropdownOpen(false);
      return;
    }
    if (event.key === 'ArrowDown' && combinedSuggestions.length > 0) {
      event.preventDefault();
      setHighlightedIndex((safeHighlightedIndex + 1) % combinedSuggestions.length);
      return;
    }
    if (event.key === 'ArrowUp' && combinedSuggestions.length > 0) {
      event.preventDefault();
      setHighlightedIndex(
        safeHighlightedIndex <= 0
          ? combinedSuggestions.length - 1
          : safeHighlightedIndex - 1,
      );
      return;
    }
    if (event.key === 'Enter' && dropdownOpen && combinedSuggestions.length > 0) {
      event.preventDefault();
      const target =
        safeHighlightedIndex >= 0 && safeHighlightedIndex < combinedSuggestions.length
          ? combinedSuggestions[safeHighlightedIndex]
          : combinedSuggestions[0];
      if (target) {
        selectSuggestion(target);
      }
    }
  };

  const showSuggestions = dropdownOpen && searchInput.trim().length > 0;
  const activeOptionId =
    showSuggestions &&
    safeHighlightedIndex >= 0 &&
    safeHighlightedIndex < combinedSuggestions.length
      ? `city-option-${combinedSuggestions[safeHighlightedIndex].id}`
      : undefined;

  return (
    <div ref={comboboxRef} className="relative">
      <label
        htmlFor="city-search-input"
        className="block text-xs font-semibold text-ink-secondary mb-1.5"
      >
        {copy.citySearchLabel}
      </label>
      <div className="relative">
        {searchingRemote ? (
          <Loader2
            className="w-4 h-4 text-accent absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none animate-spin"
            aria-hidden="true"
          />
        ) : (
          <Search
            className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
        )}
        <input
          id="city-search-input"
          type="text"
          maxLength={MAX_CITY_QUERY_LEN}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showSuggestions}
          aria-controls="city-search-listbox"
          aria-activedescendant={activeOptionId}
          aria-busy={searchingRemote}
          value={searchInput}
          onFocus={() => setDropdownOpen(true)}
          onChange={(e) => {
            setSearchInput(e.target.value);
            setDropdownOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={copy.citySearchPlaceholder}
          className="w-full pl-9 pr-8 py-2 text-sm bg-canvas border border-line-strong rounded-lg text-ink placeholder:text-ink-muted focus:bg-card focus:border-accent-border transition-colors"
        />
        {searchInput.length > 0 && (
          <button
            type="button"
            aria-label={copy.cityClearSearch}
            onClick={() => {
              resetSearch();
              setDropdownOpen(false);
            }}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-ink-muted hover:text-ink rounded cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {showSuggestions && (
        <div
          id="city-search-listbox"
          role="listbox"
          aria-label={copy.citySearchLabel}
          className="absolute z-30 left-0 right-0 mt-1.5 bg-card border border-line-strong rounded-lg shadow-sm dark:shadow-lg dark:shadow-black/40 max-h-64 overflow-y-auto divide-y divide-line"
        >
          {combinedSuggestions.map((city, idx) => (
            <button
              key={city.id}
              id={`city-option-${city.id}`}
              type="button"
              role="option"
              aria-selected={city.id === selectedCityId}
              onMouseEnter={() => setHighlightedIndex(idx)}
              onClick={() => selectSuggestion(city)}
              className={`w-full min-h-[40px] px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                idx === safeHighlightedIndex
                  ? 'bg-selected text-ink'
                  : 'bg-card text-ink hover:bg-subtle'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <MapPin
                  className="w-3.5 h-3.5 text-ink-muted shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate text-sm font-medium">
                  {language === 'hi' && city.nameHi !== city.name
                    ? `${city.nameHi} (${city.name})`
                    : city.name}
                </span>
              </span>
              <span className="text-xs text-ink-muted shrink-0 truncate max-w-[42%]">
                {city.state}
              </span>
            </button>
          ))}

          {searchingRemote && (
            <div className="px-3 py-2.5 text-xs text-ink-muted flex items-center gap-2">
              <Loader2
                className="w-3.5 h-3.5 animate-spin text-accent"
                aria-hidden="true"
              />
              <span>{copy.citySearching}</span>
            </div>
          )}

          {!searchingRemote && combinedSuggestions.length === 0 && !searchError && (
            <div className="px-3 py-3 text-xs text-ink-muted flex items-center justify-between gap-2">
              <span>{copy.cityNoResults}</span>
              <button
                type="button"
                onClick={() => {
                  resetSearch();
                  setDropdownOpen(false);
                }}
                className="text-accent font-medium hover:underline cursor-pointer whitespace-nowrap"
              >
                {copy.cityClearSearch}
              </button>
            </div>
          )}

          {searchError && (
            <div role="alert" className="px-3 py-2.5 text-xs text-naqi-verypoor-ink">
              {searchError}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export const CitySearchCombobox = memo(CitySearchComboboxComponent);
