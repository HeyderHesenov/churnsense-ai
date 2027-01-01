/**
 * Every dictionary in the app, checked the same way: each English source has
 * an Azerbaijani and a Russian text, neither empty, and both show the same
 * values the source does ({0}, {=1}). A plural choice ({0|…}) may differ:
 * Russian chooses a form where English and Azerbaijani need none.
 */
import { describe, expect, it } from 'vitest';
import { CAUSAL, CAUSAL_AZ, CAUSAL_RU } from '../test/wording';
import { placeholders, type Messages } from './translate';

const modules = import.meta.glob<Record<string, unknown>>(
  ['../**/messages.ts', '../**/*Messages.ts', './shared.ts'],
  {
    eager: true,
  },
);

function isMessages(value: unknown): value is Messages {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every(
      (entry) =>
        Array.isArray(entry) &&
        entry.length === 2 &&
        entry.every((text) => typeof text === 'string'),
    ) &&
    Object.keys(value).length > 0
  );
}

const dictionaries = Object.entries(modules).flatMap(([file, exports]) =>
  Object.entries(exports)
    .filter(([, value]) => isMessages(value))
    .map(([name, value]) => [`${file} ${name}`, value as Messages] as const),
);

describe('the dictionaries', () => {
  it('are found', () => {
    expect(dictionaries.map(([name]) => name)).toContain('./shared.ts SHARED');
  });

  it.each(dictionaries)('%s: every entry is translated, with the same values', (_, dict) => {
    const wrong = Object.entries(dict).flatMap(([source, [az, ru]]) => {
      const expected = placeholders(source).join(' ');
      const problems: string[] = [];
      if (az.trim() === '' || ru.trim() === '') problems.push('empty');
      if (placeholders(az).join(' ') !== expected)
        problems.push(`az ${placeholders(az).join(' ')}`);
      if (placeholders(ru).join(' ') !== expected)
        problems.push(`ru ${placeholders(ru).join(' ')}`);
      return problems.length ? [`${source} -> ${problems.join(', ')}`] : [];
    });
    expect(wrong).toEqual([]);
  });

  it.each(dictionaries)(
    '%s: Russian text has no Latin word left untranslated by mistake',
    (_, dict) => {
      // Codes, units and names the design keeps as they are (its catalog keeps
      // Predictor, seed and Lift in Russian too). An identifier is one word with
      // its underscores, so business_assumptions is kept as a whole, never as two
      // English words. So are a file's name (accounts.csv) and a value of it in quotes ('core').
      const kept =
        /^(ChurnSense|AI|ID|IDs|CSV|MRR|API|ECE|SHAP|PR|AUC|ROC|DSL|URL|JSON|DEMO|ACC|IBM|Telco|README|V1|V2|UTF|KB|MB|EUR|USD|GBP|AZN|RUB|ISO|SaaS|Fiber|optic|F1|pp|max|min|Geist|en|az|ru|Predictor|seed|Lift|[A-Z][a-zA-Z]+[A-Z][a-zA-Z]*|[a-z]+_[a-z_]+)$/;
      const stray = Object.entries(dict).flatMap(([source, [, ru]]) => {
        const text = ru.replace(/\{[^}]*\}|\b[a-z_]+\.csv\b|'[a-z_]+'/g, '');
        const words = (text.match(/[A-Za-z][A-Za-z_'’]{2,}/g) ?? []).filter((w) => !kept.test(w));
        return words.length ? [`${source} -> ${words.join(' ')}`] : [];
      });
      expect(stray).toEqual([]);
    },
  );

  it.each(dictionaries)(
    '%s: no translation makes a causal claim the English does not',
    (_, dict) => {
      const claims = Object.entries(dict).flatMap(([source, [az, ru]]) => [
        ...(CAUSAL.test(source) ? [`en: ${source}`] : []),
        ...(CAUSAL_AZ.test(az) ? [`az: ${az}`] : []),
        ...(CAUSAL_RU.test(ru) ? [`ru: ${ru}`] : []),
      ]);
      expect(claims).toEqual([]);
    },
  );
});
