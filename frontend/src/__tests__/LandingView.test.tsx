import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LandingView } from '../components/LandingView';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('LandingView', () => {
  it('creates a room and enters as host', async () => {
    const onEnterRoom = vi.fn();
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ room_id: 'A7K9P2' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    render(<LandingView onEnterRoom={onEnterRoom} />);
    const buttons = screen.getAllByRole('button', { name: /Create Room/i });
    fireEvent.click(buttons[1]);

    await waitFor(() => {
      expect(onEnterRoom).toHaveBeenCalledWith('A7K9P2', 'host');
    });
  });

  it('handles 6-slot OTP paste and joins as listener', () => {
    const onEnterRoom = vi.fn();
    render(<LandingView onEnterRoom={onEnterRoom} />);

    const joinBtn = screen.getByRole('button', { name: 'Join' });
    expect(joinBtn).toBeDisabled();

    const firstSlot = screen.getByLabelText('Room code character 1');
    fireEvent.paste(firstSlot, {
      clipboardData: {
        getData: () => 'x9b2k1',
      },
    });

    expect(joinBtn).toBeEnabled();
    fireEvent.click(joinBtn);
    expect(onEnterRoom).toHaveBeenCalledWith('X9B2K1', 'listener');
  });
});
