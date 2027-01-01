/**
 * How V2 figures are written. Formatting only: an amount arrives as the API's
 * exact decimal text ("1250.50") and is written from that text - never turned
 * into a binary float, never added to another.
 *
 * Each is written in the interface language: "October 31, 2026", "31 oktyabr
 * 2026", "31 октября 2026 г."; "€1,250.50", "1.250,50 €", "1 250,50 €".
 * Every amount keeps its own currency: nothing here converts or sums.
 */
import { int, localDigits } from '../lib/format';
import { language } from '../i18n/lang';

const englishDates = {
  long: new Intl.DateTimeFormat('en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }),
  short: new Intl.DateTimeFormat('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }),
};

/** Month names spelled out: browsers ship uneven Azerbaijani data ("2026 M10 31"). */
const MONTHS = {
  az: {
    long: [
      'yanvar',
      'fevral',
      'mart',
      'aprel',
      'may',
      'iyun',
      'iyul',
      'avqust',
      'sentyabr',
      'oktyabr',
      'noyabr',
      'dekabr',
    ],
    short: ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avq', 'sen', 'okt', 'noy', 'dek'],
  },
  ru: {
    long: [
      'января',
      'февраля',
      'марта',
      'апреля',
      'мая',
      'июня',
      'июля',
      'августа',
      'сентября',
      'октября',
      'ноября',
      'декабря',
    ],
    short: [
      'янв.',
      'февр.',
      'мар.',
      'апр.',
      'мая',
      'июн.',
      'июл.',
      'авг.',
      'сент.',
      'окт.',
      'нояб.',
      'дек.',
    ],
  },
} as const;

/** ``date`` in the current language: "October 31, 2026", "31 oktyabr 2026", "31 октября 2026 г.". */
function writeDate(date: Date, length: 'long' | 'short'): string {
  const lang = language();
  if (lang === 'en') return englishDates[length].format(date);
  const month = MONTHS[lang][length][date.getUTCMonth()];
  return `${date.getUTCDate()} ${month} ${date.getUTCFullYear()}${lang === 'ru' ? ' г.' : ''}`;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function asDate(iso: string): Date | null {
  if (!ISO_DATE.test(iso)) return null;
  const date = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "2026-10-31" -> "October 31, 2026"; anything else as it came. */
export function longDate(iso: string): string {
  const date = asDate(iso);
  return date ? writeDate(date, 'long') : iso;
}

/** "2026-10-31" -> "Oct 31, 2026"; anything else as it came. */
export function shortDate(iso: string): string {
  const date = asDate(iso);
  return date ? writeDate(date, 'short') : iso;
}

const englishMonth = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });

/** The month of a date for an axis, with its year or without: "Nov 2025", "noy", "нояб. 2025". */
export function monthName(iso: string, year: boolean): string {
  const date = asDate(iso);
  if (!date) return iso;
  const lang = language();
  const month =
    lang === 'en'
      ? englishMonth.format(date)
      : MONTHS[lang].short[date.getUTCMonth()]?.replace('мая', 'май');
  return year ? `${String(month)} ${String(date.getUTCFullYear())}` : String(month);
}

const moneyFormats = new Map<string, Intl.NumberFormat>();

/** The symbols Azerbaijani and Russian write after an amount; any other currency by its code. */
const LOCAL_SYMBOL: Readonly<Record<string, string>> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  AZN: '₼',
  RUB: '₽',
};

/**
 * An amount in its currency, from the API's decimal text: "1250.5", "EUR" ->
 * "€1,250.50" ("1.250,50 €", "1 250,50 €"). Intl reads the text as an exact
 * decimal; at most four decimals are kept, as many as the contract allows, so
 * nothing is rounded away. Each amount keeps its own currency.
 */
export function amount(value: string, currency: string): string {
  let format = moneyFormats.get(currency);
  if (!format) {
    try {
      format = new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency,
        maximumFractionDigits: 4,
      });
    } catch {
      return `${value} ${currency}`;
    }
    moneyFormats.set(currency, format);
  }
  const lang = language();
  if (lang === 'en') return format.format(value as Intl.StringNumericLiteral);
  const digits = format
    .formatToParts(value as Intl.StringNumericLiteral)
    .filter((part) => part.type !== 'currency' && part.type !== 'literal')
    .map((part) => part.value)
    .join('');
  return `${localDigits(digits, lang)}\u00a0${LOCAL_SYMBOL[currency] ?? currency}`;
}

/** A count with the language's thousands separators: "7,043", "7.043", "7 043". */
export function count(value: number): string {
  return Number.isInteger(value) ? int(value) : String(value);
}

/** An exact decimal ("1284.25") with the language's separators: "1,284.25", "1.284,25". */
export function decimalText(value: string): string {
  const [whole = '', part] = value.split('.');
  return localDigits(`${Number(whole).toLocaleString('en-US')}${part ? `.${part}` : ''}`);
}

/** "1 account" / "3 accounts". */
export function plural(value: number, one: string, many = `${one}s`): string {
  return `${count(value)} ${value === 1 ? one : many}`;
}
