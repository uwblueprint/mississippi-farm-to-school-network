import type { GraphQLContext } from '@/middlewares/auth';

const mockTrackContactClick = jest.fn();

jest.mock('@/services/implementations/analyticsService', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({ trackContactClick: mockTrackContactClick })),
}));

import analyticsResolvers, {
  CONTACT_CLICK_LIMIT,
  CONTACT_CLICK_LIMIT_WINDOW_MS,
} from '@/graphql/resolvers/analyticsResolvers';

const SECRET = 'test-secret';

const track = (headers: Record<string, string>, sessionId = 'session-aaaaaaaa') =>
  analyticsResolvers.Mutation.trackContactClick(undefined, { farmId: 'farm-a', sessionId }, {
    req: { headers },
  } as unknown as GraphQLContext);

const from = (ip: string) => ({ 'x-tracking-secret': SECRET, 'x-client-ip': ip });

describe('trackContactClick', () => {
  beforeEach(() => {
    process.env.TRACKING_SECRET = SECRET;
    mockTrackContactClick.mockReset().mockResolvedValue(true);
    jest.useFakeTimers({ now: new Date('2026-12-01T12:00:00Z') });
  });

  afterEach(() => {
    delete process.env.TRACKING_SECRET;
    jest.useRealTimers();
  });

  test('records clicks sent by the frontend server', async () => {
    expect(await track(from('1.1.1.1'))).toBe(true);
    expect(mockTrackContactClick).toHaveBeenCalledWith('farm-a', 'session-aaaaaaaa');
  });

  test.each([
    ['no headers', {}],
    ['a wrong secret', { 'x-tracking-secret': 'guess', 'x-client-ip': '2.2.2.2' }],
    ['no client IP', { 'x-tracking-secret': SECRET }],
  ])('rejects calls with %s', async (_case, headers) => {
    await expect(track(headers as Record<string, string>)).rejects.toThrow('Not allowed');
    expect(mockTrackContactClick).not.toHaveBeenCalled();
  });

  test('rejects every call when the secret is not configured', async () => {
    delete process.env.TRACKING_SECRET;
    await expect(track({ 'x-tracking-secret': '', 'x-client-ip': '2.2.2.2' })).rejects.toThrow(
      'Not allowed'
    );
    expect(mockTrackContactClick).not.toHaveBeenCalled();
  });

  test('limits each IP even when the session changes, then allows it again', async () => {
    for (let i = 0; i < CONTACT_CLICK_LIMIT; i += 1) {
      expect(await track(from('3.3.3.3'), `new-session-${i}`)).toBe(true);
    }
    expect(await track(from('3.3.3.3'), 'new-session-extra')).toBe(false);
    expect(mockTrackContactClick).toHaveBeenCalledTimes(CONTACT_CLICK_LIMIT);

    expect(await track(from('4.4.4.4'))).toBe(true);

    jest.setSystemTime(Date.now() + CONTACT_CLICK_LIMIT_WINDOW_MS);
    expect(await track(from('3.3.3.3'))).toBe(true);
  });
});
