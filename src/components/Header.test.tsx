// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { getUiCopy } from '../data/i18n';
import { GITHUB_REPO_URL, Header } from './Header';

describe('Header component', () => {
  it('renders the GitHub source link with secure external target attributes', () => {
    render(
      <Header
        copy={getUiCopy('en')}
        refreshing={false}
        showIndoorCare={false}
        theme="light"
        onRefresh={vi.fn()}
        onToggleTheme={vi.fn()}
      />,
    );

    const githubLink = screen.getByRole('link', {
      name: /View source code on GitHub/i,
    });
    expect(githubLink).toHaveAttribute('href', GITHUB_REPO_URL);
    expect(githubLink).toHaveAttribute('target', '_blank');
    expect(githubLink).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('renders accessible theme toggle state and fires onToggleTheme on click', () => {
    const onToggleTheme = vi.fn();
    const { rerender } = render(
      <Header
        copy={getUiCopy('en')}
        refreshing={false}
        showIndoorCare={false}
        theme="light"
        onRefresh={vi.fn()}
        onToggleTheme={onToggleTheme}
      />,
    );

    const darkBtn = screen.getByRole('button', { name: /Switch to dark mode/i });
    expect(darkBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(darkBtn);
    expect(onToggleTheme).toHaveBeenCalledTimes(1);

    rerender(
      <Header
        copy={getUiCopy('en')}
        refreshing={false}
        showIndoorCare={true}
        theme="dark"
        onRefresh={vi.fn()}
        onToggleTheme={onToggleTheme}
      />,
    );

    const lightBtn = screen.getByRole('button', { name: /Switch to light mode/i });
    expect(lightBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('link', { name: /Indoor Care/i })).toBeInTheDocument();
  });

  it('localizes GitHub and theme toggle labels when Hindi is active', () => {
    const copyHi = getUiCopy('hi');
    render(
      <Header
        copy={copyHi}
        refreshing={false}
        showIndoorCare={false}
        theme="light"
        onRefresh={vi.fn()}
        onToggleTheme={vi.fn()}
      />,
    );

    expect(screen.getByRole('link', { name: copyHi.githubSourceLabel })).toHaveAttribute(
      'href',
      GITHUB_REPO_URL,
    );
    expect(
      screen.getByRole('button', { name: copyHi.switchToDarkMode }),
    ).toBeInTheDocument();
  });
});
