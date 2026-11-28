// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { getUiCopy } from '../data/i18n';
import { INDIAN_CITIES } from '../data/indianCities';
import { CitySearchCombobox } from './CitySearchCombobox';

describe('CitySearchCombobox', () => {
  it('filters local metros, supports keyboard navigation (ArrowDown + Enter), and clears input', () => {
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
    fireEvent.change(input, { target: { value: 'Mu' } });

    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Mumbai/i })).toBeInTheDocument();

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onChooseCity).toHaveBeenCalledTimes(1);
    expect(onChooseCity.mock.calls[0]?.[0]?.id).toBe('mumbai');
    expect(input).toHaveValue('');
  });

  it('closes suggestions on Escape and clears query via the clear button', () => {
    const copyHi = getUiCopy('hi');
    render(
      <CitySearchCombobox
        cities={INDIAN_CITIES}
        selectedCityId="delhi"
        language="hi"
        copy={copyHi}
        onChooseCity={vi.fn()}
      />,
    );

    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'Delhi' } });
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(screen.getByText(/दिल्ली \(Delhi\)/)).toBeInTheDocument();

    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: copyHi.cityClearSearch }));
    expect(input).toHaveValue('');
  });
});
