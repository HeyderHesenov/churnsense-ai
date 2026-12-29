/** One set of names for segments and industries: shown in the reader's language, sent as the API's. */
import { useLanguageInTest } from '../test/i18n';
import { profileLine, profileName, segmentValue } from './segments';

afterEach(() => useLanguageInTest('en'));

describe('the names of segments and industries', () => {
  it('are shown in the language, one that is not known as the API gives it', () => {
    expect(profileLine('SMB', 'Retail')).toBe('SMB · Retail');
    useLanguageInTest('az');
    expect(profileLine('SMB', 'Retail')).toBe('Kiçik biznes · Pərakəndə ticarət');
    expect(profileName('Start-up')).toBe('Start-up');
    expect(profileLine(null, 'Space travel')).toBe('Space travel');
    expect(profileLine(null, undefined)).toBe('');
  });

  it.each([
    ['en', 'smb', 'SMB'],
    ['en', 'mid-market', 'Mid-Market'],
    ['az', 'Kiçik biznes', 'SMB'],
    ['az', 'iri BİZNES', 'Enterprise'],
    ['az', 'enterprise', 'Enterprise'],
    ['ru', 'средний бизнес', 'Mid-Market'],
    ['ru', 'Start-up', 'Start-up'],
    // A name of another language than the reader's is no name here.
    ['en', 'Kiçik biznes', 'Kiçik biznes'],
    ['en', '', ''],
  ] as const)('in %s, "%s" typed asks the API for "%s"', (lang, typed, value) => {
    useLanguageInTest(lang);
    expect(segmentValue(typed)).toBe(value);
  });
});
