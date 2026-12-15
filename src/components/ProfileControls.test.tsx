// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { getUiCopy } from '../data/i18n';
import { INDIAN_CITIES } from '../data/indianCities';
import type { IndianCity, UserProfile } from '../types/airQuality';
import { ProfileControls } from './ProfileControls';

const BASE_PROFILE: UserProfile = {
  persona: 'parents_young_children',
  commuteMode: 'car',
  routineFocus: 'morning',
  hasAirPurifier: true,
  language: 'en',
};

describe('ProfileControls', () => {
  it('updates city, persona, commute, routine focus, purifier toggle, and triggers plan generation', () => {
    const copy = getUiCopy('en');
    const onSelectCity = vi.fn();
    const onDetectLocation = vi.fn();
    const onUpdateProfile = vi.fn();
    const onTriggerPlan = vi.fn();

    render(
      <ProfileControls
        cities={INDIAN_CITIES}
        selectedCity={INDIAN_CITIES[0]}
        profile={BASE_PROFILE}
        copy={copy}
        locating={false}
        geoError={null}
        generating={false}
        canGenerate={true}
        hasPlan={false}
        onSelectCity={onSelectCity}
        onDetectLocation={onDetectLocation}
        onUpdateProfile={onUpdateProfile}
        onTriggerPlan={onTriggerPlan}
      />,
    );

    fireEvent.change(screen.getByLabelText(copy.citySelectLabel), {
      target: { value: 'mumbai' },
    });
    expect(onSelectCity).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'mumbai', name: 'Mumbai' }),
    );

    fireEvent.click(screen.getByRole('button', { name: copy.useMyLocation }));
    expect(onDetectLocation).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByLabelText(copy.personaLabel), {
      target: { value: 'senior_citizens' },
    });
    expect(onUpdateProfile).toHaveBeenCalledWith({ persona: 'senior_citizens' });

    fireEvent.click(screen.getByRole('button', { name: copy.commutes.metro_transit }));
    expect(onUpdateProfile).toHaveBeenCalledWith({ commuteMode: 'metro_transit' });

    fireEvent.click(screen.getByRole('button', { name: copy.routines.evening }));
    expect(onUpdateProfile).toHaveBeenCalledWith({ routineFocus: 'evening' });

    fireEvent.click(screen.getByRole('button', { name: copy.purifierNo }));
    expect(onUpdateProfile).toHaveBeenCalledWith({ hasAirPurifier: false });

    fireEvent.click(screen.getByRole('button', { name: copy.generatePlanBtn }));
    expect(onTriggerPlan).toHaveBeenCalledTimes(1);
  });

  it('includes a custom selected city in dropdown options, renders geoError alerts, and disables button while generating', () => {
    const copy = getUiCopy('en');
    const kochi: IndianCity = {
      id: 'in-kochi',
      name: 'Kochi',
      nameHi: 'कोच्चि',
      state: 'Kerala',
      latitude: 9.9312,
      longitude: 76.2673,
    };

    render(
      <ProfileControls
        cities={INDIAN_CITIES}
        selectedCity={kochi}
        profile={BASE_PROFILE}
        copy={copy}
        locating={true}
        geoError="Location permission denied."
        generating={true}
        canGenerate={true}
        hasPlan={true}
        onSelectCity={vi.fn()}
        onDetectLocation={vi.fn()}
        onUpdateProfile={vi.fn()}
        onTriggerPlan={vi.fn()}
      />,
    );

    expect(screen.getByLabelText(copy.citySelectLabel)).toHaveValue('in-kochi');
    expect(screen.getByRole('alert')).toHaveTextContent('Location permission denied.');
    expect(screen.getByRole('button', { name: copy.locating })).toBeDisabled();
    expect(screen.getByRole('button', { name: copy.generatingPlan })).toBeDisabled();
  });
});
