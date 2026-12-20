import fetch from 'node-fetch';

import { KEEP_AWAKE_INTERVAL_MS, startKeepAwake } from '@/utilities/keepAwake';

jest.mock('node-fetch', () => jest.fn());
const fetchMock = fetch as unknown as jest.Mock;

describe('startKeepAwake', () => {
  let stop: (() => void) | null = null;

  beforeEach(() => {
    jest.useFakeTimers();
    fetchMock.mockReset().mockResolvedValue({ ok: true, status: 200 });
  });

  afterEach(() => {
    stop?.();
    stop = null;
    jest.useRealTimers();
  });

  test('does nothing off Render (no external URL)', () => {
    stop = startKeepAwake(undefined);
    expect(stop).toBeNull();
    jest.advanceTimersByTime(KEEP_AWAKE_INTERVAL_MS * 3);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('pings the health check every 10 minutes, before the 15-minute spin-down', () => {
    expect(KEEP_AWAKE_INTERVAL_MS).toBeLessThan(15 * 60_000);
    stop = startKeepAwake('https://example.onrender.com');

    jest.advanceTimersByTime(KEEP_AWAKE_INTERVAL_MS - 1);
    expect(fetchMock).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://example.onrender.com/.well-known/apollo/server-health'
    );
    jest.advanceTimersByTime(KEEP_AWAKE_INTERVAL_MS);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test('keeps going after a failed ping', async () => {
    fetchMock.mockRejectedValueOnce(new Error('network down'));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    stop = startKeepAwake('https://example.onrender.com');

    jest.advanceTimersByTime(KEEP_AWAKE_INTERVAL_MS);
    await Promise.resolve();
    await Promise.resolve();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('network down'));

    jest.advanceTimersByTime(KEEP_AWAKE_INTERVAL_MS);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });

  test('stops when asked', () => {
    stop = startKeepAwake('https://example.onrender.com');
    stop?.();
    jest.advanceTimersByTime(KEEP_AWAKE_INTERVAL_MS * 3);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
