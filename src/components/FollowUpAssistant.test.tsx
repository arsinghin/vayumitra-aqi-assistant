// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { getUiCopy } from '../data/i18n';
import type { FollowUpMessage } from '../types/airQuality';
import { FollowUpAssistant } from './FollowUpAssistant';

const COPY_EN = getUiCopy('en');

describe('FollowUpAssistant', () => {
  it('enforces minimum question length, submits trimmed input, and triggers quick-ask prompts', () => {
    const onAsk = vi.fn().mockResolvedValue(undefined);

    render(
      <FollowUpAssistant
        messages={[]}
        asking={false}
        askError={null}
        disabled={false}
        copy={COPY_EN}
        onAsk={onAsk}
      />,
    );

    const input = screen.getByLabelText(COPY_EN.qaInputLabel);
    const submitBtn = screen.getByRole('button', { name: COPY_EN.qaSubmitBtn });

    expect(submitBtn).toBeDisabled();

    fireEvent.change(input, { target: { value: 'hi' } });
    expect(submitBtn).toBeDisabled();

    fireEvent.change(input, { target: { value: '  Should I run outdoors at 6 PM?  ' } });
    expect(submitBtn).toBeEnabled();

    fireEvent.click(submitBtn);
    expect(onAsk).toHaveBeenCalledWith('Should I run outdoors at 6 PM?');
    expect(input).toHaveValue('');

    fireEvent.click(screen.getByRole('button', { name: COPY_EN.quickQuestions[0] }));
    expect(onAsk).toHaveBeenCalledWith(COPY_EN.quickQuestions[0]);
  });

  it('renders conversation history, thinking state, and accessible error alerts', () => {
    const messages: FollowUpMessage[] = [
      {
        id: 'm1',
        role: 'user',
        text: 'Is a cloth mask enough?',
        timestampIso: '2026-11-27T08:00:00Z',
      },
      {
        id: 'm2',
        role: 'assistant',
        text: 'Use a well-fitted N95 mask when PM2.5 is elevated.',
        timestampIso: '2026-11-27T08:01:00Z',
      },
    ];

    render(
      <FollowUpAssistant
        messages={messages}
        asking={true}
        askError="Rate limit exceeded."
        disabled={false}
        copy={COPY_EN}
        onAsk={vi.fn().mockResolvedValue(undefined)}
      />,
    );

    expect(screen.getByText('Is a cloth mask enough?')).toBeInTheDocument();
    expect(
      screen.getByText('Use a well-fitted N95 mask when PM2.5 is elevated.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(COPY_EN.qaThinking);
    expect(screen.getByRole('alert')).toHaveTextContent('Rate limit exceeded.');
  });
});
