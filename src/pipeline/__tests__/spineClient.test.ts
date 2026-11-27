import { afterEach, describe, expect, it } from 'vitest';
import { getCandidateSpineUrls, resetSpineResolverForTests, resolveLiveSpineBaseUrl } from '../spineClient.js';

const origEnvUrl = process.env.PLACID_ENGINE_URL;
const origNoAutostart = process.env.PLACID_NO_AUTOSTART;

afterEach(() => {
  process.env.PLACID_ENGINE_URL = origEnvUrl;
  process.env.PLACID_NO_AUTOSTART = origNoAutostart;
  resetSpineResolverForTests();
});

describe('Resilient SpineClient', () => {
  it('normalizes PLACID_ENGINE_URL and orders candidate ports cleanly', () => {
    expect(getCandidateSpineUrls('http://127.0.0.1:4310/')).toEqual([
      'http://127.0.0.1:4310',
      'http://127.0.0.1:4312',
    ]);
    expect(getCandidateSpineUrls(undefined)).toEqual([
      'http://127.0.0.1:4312',
      'http://127.0.0.1:4310',
    ]);
  });

  it('respects PLACID_NO_AUTOSTART=1 when configured endpoint is unreachable', async () => {
    process.env.PLACID_ENGINE_URL = 'http://127.0.0.1:59999';
    process.env.PLACID_NO_AUTOSTART = '1';
    await expect(resolveLiveSpineBaseUrl()).rejects.toThrow(/PLACID_NO_AUTOSTART=1/);
  });
});
