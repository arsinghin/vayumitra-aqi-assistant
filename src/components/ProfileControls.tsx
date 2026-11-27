import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { CalendarCheck, Loader2, LocateFixed, MapPin, Search, X } from 'lucide-react';
import type {
  CommuteMode,
  HouseholdPersona,
  IndianCity,
  RoutineFocus,
  UserProfile,
} from '../types/airQuality';
import type { UiCopy } from '../data/i18n';
import { useCitySearch } from '../hooks/useCitySearch';

export interface ProfileControlsProps {
  cities: readonly IndianCity[];
  selectedCity: IndianCity;
  profile: UserProfile;
  copy: UiCopy;
  locating: boolean;
  geoError: string | null;
  generating: boolean;
  onSelectCity: (city: IndianCity) => void;
  onDetectLocation: () => void;
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
  onForceRegenerate: () => void;
}

const PERSONA_KEYS: readonly HouseholdPersona[] = [
  'parents_young_children',
  'senior_citizens',
  'working_commuter',
  'student_athlete',
  'rwa_coordinator',
];

const COMMUTE_KEYS: readonly CommuteMode[] = [
  'car',
  'two_wheeler',
  'metro_transit',
  'walk_cycle',
];

const ROUTINE_KEYS: readonly RoutineFocus[] = ['morning', 'afternoon', 'evening'];
const MAX_CITY_QUERY_LEN = 60;

/**
 * Accessible household personalization panel with live pan-India city search combobox,
 * quick-select city dropdown, browser geolocation, and household profile switches.
 */
