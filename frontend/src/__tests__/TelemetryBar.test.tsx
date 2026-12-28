import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TelemetryBar } from '../components/TelemetryBar';

afterEach(() => {
  cleanup();
});

describe('TelemetryBar', () => {
  it('renders connection, ping, drift, host status, and wake lock', () => {
    render(
      <TelemetryBar
        status="connected"
        rttMs={18}
        driftMs={45}
        wakeLockActive={true}
        hostConnected={true}
        isDark={true}
      />
    );

    expect(screen.getByText('connected')).toBeInTheDocument();
    expect(screen.getByText('18ms')).toBeInTheDocument();
    expect(screen.getByText('Drift: +45ms')).toBeInTheDocument();
    expect(screen.getByText('Host: Online')).toBeInTheDocument();
    expect(screen.getByText('Wake Lock')).toBeInTheDocument();
  });

  it('renders negative drift and waiting host cleanly', () => {
    render(
      <TelemetryBar
        status="connecting"
        rttMs={null}
        driftMs={-20}
        wakeLockActive={false}
        hostConnected={false}
      />
    );

    expect(screen.getByText('connecting')).toBeInTheDocument();
    expect(screen.getByText('Drift: -20ms')).toBeInTheDocument();
    expect(screen.getByText('Host: Waiting')).toBeInTheDocument();
    expect(screen.queryByText('Wake Lock')).not.toBeInTheDocument();
  });
});
