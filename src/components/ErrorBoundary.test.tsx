// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { ErrorBoundary } from './ErrorBoundary';

describe('ErrorBoundary component', () => {
  it('catches child render crashes and recovers when Reload View is clicked', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    let shouldThrow = true;
    function CrashingChild(): ReactNode {
      if (shouldThrow) {
        throw new Error('Simulated UI render failure');
      }
      return <p>Healthy workspace view</p>;
    }

    render(
      <ErrorBoundary>
        <CrashingChild />
      </ErrorBoundary>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
    expect(screen.getByText('Simulated UI render failure')).toBeInTheDocument();

    shouldThrow = false;
    fireEvent.click(screen.getByRole('button', { name: /Reload View/i }));
    expect(screen.getByText('Healthy workspace view')).toBeInTheDocument();

    consoleErrorSpy.mockRestore();
  });
});
