import { UserInputError } from 'apollo-server';
import fetch from 'node-fetch';
import { FormQuestionType, FormSection } from '@/types';
import { checkUrl } from '@/utilities/checkUrl';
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

  test('adds https:// and sends a HEAD request with a timeout', async () => {
    mockFetch.mockResolvedValueOnce(respond(200));
    await checkUrl('  Footprintfarmsms.com ');
    expect(mockFetch).toHaveBeenCalledWith(
      'https://footprintfarmsms.com/',
      expect.objectContaining({ method: 'HEAD', timeout: 5000 })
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

  test('rejects links the agent blocks as private addresses', async () => {
    mockFetch.mockRejectedValueOnce(
      new Error(
        'request failed, reason: DNS lookup 127.0.0.1(family:4, host:localhost) is not allowed.'
      )
    );
    await expect(checkUrl('http://localhost:3000')).rejects.toThrow(UserInputError);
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
