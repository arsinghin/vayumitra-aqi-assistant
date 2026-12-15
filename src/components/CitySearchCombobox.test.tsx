// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getUiCopy } from '../data/i18n';
import { INDIAN_CITIES } from '../data/indianCities';
import { clearCitySearchCache } from '../services/citySearchService';
import { CitySearchCombobox } from './CitySearchCombobox';

describe('CitySearchCombobox', () => {
  afterEach(() => {
    clearCitySearchCache();
    vi.restoreAllMocks();
  });

  it('filters local metros, supports keyboard navigation (ArrowDown, ArrowUp, Enter), and clears input', () => {
    const onChooseCity = vi.fn();

    render(
      <CitySearchCombobox
        cities={INDIAN_CITIES}
        selectedCityId="delhi"
        language="en"
        copy={getUiCopy('en')}
        onChooseCity={onChooseCity}
      />,
    );

    const input = screen.getByRole('combobox');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'a' } });

    expect(screen.getByRole('listbox')).toBeInTheDocument();
    const options = screen.getAllByRole('option');
    expect(options.length).toBeGreaterThan(1);

    // ArrowUp wraps to the last suggestion; ArrowDown wraps back to first
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onChooseCity).toHaveBeenCalledTimes(1);
    expect(input).toHaveValue('');
  });

  it('closes suggestions on Escape and outside click, and clears query via clear button', () => {
    const copyHi = getUiCopy('hi');
    render(
      <div>
        <button type="button">Outside Target</button>
        <CitySearchCombobox
          cities={INDIAN_CITIES}
          selectedCityId="delhi"
          language="hi"
          copy={copyHi}
          onChooseCity={vi.fn()}
        />
      </div>,
    );

    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'Delhi' } });
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(screen.getByText(/दिल्ली \(Delhi\)/)).toBeInTheDocument();

    // Outside click dismisses the dropdown
    fireEvent.mouseDown(screen.getByRole('button', { name: 'Outside Target' }));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    // Reopen via ArrowDown and dismiss via Escape
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: copyHi.cityClearSearch }));
    expect(input).toHaveValue('');
  });

  it('shows empty state when remote search finds no matches and alert when remote search fails', async () => {
    const copyEn = getUiCopy('en');
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('Failtown')) {
        return new Response(JSON.stringify({ error: 'Upstream geocoder down' }), {
          status: 502,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ cities: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    render(
      <CitySearchCombobox
        cities={INDIAN_CITIES}
        selectedCityId="delhi"
        language="en"
        copy={copyEn}
        onChooseCity={vi.fn()}
      />,
    );

    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'Zzznowhere' } });

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        expect.stringContaining('Zzznowhere'),
        expect.anything(),
      );
      expect(screen.getByText(copyEn.cityNoResults)).toBeInTheDocument();
    });

    fireEvent.change(input, { target: { value: 'Failtown' } });
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Upstream geocoder down/i);
    });
  });
});