export function ProfileControls({
  cities,
  selectedCity,
  profile,
  copy,
  locating,
  geoError,
  generating,
  onSelectCity,
  onDetectLocation,
  onUpdateProfile,
  onForceRegenerate,
}: ProfileControlsProps) {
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
  const [discoveredCities, setDiscoveredCities] = useState<IndianCity[]>([]);

  const comboboxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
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
  }, []);

  useEffect(() => {
    setHighlightedIndex(combinedSuggestions.length > 0 ? 0 : -1);
  }, [combinedSuggestions]);

  const selectOptions = useMemo(() => {
    const list: IndianCity[] = [...cities];
    const ids = new Set(list.map((c) => c.id));

    for (const discovered of discoveredCities) {
      if (!ids.has(discovered.id)) {
        ids.add(discovered.id);
        list.unshift(discovered);
      }
    }

    if (!ids.has(selectedCity.id)) {
      list.unshift(selectedCity);
    }

    return list;
  }, [cities, discoveredCities, selectedCity]);

  const handleChooseSuggestion = (city: IndianCity): void => {
    const isBuiltIn = cities.some((c) => c.id === city.id);
    if (!isBuiltIn) {
      setDiscoveredCities((prev) => {
        const filtered = prev.filter((c) => c.id !== city.id);
        return [city, ...filtered].slice(0, 10);
      });
    }
    onSelectCity(city);
    resetSearch();
    setDropdownOpen(false);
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

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (combinedSuggestions.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % combinedSuggestions.length);
      }
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (combinedSuggestions.length > 0) {
        setHighlightedIndex((prev) =>
          prev <= 0 ? combinedSuggestions.length - 1 : prev - 1,
        );
      }
      return;
    }

    if (event.key === 'Enter' && dropdownOpen && combinedSuggestions.length > 0) {
      event.preventDefault();
      const target =
        highlightedIndex >= 0 && highlightedIndex < combinedSuggestions.length
          ? combinedSuggestions[highlightedIndex]
          : combinedSuggestions[0];
      if (target) {
        handleChooseSuggestion(target);
      }
    }
  };

  const showSuggestionsPanel = dropdownOpen && searchInput.trim().length > 0;
  const activeOptionId =
    showSuggestionsPanel &&
    highlightedIndex >= 0 &&
    highlightedIndex < combinedSuggestions.length
      ? `city-option-${combinedSuggestions[highlightedIndex].id}`
      : undefined;

  return (
    <section
      aria-labelledby="profile-heading"
      className="bg-white border border-slate-200 rounded-xl p-5 space-y-5"
    >
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <h2
          id="profile-heading"
          className="text-base font-bold text-slate-900"
        >
          {copy.profileHeading}
        </h2>
      </div>

      {/* Live Pan-India City Search + Quick Select + Geolocation */}
      <div className="space-y-3">
        <div ref={comboboxRef} className="relative">
          <label
            htmlFor="city-search-input"
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            {copy.citySearchLabel}
          </label>
          <div className="relative">
            {searchingRemote ? (
              <Loader2
                className="w-4 h-4 text-teal-700 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none animate-spin"
                aria-hidden="true"
              />
            ) : (
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
            )}
            <input
              id="city-search-input"
              type="text"
              maxLength={MAX_CITY_QUERY_LEN}
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={showSuggestionsPanel}
              aria-controls="city-search-listbox"
              aria-activedescendant={activeOptionId}
              value={searchInput}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setDropdownOpen(true);
              }}
              onKeyDown={handleKeyDown}
              placeholder={copy.citySearchPlaceholder}
              className="w-full pl-9 pr-8 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-teal-600 transition-colors"
            />
            {searchInput.length > 0 && (
              <button
                type="button"
                aria-label={copy.cityClearSearch}
                onClick={() => {
                  resetSearch();
                  setDropdownOpen(false);
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {showSuggestionsPanel && (
            <div
              id="city-search-listbox"
              role="listbox"
              aria-label={copy.citySearchLabel}
              className="absolute z-30 left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-lg shadow-sm max-h-64 overflow-y-auto divide-y divide-slate-100"
            >
              {combinedSuggestions.map((city, idx) => {
                const isHighlighted = idx === highlightedIndex;
                const isCurrent = city.id === selectedCity.id;
                return (
                  <button
                    key={city.id}
                    id={`city-option-${city.id}`}
                    type="button"
                    role="option"
                    aria-selected={isCurrent}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => handleChooseSuggestion(city)}
                    className={`w-full min-h-[40px] px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isHighlighted
                        ? 'bg-teal-50 text-teal-950'
                        : 'bg-white text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <MapPin
                        className="w-3.5 h-3.5 text-slate-400 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate text-sm font-medium">
                        {profile.language === 'hi' && city.nameHi !== city.name
                          ? `${city.nameHi} (${city.name})`
                          : city.name}
                      </span>
                    </span>
                    <span className="text-xs text-slate-500 shrink-0 truncate max-w-[42%]">
                      {city.state}
                    </span>
                  </button>
                );
              })}

              {searchingRemote && (
                <div className="px-3 py-2.5 text-xs text-slate-500 flex items-center gap-2">
                  <Loader2
                    className="w-3.5 h-3.5 animate-spin text-teal-700"
                    aria-hidden="true"
                  />
                  <span>{copy.citySearching}</span>
                </div>
              )}

              {!searchingRemote && combinedSuggestions.length === 0 && !searchError && (
                <div className="px-3 py-3 text-xs text-slate-500 flex items-center justify-between gap-2">
                  <span>{copy.cityNoResults}</span>
                  <button
                    type="button"
                    onClick={() => {
                      resetSearch();
                      setDropdownOpen(false);
                    }}
                    className="text-teal-700 font-medium hover:underline cursor-pointer whitespace-nowrap"
                  >
                    {copy.cityClearSearch}
                  </button>
                </div>
              )}

              {searchError && (
                <div role="alert" className="px-3 py-2.5 text-xs text-rose-700">
                  {searchError}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="space-y-2.5">
          <div>
            <label
              htmlFor="city-select"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              {copy.citySelectLabel}
            </label>
            <select
              id="city-select"
              value={selectedCity.id}
              onChange={(e) => {
                const match = selectOptions.find((c) => c.id === e.target.value);
                if (match) onSelectCity(match);
              }}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:border-teal-600 transition-colors cursor-pointer"
            >
              {selectOptions.map((city) => (
                <option key={city.id} value={city.id}>
                  {profile.language === 'hi' && city.nameHi !== city.name
                    ? `${city.nameHi} (${city.name})`
                    : `${city.name}, ${city.state}`}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onDetectLocation}
            disabled={locating}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-sm font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            <LocateFixed className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{locating ? copy.locating : copy.useMyLocation}</span>
          </button>
        </div>

        {geoError && (
          <p role="alert" className="text-xs text-rose-700">
            {geoError}
          </p>
        )}
      </div>

      {/* Household Persona */}
      <div>
        <label
          htmlFor="persona-select"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          {copy.personaLabel}
        </label>
        <select
          id="persona-select"
          value={profile.persona}
          onChange={(e) =>
            onUpdateProfile({ persona: e.target.value as HouseholdPersona })
          }
          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:border-teal-600 transition-colors cursor-pointer"
        >
          {PERSONA_KEYS.map((key) => (
            <option key={key} value={key}>
              {copy.personas[key]}
            </option>
          ))}
        </select>
      </div>

      {/* Commute Mode */}
      <fieldset className="space-y-1.5">
        <legend className="text-xs font-semibold text-slate-700">
          {copy.commuteLabel}
        </legend>
        <div className="grid grid-cols-2 gap-2">
          {COMMUTE_KEYS.map((mode) => {
            const active = profile.commuteMode === mode;
            return (
              <button
                key={mode}
                type="button"
                aria-pressed={active}
                onClick={() => onUpdateProfile({ commuteMode: mode })}
                className={`px-3 py-2 text-xs font-medium rounded-lg border text-left transition-colors truncate cursor-pointer ${
                  active
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {copy.commutes[mode]}
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* Routine Window Focus */}
      <fieldset className="space-y-1.5">
        <legend className="text-xs font-semibold text-slate-700">
          {copy.routineLabel}
        </legend>
        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
          {ROUTINE_KEYS.map((focus) => {
            const active = profile.routineFocus === focus;
            return (
              <button
                key={focus}
                type="button"
                aria-pressed={active}
                onClick={() => onUpdateProfile({ routineFocus: focus })}
                className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {copy.routines[focus]}
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* Air Purifier Ownership */}
      <fieldset className="space-y-1.5">
        <legend className="text-xs font-semibold text-slate-700">
          {copy.purifierLabel}
        </legend>
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            aria-pressed={profile.hasAirPurifier}
            onClick={() => onUpdateProfile({ hasAirPurifier: true })}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              profile.hasAirPurifier
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {copy.purifierYes}
          </button>
          <button
            type="button"
            aria-pressed={!profile.hasAirPurifier}
            onClick={() => onUpdateProfile({ hasAirPurifier: false })}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              !profile.hasAirPurifier
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {copy.purifierNo}
          </button>
        </div>
      </fieldset>

      <div className="pt-2 border-t border-slate-100">
        <button
          type="button"
          onClick={onForceRegenerate}
          disabled={generating}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
        >
          <CalendarCheck className="w-4 h-4" aria-hidden="true" />
          <span>{generating ? copy.generatingPlan : copy.generatePlanBtn}</span>
        </button>
      </div>
    </section>
  );
}
