/**
 * The V2 Preview's requests: the Data Hub preview (M1) and the Retention
 * Workbench's three reads (M2), nothing else. Typed by the schema the API
 * itself exports with the preview on (``npm run openapi:v2``), and sent through
 * the app's one client (``api/client``), so errors, aborts and the same-origin
 * rules are the V1 pages' own.
 *
 * Every figure is the API's. Nothing here or in a V2 page computes an amount,
 * a level, an order or a summary.
 */
import { keepPreviousData, skipToken, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { request } from '../api/client';
import type { components, operations } from '../api/v2.schema';

type Schemas = components['schemas'];

export type ImportPreview = Schemas['ImportPreviewResponse'];
export type AccountSnapshot = Schemas['AccountSnapshot'];
export type ColumnRef = Schemas['ColumnRef'];
export type RowIssue = Schemas['RowIssue'];
export type PortfolioSummary = Schemas['PortfolioSummary'];
export type CurrencySummary = Schemas['CurrencySummary'];
export type DatasetInfo = Schemas['DatasetInfo'];
/** One page of the list, in an order this front end asks for: ``call_order`` is not one yet. */
export type AccountPage = Schemas['AccountPage'];
export type AccountRow = Schemas['AccountRow'];
export type AccountDetail = Schemas['AccountDetail'];
export type Assessment = Schemas['Assessment'];
export type Indicator = Schemas['Indicator'];
export type HistoryEntry = Schemas['HistoryEntry'];
export type RetentionByQuarter = Schemas['RetentionByQuarter'];
export type CustomerLifetime = Schemas['CustomerLifetime'];
export type LifetimePoint = Schemas['LifetimePoint'];
export type RevenueMovement = Schemas['RevenueMovement'];
export type AccountYear = Schemas['AccountYear'];
export type CurrencyMovement = Schemas['CurrencyMovement'];
export type RevenueMonth = Schemas['RevenueMonth'];

export type AccountStatus = AccountRow['status'];
export type Level = NonNullable<Assessment['level']>;
export type LevelFilter = Schemas['AppliedFilters']['level'][number];
export type SortKey = AccountPage['sort'];
export type PreviewStatus = ImportPreview['status'];

/** The seven files checked together (V2.5, release 2). */
export type FilesCheck = Schemas['FilesCheckResponse'];
export type FileReport = Schemas['FileReport'];
export type FilesResult = Schemas['Result'];
export type FileName = FileReport['file'];
export type CheckId = Schemas['Check']['id'];
export type ChoiceName = FilesCheck['choices']['waiting'][number];
export type Choices = Pick<FilesCheck['choices'], ChoiceName>;

/** The list's query string, exactly as the API declares it. */
export type AccountQuery = NonNullable<
  operations['accounts_api_v2_accounts_get']['parameters']['query']
>;

export const PREVIEW_PATH = '/v2/imports/preview';
export const SUMMARY_PATH = '/v2/portfolio/summary';
export const ACCOUNTS_PATH = '/v2/accounts';

/** Every V2 path this front end requests: the M1 and M2 routes, and no other. */
export const V2_API_PATHS = [PREVIEW_PATH, SUMMARY_PATH, ACCOUNTS_PATH] as const;

/** What only the generated history answers (V2.5, release 2): its API has no other address. */
const COHORTS = {
  retention: '/v2/cohorts/retention',
  lifetime: '/v2/cohorts/lifetime',
  revenue: '/v2/cohorts/revenue',
} as const;
const FILES = {
  /** Checks up to seven files together. */
  check: '/v2/imports/files',
  /** The same answer for the seven example files. */
  example: '/v2/imports/example',
  /** A small part of them, to download and send back. */
  sample: '/v2/imports/example/files',
} as const;
export const V2_HISTORY_API_PATHS = [...Object.values(COHORTS), ...Object.values(FILES)];

export const v2Keys = {
  summary: ['v2', 'portfolio-summary'] as const,
  accounts: (query: AccountQuery) => ['v2', 'accounts', query] as const,
  account: (id: string) => ['v2', 'account', id] as const,
  year: (id: string) => ['v2', 'account', id, 'year'] as const,
  cohorts: (part: keyof typeof COHORTS) => ['v2', 'cohorts', part] as const,
};

export function usePortfolioSummary(): UseQueryResult<PortfolioSummary> {
  return useQuery({
    queryKey: v2Keys.summary,
    queryFn: ({ signal }) => request<PortfolioSummary>(SUMMARY_PATH, { signal }),
  });
}

/** One page of the list; the page shown stays while the next one loads. */
export function useAccounts(query: AccountQuery): UseQueryResult<AccountPage> {
  return useQuery({
    queryKey: v2Keys.accounts(query),
    queryFn: ({ signal }) => request<AccountPage>(ACCOUNTS_PATH, { query, signal }),
    placeholderData: keepPreviousData,
  });
}

/** One account, or nothing asked while no ID is given. */
export function useAccount(id: string | null): UseQueryResult<AccountDetail> {
  return useQuery({
    queryKey: v2Keys.account(id ?? ''),
    queryFn:
      id === null
        ? skipToken
        : ({ signal }) =>
            request<AccountDetail>(`${ACCOUNTS_PATH}/${encodeURIComponent(id)}`, { signal }),
  });
}

/** The account's last 52 weeks; asked only of the generated history (V2.5, release 2). */
export function useAccountYear(id: string): UseQueryResult<AccountYear> {
  return useQuery({
    queryKey: v2Keys.year(id),
    queryFn: ({ signal }) =>
      request<AccountYear>(`${ACCOUNTS_PATH}/${encodeURIComponent(id)}/year`, { signal }),
  });
}

/** One part of the cohorts, in one answer: nothing is chosen on the server. */
const cohorts = <T>(part: keyof typeof COHORTS) => ({
  queryKey: v2Keys.cohorts(part),
  queryFn: ({ signal }: { signal: AbortSignal }) => request<T>(COHORTS[part], { signal }),
});

export const useRetentionByQuarter = () => useQuery(cohorts<RetentionByQuarter>('retention'));
export const useCustomerLifetime = () => useQuery(cohorts<CustomerLifetime>('lifetime'));
export const useRevenueMovement = () => useQuery(cohorts<RevenueMovement>('revenue'));

/** A mapping as the reader made it: ``[source, target]`` pairs, in order. */
export type Pairs = readonly (readonly [string, string])[];

export interface PreviewRequest {
  file: File;
  /** Column name -> canonical field. When sent, complete and the only mapping used. */
  mapping?: Pairs | undefined;
  /** Source status value -> canonical status; left out when empty. */
  statusMapping?: Pairs | undefined;
}

/**
 * ``pairs`` as a JSON object, written pair by pair: a name given twice stays
 * twice, so the server - which refuses a repeated key - says so, rather than
 * the browser keeping the last one unseen.
 */
export function pairsJson(pairs: Pairs): string {
  return `{${pairs.map(([key, value]) => `${JSON.stringify(key)}:${JSON.stringify(value)}`).join(',')}}`;
}

/**
 * Ask the server what ``file`` would import. The file is sent once, checked in
 * memory and discarded with the response: nothing is stored or committed.
 */
export function previewImport(
  { file, mapping, statusMapping }: PreviewRequest,
  signal: AbortSignal,
): Promise<ImportPreview> {
  const form = new FormData();
  form.append('file', file, file.name);
  if (mapping) form.append('mapping', pairsJson(mapping));
  if (statusMapping && statusMapping.length > 0) {
    form.append('status_mapping', pairsJson(statusMapping));
  }
  return request<ImportPreview>(PREVIEW_PATH, { method: 'POST', form, signal });
}

/** The address of the small example to download: a plain same-origin link. */
export const SAMPLE_FILES_URL = `/api${FILES.sample}`;

export interface FilesRequest {
  files: Readonly<Partial<Record<FileName, File>>>;
  /** As ``PreviewRequest.mapping``, for each file the reader mapped. */
  mappings: Readonly<Partial<Record<FileName, Pairs>>>;
  /** Source status value -> status, of the invoices. */
  statuses: Pairs;
  choices: Choices;
}

const chosen = (choices: Choices): [string, string][] =>
  Object.entries(choices).flatMap(([name, value]) => (value === null ? [] : [[name, value]]));

/**
 * Ask the server what the files hold together. As ``previewImport``: they are sent, checked in
 * memory and discarded with the response, so a changed mapping or choice sends them again.
 */
export function checkFiles(
  { files, mappings, statuses, choices }: FilesRequest,
  signal: AbortSignal,
): Promise<FilesCheck> {
  const form = new FormData();
  for (const [name, file] of Object.entries(files)) form.append(name, file, file.name);
  for (const [name, pairs] of Object.entries(mappings)) {
    if (name in files) form.append(`mapping.${name}`, pairsJson(pairs));
  }
  if (statuses.length > 0 && files.invoices) {
    form.append('status_mapping.invoices', pairsJson(statuses));
  }
  for (const [name, value] of chosen(choices)) form.append(name, value);
  return request<FilesCheck>(FILES.check, { method: 'POST', form, signal });
}

/** The same for the seven example files, which the server already has. */
export function checkExample(choices: Choices, signal: AbortSignal): Promise<FilesCheck> {
  return request<FilesCheck>(FILES.example, {
    query: Object.fromEntries(chosen(choices)),
    signal,
  });
}
