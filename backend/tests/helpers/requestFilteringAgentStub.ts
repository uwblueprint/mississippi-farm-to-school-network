// Jest can't load request-filtering-agent (it's ESM-only), so tests get this stand-in
// through moduleNameMapper in jest.config.ts. Tests that send requests mock node-fetch.
export const useAgent = (): undefined => undefined;
