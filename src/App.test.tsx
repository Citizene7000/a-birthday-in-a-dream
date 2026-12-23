import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { START, rawConfig, serve } from './test/fixtures';

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => vi.unstubAllGlobals());

async function mount(now: number, body: unknown = rawConfig()) {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  vi.setSystemTime(now);
  serve(body);
  const view = render(<App />);
  await act(async () => void (await vi.advanceTimersByTimeAsync(50)));
  return view;
}

describe('App: which experience is shown', () => {
  it('shows the countdown, with the exact wording from the JSON, before the birthday', async () => {
    const body = rawConfig();
    body.countdown.title = 'Sắp tới rồi…';
    body.countdown.subtitle = 'Một ngày đặc biệt đang chờ cậu.';
    await mount(START - (24 * 86_400_000 + 17 * 60_000 + 50_000), body);

    expect(screen.getByTestId('countdown-scene')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Sắp tới rồi…' })).toBeInTheDocument();
    expect(screen.getByText('Một ngày đặc biệt đang chờ cậu.')).toBeInTheDocument();
    expect(screen.queryByTestId('birthday-experience')).not.toBeInTheDocument();

    expect(screen.getByTestId('countdown-days')).toHaveAttribute('data-value', '24');
    expect(screen.getByTestId('countdown-hours')).toHaveAttribute('data-value', '0');
    expect(screen.getByTestId('countdown-minutes')).toHaveAttribute('data-value', '17');
    expect(screen.getByTestId('countdown-seconds')).toHaveAttribute('data-value', '50');
  });

  it('shows the birthday at the exact start time', async () => {
    await mount(START);
    expect(screen.getByTestId('birthday-experience')).toHaveAttribute('data-status', 'CLOSED');
    expect(screen.queryByTestId('countdown-scene')).not.toBeInTheDocument();
  });

  it('shows the birthday, never the countdown, long afterwards', async () => {
    await mount(START + 400 * 86_400_000);
    expect(screen.getByTestId('birthday-experience')).toBeInTheDocument();
    expect(screen.queryByTestId('countdown-scene')).not.toBeInTheDocument();
  });

  it('counts down each second', async () => {
    await mount(START - 65_000);
    expect(screen.getByTestId('countdown-minutes')).toHaveAttribute('data-value', '1');
    await act(async () => void (await vi.advanceTimersByTimeAsync(3000)));
    expect(screen.getByTestId('countdown-seconds')).toHaveAttribute('data-value', '2');
  });

  it('moves into the birthday when the countdown reaches zero, with no reload', async () => {
    await mount(START - 2000);
    expect(screen.getByTestId('countdown-scene')).toBeInTheDocument();
    await act(async () => void (await vi.advanceTimersByTimeAsync(2200)));
    expect(screen.getByTestId('birthday-experience')).toBeInTheDocument();
    expect(screen.getByTestId('bloom')).toBeInTheDocument();
  });

  it('skips the countdown scene when countdown.enabled is false', async () => {
    const body = rawConfig();
    body.countdown.enabled = false;
    await mount(START - 86_400_000, body);
    expect(screen.getByTestId('birthday-experience')).toBeInTheDocument();
  });

  it('still shows the birthday after a refresh (a second mount) once it has begun', async () => {
    const first = await mount(START + 1000);
    first.unmount();
    vi.setSystemTime(START - 5 * 86_400_000); // a wrong clock must not matter
    render(<App />);
    await act(async () => void (await vi.advanceTimersByTimeAsync(50)));
    expect(screen.getByTestId('birthday-experience')).toBeInTheDocument();
  });
});

describe('App: the envelope', () => {
  it('opens once, however many times it is tapped', async () => {
    await mount(START + 1000);
    const envelope = screen.getByRole('button', { name: /open your birthday envelope/i });
    fireEvent.click(envelope);
    fireEvent.click(envelope);
    fireEvent.click(envelope);
    expect(screen.getByTestId('birthday-experience')).toHaveAttribute('data-status', 'OPENING');
    expect(envelope).toBeDisabled();
  });

  it('shows the recipient only on the envelope', async () => {
    await mount(START + 1000);
    expect(within(screen.getByTestId('envelope-scene')).getByText(/For A Special Person/)).toBeInTheDocument();
  });

  it('leaves the name off when none is configured', async () => {
    const body = rawConfig();
    body.recipient.name = '';
    await mount(START + 1000, body);
    expect(screen.queryByText(/^For\b/)).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/undefined|null|NaN/);
  });
});

describe('App: configuration errors', () => {
  const showsError = async (body: unknown, raw = false) => {
    vi.useFakeTimers();
    vi.setSystemTime(START - 1000);
    serve(body, { raw });
    render(<App />);
    await act(async () => void (await vi.advanceTimersByTimeAsync(50)));
    const card = screen.getByTestId('config-error');
    expect(card).toBeInTheDocument();
    expect(screen.queryByTestId('countdown-scene')).not.toBeInTheDocument();
    expect(screen.queryByTestId('birthday-experience')).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/undefined|null|NaN|at \w+ \(|\.tsx?:\d+/);
    return card;
  };

  it('explains an impossible date to the person who made the page', async () => {
    const body = rawConfig();
    body.birthday.date = '2027-02-30';
    expect(await showsError(body)).toHaveTextContent(/birthday\.date/);
  });

  it('explains an unsupported time zone', async () => {
    const body = rawConfig();
    body.birthday.timezone = 'Mars/Base';
    expect(await showsError(body)).toHaveTextContent(/birthday\.timezone/);
  });

  it('handles invalid JSON', async () => {
    expect(await showsError('{ nope', true)).toHaveTextContent(/not valid JSON/);
  });

  it('handles a missing file', async () => {
    vi.useFakeTimers();
    serve('', { status: 404, raw: true });
    render(<App />);
    await act(async () => void (await vi.advanceTimersByTimeAsync(50)));
    expect(screen.getByTestId('config-error')).toHaveTextContent(/not found/i);
  });

  it('lets the visitor try again, and recovers once the file is fixed', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(START + 1000);
    serve('{ nope', { raw: true });
    render(<App />);
    await act(async () => void (await vi.advanceTimersByTimeAsync(50)));
    expect(screen.getByTestId('config-error')).toBeInTheDocument();

    serve(rawConfig());
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    await act(async () => void (await vi.advanceTimersByTimeAsync(50)));
    expect(screen.getByTestId('birthday-experience')).toBeInTheDocument();
  });
});
