import { memo, useCallback, useMemo, useState, type ReactNode } from 'react';
import { CalendarCheck, LocateFixed } from 'lucide-react';
import type {
  CommuteMode,
  HouseholdPersona,
  IndianCity,
  RoutineFocus,
  UserProfile,
} from '../types/airQuality';
import type { UiCopy } from '../data/i18n';
import { CitySearchCombobox } from './CitySearchCombobox';

export interface ProfileControlsProps {
  cities: readonly IndianCity[];
  selectedCity: IndianCity;
  profile: UserProfile;
  copy: UiCopy;
  locating: boolean;
  geoError: string | null;
  generating: boolean;
  canGenerate: boolean;
  hasPlan: boolean;
  onSelectCity: (city: IndianCity) => void;
  onDetectLocation: () => void;
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
  onTriggerPlan: () => void;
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
const MAX_DISCOVERED_CITIES = 10;

/**
 * Accessible household personalization panel pairing pan-India city search,
 * quick-select dropdown, geolocation, and household profile controls.
 */
function ProfileControlsComponent({
  cities,
  selectedCity,
  profile,
  copy,
  locating,
  geoError,
  generating,
  canGenerate,
  hasPlan,
  onSelectCity,
  onDetectLocation,
  onUpdateProfile,
  onTriggerPlan,
}: ProfileControlsProps): ReactNode {
  const [discoveredCities, setDiscoveredCities] = useState<IndianCity[]>([]);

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

  const handleChooseFromSearch = useCallback(
    (city: IndianCity): void => {
      if (!cities.some((c) => c.id === city.id)) {
        setDiscoveredCities((prev) =>
          [city, ...prev.filter((c) => c.id !== city.id)].slice(0, MAX_DISCOVERED_CITIES),
        );
      }
      onSelectCity(city);
    },
    [cities, onSelectCity],
  );

  return (
    <section
      aria-labelledby="profile-heading"
      className="bg-white border border-slate-200 rounded-xl p-5 space-y-5"
    >
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <h2 id="profile-heading" className="text-base font-bold text-slate-900">
          {copy.profileHeading}
        </h2>
      </div>

      <div className="space-y-3">
        <CitySearchCombobox
          cities={cities}
          selectedCityId={selectedCity.id}
          language={profile.language}
          copy={copy}
          onChooseCity={handleChooseFromSearch}
        />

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
            aria-busy={locating}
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
          onChange={(e) => {
            const matched = PERSONA_KEYS.find((key) => key === e.target.value);
            if (matched) onUpdateProfile({ persona: matched });
          }}
          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:border-teal-600 transition-colors cursor-pointer"
        >
          {PERSONA_KEYS.map((key) => (
            <option key={key} value={key}>
              {copy.personas[key]}
            </option>
          ))}
        </select>
      </div>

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
          onClick={onTriggerPlan}
          disabled={generating || !canGenerate}
          aria-busy={generating}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap cursor-pointer"
        >
          <CalendarCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            {generating
              ? copy.generatingPlan
              : hasPlan
                ? copy.regeneratePlanBtn
                : copy.generatePlanBtn}
          </span>
        </button>
      </div>
    </section>
  );
}

export const ProfileControls = memo(ProfileControlsComponent);
