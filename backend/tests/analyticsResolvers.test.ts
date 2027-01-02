import type { GraphQLContext } from '@/middlewares/auth';

import { ForbiddenError } from 'apollo-server';
import { Role, VisitorSurveyAnswer } from '@/types';

const mockTrackContactClick = jest.fn();
const mockSubmitVisitorSurvey = jest.fn();
const mockGetVisitorSurveyTotals = jest.fn();
const mockRequireRole = jest.fn();

jest.mock('@/services/implementations/analyticsService', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({
    trackContactClick: mockTrackContactClick,
    submitVisitorSurvey: mockSubmitVisitorSurvey,
    getVisitorSurveyTotals: mockGetVisitorSurveyTotals,
  })),
}));

jest.mock('@/utilities/authHelpers', () => ({
  __esModule: true,
  default: { requireRole: mockRequireRole },
}));

import analyticsResolvers, {
  CONTACT_CLICK_LIMIT,
  CONTACT_CLICK_LIMIT_WINDOW_MS,
  VISITOR_SURVEY_LIMIT,
  VISITOR_SURVEY_LIMIT_WINDOW_MS,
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

describe('submitVisitorSurvey', () => {
  const answer = (headers: Record<string, string>) =>
    analyticsResolvers.Mutation.submitVisitorSurvey(
      undefined,
      { answer: VisitorSurveyAnswer.EDUCATOR },
      { req: { headers } } as unknown as GraphQLContext
    );

  beforeEach(() => {
    process.env.TRACKING_SECRET = SECRET;
    mockSubmitVisitorSurvey.mockReset().mockResolvedValue(undefined);
    jest.useFakeTimers({ now: new Date('2026-12-01T12:00:00Z') });
  });

  afterEach(() => {
    delete process.env.TRACKING_SECRET;
    jest.useRealTimers();
  });

  test('saves answers sent by the frontend server', async () => {
    expect(await answer(from('5.5.5.5'))).toBe(true);
    expect(mockSubmitVisitorSurvey).toHaveBeenCalledWith('EDUCATOR');
  });

  test('rejects calls that do not come from the frontend server', async () => {
    await expect(answer({ 'x-client-ip': '5.5.5.5' })).rejects.toThrow('Not allowed');
    expect(mockSubmitVisitorSurvey).not.toHaveBeenCalled();
  });

  test(`allows ${VISITOR_SURVEY_LIMIT} answers an hour per IP`, async () => {
    for (let i = 0; i < VISITOR_SURVEY_LIMIT; i += 1) {
      expect(await answer(from('6.6.6.6'))).toBe(true);
    }
    expect(await answer(from('6.6.6.6'))).toBe(false);
    expect(mockSubmitVisitorSurvey).toHaveBeenCalledTimes(VISITOR_SURVEY_LIMIT);

    expect(await answer(from('7.7.7.7'))).toBe(true);

    jest.setSystemTime(Date.now() + VISITOR_SURVEY_LIMIT_WINDOW_MS);
    expect(await answer(from('6.6.6.6'))).toBe(true);
  });
});

describe('visitorSurveyTotals', () => {
  const totals = () =>
    analyticsResolvers.Query.visitorSurveyTotals(
      undefined,
      { from: '2026-11-01T00:00:00.000Z', to: '2026-12-01T00:00:00.000Z' },
      {} as never
    );

  beforeEach(() => {
    mockRequireRole.mockReset();
    mockGetVisitorSurveyTotals.mockReset().mockResolvedValue([]);
  });

  test('is admin only', async () => {
    mockRequireRole.mockRejectedValueOnce(new ForbiddenError('Admins only.'));
    await expect(totals()).rejects.toThrow('Admins only.');
    expect(mockGetVisitorSurveyTotals).not.toHaveBeenCalled();
  });

  test('returns totals for the date range to admins', async () => {
    await totals();
    expect(mockRequireRole).toHaveBeenCalledWith(expect.anything(), [Role.ADMIN]);
    expect(mockGetVisitorSurveyTotals).toHaveBeenCalledWith(
      '2026-11-01T00:00:00.000Z',
      '2026-12-01T00:00:00.000Z'
    );
  });
});
