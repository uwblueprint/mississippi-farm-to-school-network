import { UserInputError } from 'apollo-server';
import fetch from 'node-fetch';
import { FormQuestionType, FormSection } from '@/types';
import { checkUrl, LINK_CHECKS_PER_MINUTE, takeLinkCheckSlot } from '@/utilities/checkUrl';
import { validateAnswers } from '@/utilities/formAnswers';

jest.mock('node-fetch', () => jest.fn());
const mockFetch = fetch as unknown as jest.Mock;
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
  test.each([
    [200, true],
    [301, true],
    [404, false],
    [500, false],
  ])('a %i response returns %p', async (status, expected) => {
    mockFetch.mockResolvedValueOnce(respond(status));
    await expect(checkUrl('example.com')).resolves.toBe(expected);
  });

  test('adds https:// and sends a HEAD request', async () => {
    mockFetch.mockResolvedValueOnce(respond(200));
    await checkUrl('  Footprintfarmsms.com ');
    expect(mockFetch).toHaveBeenCalledWith(
      'https://footprintfarmsms.com/',
      expect.objectContaining({ method: 'HEAD', signal: expect.any(AbortSignal) })
    );
  });

  test.each([403, 405])('retries with GET after a %i', async (status) => {
    mockFetch.mockResolvedValueOnce(respond(status)).mockResolvedValueOnce(respond(200));
    await expect(checkUrl('https://example.com')).resolves.toBe(true);
    expect(mockFetch).toHaveBeenLastCalledWith(
      'https://example.com/',
      expect.objectContaining({ method: 'GET' })
    );
  });

  test('returns false when the site can not be reached', async () => {
    mockFetch.mockRejectedValueOnce(new Error('getaddrinfo ENOTFOUND nope.example'));
    await expect(checkUrl('nope.example')).resolves.toBe(false);
  });

  test('returns false for links the agent blocks as private addresses', async () => {
    mockFetch.mockRejectedValueOnce(
      new Error(
        'request failed, reason: DNS lookup 127.0.0.1(family:4, host:localhost) is not allowed.'
      )
    );
    await expect(checkUrl('http://localhost:3000')).resolves.toBe(false);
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

    test('gives up after 5 seconds in total, across the HEAD and GET requests', async () => {
      mockFetch
        .mockImplementationOnce(respondAfter(3000, 405))
        .mockImplementationOnce(respondAfter(3000, 200));
      const result = checkUrl('example.com');
      await jest.advanceTimersByTimeAsync(5000);
      await expect(result).resolves.toBe(false);
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    test('still works when the site answers in time', async () => {
      mockFetch
        .mockImplementationOnce(respondAfter(2000, 405))
        .mockImplementationOnce(respondAfter(2000, 200));
      const result = checkUrl('example.com');
      await jest.advanceTimersByTimeAsync(4000);
      await expect(result).resolves.toBe(true);
    });
  });

  test.each(['ftp://example.com', 'file:///etc/passwd'])(
    'rejects %s without sending a request',
    async (url) => {
      await expect(checkUrl(url)).rejects.toThrow(UserInputError);
      expect(mockFetch).not.toHaveBeenCalled();
    }
  );

  test.each(['', '   ', 'not a link'])('returns false for %p without a request', async (url) => {
    await expect(checkUrl(url)).resolves.toBe(false);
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
