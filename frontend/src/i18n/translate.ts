/**
 * Messages and how they are filled in.
 *
 * A message is keyed by its English text, so every page's copy stays readable
 * English source and a missing translation falls back to it. A dictionary maps
 * that text to its Azerbaijani and Russian versions; a page's ``t`` looks in
 * its own dictionary first, then in the wider ones it names (``translator``).
 *
 * Templates (the design's own syntax, ``docs/LOCALIZATION.md`` §4):
 * - ``{0}``, ``{1}``: a value filled in at run time. A number is written in the
 *   language's format; a string is inserted as given (format it first).
 * - ``{=0}``: inserted exactly as given (column names, identifiers).
 * - ``{0|form|form…}``: the plural form for the number in ``{0}``: one|other
 *   in English and Azerbaijani, one|few|many in Russian (fractions take few).
 * Word order may differ between languages; the set of placeholders never does.
 */
import { createElement, Fragment, type ReactNode } from 'react';
import { int, localDigits, pluralForm } from '../lib/format';
import { language, type Lang } from './lang';

/** English text -> [Azerbaijani, Russian]. */
export type Messages = Readonly<Record<string, readonly [az: string, ru: string]>>;

/** A number to choose a plural form by, with the text to show for it. */
export interface Counted {
  readonly count: number;
  readonly text: string;
}

export type Arg = string | number | Counted;

/** ``value`` written as ``text`` (say, "7,043" or "$1.2k") but counted as itself for plurals. */
export function counted(value: number, text: string): Counted {
  return { count: value, text };
}

export interface Translate {
  (source: string, ...args: Arg[]): string;
  /** The same message with React nodes in its placeholders (a value in bold, a link). */
  rich(source: string, ...args: (Arg | ReactNode)[]): ReactNode;
  /**
   * ``text`` translated when a dictionary holds it, else as given, nothing
   * recorded: for a slot that takes either a known English word or text its
   * caller has already put in the reader's language (a header's breadcrumb).
   */
  known(text: string): string;
}

interface Hole {
  /** Where it starts and ends in the text. */
  start: number;
  end: number;
  index: number;
  /** ``{=0}``: inserted as given. */
  raw: boolean;
  /** ``{0|one|other}``: the plural forms; ``null`` for a value. */
  forms: string[] | null;
}

/** The placeholders of ``text``, in order. Braces that do not hold one stay text. */
function holes(text: string): Hole[] {
  const found: Hole[] = [];
  let from = 0;
  for (;;) {
    const start = text.indexOf('{', from);
    if (start === -1) return found;
    const end = text.indexOf('}', start);
    if (end === -1) return found;
    const inner = text.slice(start + 1, end);
    const raw = inner.startsWith('=');
    const body = raw ? inner.slice(1) : inner;
    const bar = body.indexOf('|');
    const digits = bar === -1 ? body : body.slice(0, bar);
    if (digits !== '' && String(Number(digits)) === digits && !(raw && bar !== -1)) {
      found.push({
        start,
        end: end + 1,
        index: Number(digits),
        raw,
        forms: bar === -1 ? null : body.slice(bar + 1).split('|'),
      });
      from = end + 1;
    } else {
      from = start + 1;
    }
  }
}

function isCounted(arg: unknown): arg is Counted {
  return typeof arg === 'object' && arg !== null && 'count' in arg && 'text' in arg;
}

function numberOf(arg: unknown): number {
  if (typeof arg === 'number') return arg;
  if (isCounted(arg)) return arg.count;
  return Number.NaN;
}

function textOf(arg: Arg, raw: boolean): string {
  if (typeof arg === 'string') return arg;
  if (isCounted(arg)) return arg.text;
  if (raw) return String(arg);
  return Number.isInteger(arg) ? int(arg) : localDigits(String(arg));
}

/** Split ``text`` at its placeholders: literal strings and the filled-in values, in order. */
function fill<A, V>(
  text: string,
  args: readonly A[],
  lang: Lang,
  value: (arg: A, raw: boolean) => V,
): (V | string)[] {
  const parts: (V | string)[] = [];
  let last = 0;
  for (const hole of holes(text)) {
    parts.push(text.slice(last, hole.start));
    last = hole.end;
    const arg = args[hole.index];
    if (hole.forms) {
      const n = numberOf(arg);
      const form = Number.isNaN(n) ? hole.forms.length - 1 : pluralForm(n, lang);
      parts.push(hole.forms[Math.min(form, hole.forms.length - 1)] ?? '');
    } else {
      parts.push(arg === undefined ? text.slice(hole.start, hole.end) : value(arg, hole.raw));
    }
  }
  parts.push(text.slice(last));
  return parts;
}

const missing = new Set<string>();

/** English texts asked for in another language that no dictionary held (for tests). */
export function missingMessages(): string[] {
  return [...missing];
}

export function forgetMissingMessages(): void {
  missing.clear();
}

function find(dicts: readonly Messages[], source: string): readonly [string, string] | undefined {
  for (const dict of dicts) {
    if (Object.hasOwn(dict, source)) return dict[source];
  }
  return undefined;
}

/** The text of ``source`` in the current language (English when no dictionary has it). */
function lookup(dicts: readonly Messages[], source: string): { text: string; lang: Lang } {
  const lang = language();
  if (lang === 'en') return { text: source, lang };
  const entry = find(dicts, source);
  if (entry) return { text: lang === 'az' ? entry[0] : entry[1], lang };
  missing.add(source);
  if (import.meta.env.DEV) console.warn(`[i18n] no ${lang} text for: ${source}`);
  return { text: source, lang: 'en' };
}

/** A ``t`` that looks in ``dicts``, most specific first. */
export function translator(...dicts: Messages[]): Translate {
  const t = (source: string, ...args: Arg[]): string => {
    const { text, lang } = lookup(dicts, source);
    return fill(text, args, lang, (arg, raw) => textOf(arg, raw)).join('');
  };
  t.rich = (source: string, ...args: (Arg | ReactNode)[]): ReactNode => {
    const { text, lang } = lookup(dicts, source);
    const parts = fill(text, args, lang, (arg, raw) =>
      typeof arg === 'string' || typeof arg === 'number' || isCounted(arg) ? textOf(arg, raw) : arg,
    );
    return createElement(Fragment, null, ...(parts as ReactNode[]));
  };
  t.known = (text: string): string => {
    const lang = language();
    const entry = lang === 'en' ? undefined : find(dicts, text);
    return entry ? (lang === 'az' ? entry[0] : entry[1]) : text;
  };
  return t;
}

/**
 * The values a message shows, for the catalog checks: "0", "=1". Plural forms
 * are left out: Russian chooses one where Azerbaijani and English need none.
 */
export function placeholders(text: string): string[] {
  const shown = new Set<string>();
  for (const hole of holes(text)) {
    if (!hole.forms) shown.add(`${hole.raw ? '=' : ''}${hole.index}`);
  }
  return [...shown].sort();
}
