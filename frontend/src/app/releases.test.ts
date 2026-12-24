/** The V2.5 releases switch: closed unless a build names a release, and never by a slip. */
import { parseReleases, RELEASES, RELEASES_SWITCH } from './releaseList';

describe('parseReleases', () => {
  it.each([undefined, '', '  '])('%j opens nothing', (value) => {
    expect(parseReleases(value).size).toBe(0);
  });

  it('opens each release that is named', () => {
    expect([...parseReleases('1')]).toEqual([1]);
    expect([...parseReleases('1, 2')]).toEqual([1, 2]);
    expect([...parseReleases('1,2,3,4,5,6')]).toEqual([...RELEASES]);
  });

  it.each(['true', '0', '7', '1,', '1;2', '01', '1.0', 'all'])('refuses %j', (value) => {
    expect(() => parseReleases(value)).toThrow(RELEASES_SWITCH);
  });
});

describe('releaseOpen', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });
  const built = async (value: string) => {
    vi.resetModules();
    vi.stubEnv(RELEASES_SWITCH, value);
    return (await import('./releases')).releaseOpen;
  };

  it('is closed in a build that names none', async () => {
    const releaseOpen = await built('');
    expect(RELEASES.filter(releaseOpen)).toEqual([]);
  });

  it('is open for the releases the build names, and no other', async () => {
    const releaseOpen = await built('1');
    expect(RELEASES.filter(releaseOpen)).toEqual([1]);
  });
});
