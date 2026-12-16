import { URL } from 'node:url';
import { UserInputError } from 'apollo-server';
import fetch from 'node-fetch';
import { useAgent } from 'request-filtering-agent';
import { FormQuestionType, FormSection } from '@/types';
import { checkUrl, LINK_CHECKS_PER_MINUTE, takeLinkCheckSlot } from '@/utilities/checkUrl';
import { validateAnswers } from '@/utilities/formAnswers';

jest.mock('node-fetch', () => jest.fn());
const mockFetch = fetch as unknown as jest.Mock;
// The real module is ESM-only (see the stub in helpers); this just records how it's used.
const mockFilteringAgent = { name: 'filtering agent' };
jest.mock('request-filtering-agent', () => ({ useAgent: jest.fn(() => mockFilteringAgent) }));
const mockUseAgent = useAgent as unknown as jest.Mock;
const respond = (status: number) => ({ status });

const sections: FormSection[] = [
  {
    id: 'links',
    title: 'Links',
    questions: [
      {
        id: 'website',
        type: FormQuestionType.URL,
        label: 'Website',
        required: false,
        placeholder: null,
        helpText: null,
        options: [],
        exclusiveOptionId: null,
        showIf: null,
        lockedField: null,
      },
    ],
  },
];

describe('saving URL answers', () => {
  test.each([
    ['Footprintfarmsms.com', 'https://Footprintfarmsms.com'],
    ['  example.com/farm  ', 'https://example.com/farm'],
    ['http://example.com', 'http://example.com'],
    ['HTTPS://example.com', 'HTTPS://example.com'],
  ])('%p is saved as %p', (typed, saved) => {
    expect(validateAnswers(sections, { website: typed })).toEqual({ website: saved });
  });

  test('a badly formatted link is rejected', () => {
    expect(() => validateAnswers(sections, { website: 'not a link' })).toThrow(
      'must be a valid URL'
    );
  });
});

describe('checkUrl', () => {
  beforeEach(() => mockFetch.mockReset());

  test.each([
    [200, 'https://example.com/'],
    [301, 'https://example.com/'],
    [404, null],
    [500, null],
  ])('a %i response returns %p', async (status, expected) => {
    mockFetch.mockResolvedValue(respond(status));
    await expect(checkUrl('https://example.com')).resolves.toBe(expected);
  });

  test('adds https:// and sends one GET request', async () => {
    mockFetch.mockResolvedValueOnce(respond(200));
    await expect(checkUrl('  Footprintfarmsms.com ')).resolves.toBe(
      'https://footprintfarmsms.com/'
    );
    expect(mockFetch).toHaveBeenCalledWith(
      'https://footprintfarmsms.com/',
      expect.objectContaining({ method: 'GET', signal: expect.any(AbortSignal) })
    );
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  test('tries http:// when a link typed without a protocol fails over https', async () => {
    mockFetch
      .mockRejectedValueOnce(new Error('connect ECONNREFUSED'))
      .mockResolvedValueOnce(respond(200));
    await expect(checkUrl('oldfarm.com')).resolves.toBe('http://oldfarm.com/');
    expect(mockFetch).toHaveBeenLastCalledWith('http://oldfarm.com/', expect.anything());
  });

  test('does not swap a protocol the farmer typed', async () => {
    mockFetch.mockResolvedValue(respond(404));
    await expect(checkUrl('https://example.com')).resolves.toBeNull();
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  test('returns null when the site can not be reached', async () => {
    mockFetch.mockRejectedValue(new Error('getaddrinfo ENOTFOUND nope.example'));
    await expect(checkUrl('nope.example')).resolves.toBeNull();
  });

  test('returns null for links the agent blocks as private addresses', async () => {
    mockFetch.mockRejectedValue(
      new Error(
        'request failed, reason: DNS lookup 127.0.0.1(family:4, host:localhost) is not allowed.'
      )
    );
    await expect(checkUrl('http://localhost:3000')).resolves.toBeNull();
  });

  test('connects through the private-address filter, on every redirect', async () => {
    mockFetch.mockResolvedValueOnce(respond(200));
    await checkUrl('example.com');
    const { agent } = mockFetch.mock.calls[0][1];
    // node-fetch asks for an agent for each hop, including redirects.
    expect(agent(new URL('http://redirected.example/next'))).toBe(mockFilteringAgent);
    expect(mockUseAgent).toHaveBeenCalledWith('http://redirected.example/next');
  });

  test('closes the connection once it has the status', async () => {
    mockFetch.mockResolvedValueOnce(respond(200));
    await checkUrl('example.com');
    const { signal } = mockFetch.mock.calls[0][1];
    expect(signal.aborted).toBe(true);
  });

  describe('with a slow site', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    // Answers after `ms`, or fails as soon as the check gives up.
    const respondAfter =
      (ms: number, status: number) => (_url: string, init: { signal?: AbortSignal }) =>
        new Promise((resolve, reject) => {
          const timer = setTimeout(() => resolve(respond(status)), ms);
          init.signal?.addEventListener('abort', () => {
            clearTimeout(timer);
            reject(new Error('The user aborted a request.'));
          });
        });

    test('gives up after 5 seconds for a link with a protocol', async () => {
      mockFetch.mockImplementation(respondAfter(60_000, 200));
      const result = checkUrl('https://example.com');
      await jest.advanceTimersByTimeAsync(5000);
      await expect(result).resolves.toBeNull();
    });

    test('gives up after 8 seconds in total with the http:// fallback', async () => {
      mockFetch.mockImplementation(respondAfter(60_000, 200));
      const result = checkUrl('example.com');
      await jest.advanceTimersByTimeAsync(8000);
      await expect(result).resolves.toBeNull();
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    test('still works when the site answers in time', async () => {
      mockFetch.mockImplementationOnce(respondAfter(4000, 200));
      const result = checkUrl('example.com');
      await jest.advanceTimersByTimeAsync(4000);
      await expect(result).resolves.toBe('https://example.com/');
    });
  });

  test.each(['ftp://example.com', 'file:///etc/passwd'])(
    'rejects %s without sending a request',
    async (url) => {
      await expect(checkUrl(url)).rejects.toThrow(UserInputError);
      expect(mockFetch).not.toHaveBeenCalled();
    }
  );

  test.each(['', '   ', 'not a link'])('returns null for %p without a request', async (url) => {
    await expect(checkUrl(url)).resolves.toBeNull();
    expect(mockFetch).not.toHaveBeenCalled();
  });
});

describe('takeLinkCheckSlot', () => {
  const start = 1_000_000;

  test(`allows ${LINK_CHECKS_PER_MINUTE} checks a minute per user`, () => {
    for (let i = 0; i < LINK_CHECKS_PER_MINUTE; i++) {
      expect(takeLinkCheckSlot('busy-user', start + i)).toBe(true);
    }
    expect(takeLinkCheckSlot('busy-user', start + 100)).toBe(false);
    // Someone else isn't affected.
    expect(takeLinkCheckSlot('other-user', start + 100)).toBe(true);
    // A minute after the first checks, the user can check again.
    expect(takeLinkCheckSlot('busy-user', start + 60_000)).toBe(true);
  });
});
