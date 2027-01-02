/** What a sentence of Cohorts needs beside its dictionary: a year as it reads, a count in words. */
import { language, type Lang } from '../../../i18n/lang';
import { counted, type Counted } from '../../../i18n/translate';

const UP_TO_TWELVE: Readonly<Record<Lang, readonly string[]>> = {
  en: 'one two three four five six seven eight nine ten eleven twelve'.split(' '),
  az: 'bir iki üç dörd beş altı yeddi səkkiz doqquz on on_bir on_iki'.split(' '),
  ru: 'один два три четыре пять шесть семь восемь девять десять одиннадцать двенадцать'.split(' '),
};

/** "six", "altı", "шесть"; a larger number stays in digits. */
export function inWords(n: number): number | Counted {
  const word = UP_TO_TWELVE[language()][n - 1];
  return word === undefined ? n : counted(n, word.replace('_', ' '));
}

/** The endings of an Azerbaijani ordinal, by its last digit; after a whole ten, by the ten. */
const ENDS = ['', 'ci', 'ci', 'cü', 'cü', 'ci', 'cı', 'ci', 'ci', 'cu'];
const TENS = ['ci', 'cu', 'ci', 'cu', 'cı', 'ci', 'cı', 'ci', 'ci', 'cı'];

/** A year as a sentence names it: "2025"; in Azerbaijani "2025-ci", "2026-cı". */
export function yearNamed(year: string): string {
  if (language() !== 'az') return year;
  const last = Number(year.at(-1));
  return `${year}-${last === 0 ? (TENS[Number(year.at(-2))] ?? '') : (ENDS[last] ?? '')}`;
}
