/**
 * The seven files of a SaaS export and how a chosen file finds its place among them: by its
 * name, whatever its case. What cannot be taken is told before anything is sent.
 */
import type { CheckId, FileName } from '../../api';

export const FILES = [
  'accounts',
  'subscriptions',
  'usage_weekly',
  'invoices',
  'support_tickets',
  'account_events',
  'nps_surveys',
] as const satisfies readonly FileName[];
export const REQUIRED_FILES = ['accounts', 'subscriptions'] as const satisfies readonly FileName[];

/** All the checks and all the analyses there are: a tab says how many before any is made. */
export const CHECKS = [
  'date_format',
  'negative_amount',
  'duplicate_row',
  'orphan_account',
  'resolved_before_opened',
  'impossible_value',
  'currency_mismatch',
  'country_spelling',
  'negative_count',
  'missing_segment',
  'score_out_of_range',
  'ended_before_started',
] as const satisfies readonly CheckId[];
export const ANALYSES = ['cohorts', 'reasons', 'calls'] as const;

/** What the server takes in one request, all files together (``api.max_upload_bytes``). */
export const MAX_MEGABYTES = 5;
export const MAX_BYTES = MAX_MEGABYTES * 1_048_576;

export type FileMap = Readonly<Partial<Record<FileName, File>>>;

/** Something to tell the reader about the files just chosen. */
export type Said =
  | { kind: 'not_csv' | 'unknown_name'; given: string }
  | { kind: 'twice'; file: FileName }
  | { kind: 'same_as'; file: FileName; other: FileName }
  | { kind: 'too_large'; bytes: number }
  | { kind: 'example_closed' | 'own_let_go' }
  | { kind: 'removed'; file: FileName };

const isCsv = (file: File) => /\.csv$/i.test(file.name.trim());

/** Which of the seven a file's name says it is: "Accounts.CSV" is accounts. */
export function recognise(name: string): FileName | null {
  const stem = name
    .trim()
    .toLowerCase()
    .replace(/\.csv$/, '');
  return FILES.find((file) => file === stem) ?? null;
}

const same = (a: File, b: File) =>
  a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;

/**
 * ``held`` with the files just chosen, and what to say of those that were not taken. A file
 * chosen ``as`` one of the seven is that one, whatever it is called.
 */
export function withFiles(
  held: FileMap,
  chosen: readonly File[],
  as?: FileName,
): { files: FileMap; added: FileName[]; said: Said[] } {
  const said: Said[] = [];
  const taken = new Map<FileName, File>();
  const twice = new Set<FileName>();
  for (const file of chosen) {
    const name = as ?? recognise(file.name);
    if (!isCsv(file)) {
      said.push({ kind: 'not_csv', given: file.name });
    } else if (name === null) {
      said.push({ kind: 'unknown_name', given: file.name });
    } else if (taken.has(name)) {
      twice.add(name);
    } else {
      const other = FILES.find((each) => {
        const here = held[each];
        return each !== name && here !== undefined && same(here, file);
      });
      if (other) said.push({ kind: 'same_as', file: name, other });
      else taken.set(name, file);
    }
  }
  for (const file of twice) {
    taken.delete(file);
    said.push({ kind: 'twice', file });
  }
  const files: FileMap = { ...held, ...Object.fromEntries(taken) };
  const bytes = Object.values(files).reduce((sum, file) => sum + file.size, 0);
  if (taken.size > 0 && bytes > MAX_BYTES) {
    return { files: held, added: [], said: [...said, { kind: 'too_large', bytes }] };
  }
  return { files, added: [...taken.keys()], said };
}
