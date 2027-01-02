import { describe, expect, it } from 'vitest';
import { FILES, MAX_BYTES, recognise, withFiles, type FileMap } from './seven';

const file = (name: string, text = name, lastModified = 1) =>
  new File([text], name, { type: 'text/csv', lastModified });
/** A file that says it is this large: none is read here. */
const large = (name: string, size: number) =>
  Object.defineProperty(file(name), 'size', { value: size });

describe('the name of a file', () => {
  it('is one of the seven in any case, with .csv and nothing more', () => {
    for (const name of FILES) {
      expect(recognise(`${name}.csv`)).toBe(name);
      expect(recognise(` ${name.toUpperCase()}.CSV `)).toBe(name);
    }
    for (const other of ['accounts (1).csv', 'account.csv', 'my_accounts.csv', '.csv', 'usage.csv'])
      expect(recognise(other), other).toBeNull();
  });
});

describe('the files just chosen', () => {
  it('take their places beside those already here', () => {
    const held: FileMap = { accounts: file('accounts.csv') };
    const { files, added, said } = withFiles(held, [
      file('Subscriptions.CSV'),
      file('invoices.csv'),
    ]);
    expect(Object.keys(files)).toEqual(['accounts', 'subscriptions', 'invoices']);
    expect(added).toEqual(['subscriptions', 'invoices']);
    expect(said).toEqual([]);
  });

  it('are told apart when they are no CSV file or none of the seven', () => {
    const { added, said } = withFiles({}, [
      file('accounts.csv'),
      file('accounts.xlsx'),
      file('customers.csv'),
    ]);
    expect(added).toEqual(['accounts']);
    expect(said).toEqual([
      { kind: 'not_csv', given: 'accounts.xlsx' },
      { kind: 'unknown_name', given: 'customers.csv' },
    ]);
  });

  it('are neither taken when two are the same one', () => {
    const { files, added, said } = withFiles({}, [
      file('accounts.csv', 'a'),
      file('ACCOUNTS.csv', 'b'),
      file('ACCOUNTS.CSV', 'c'),
      file('invoices.csv'),
    ]);
    expect(added).toEqual(['invoices']);
    expect(files.accounts).toBeUndefined();
    expect(said).toEqual([{ kind: 'twice', file: 'accounts' }]);
  });

  it('go where the reader puts them whatever they are called, but not to two places', () => {
    const mine = file('export-2026.csv');
    const first = withFiles({}, [mine], 'invoices');
    expect(first.files.invoices).toBe(mine);
    const second = withFiles(first.files, [mine], 'accounts');
    expect(second.added).toEqual([]);
    expect(second.said).toEqual([{ kind: 'same_as', file: 'accounts', other: 'invoices' }]);
    // The same place again is a replacement.
    expect(withFiles(first.files, [mine], 'invoices').added).toEqual(['invoices']);
    expect(withFiles({}, [file('accounts.pdf')], 'accounts').said).toEqual([
      { kind: 'not_csv', given: 'accounts.pdf' },
    ]);
  });

  it('change nothing when all together are over the limit, and a replacement counts once', () => {
    const held: FileMap = { accounts: large('accounts.csv', MAX_BYTES - 10) };
    const over = withFiles(held, [large('invoices.csv', 11)]);
    expect(over.files).toBe(held);
    expect(over.added).toEqual([]);
    expect(over.said).toEqual([{ kind: 'too_large', bytes: MAX_BYTES + 1 }]);
    expect(withFiles(held, [large('invoices.csv', 10)]).added).toEqual(['invoices']);
    expect(withFiles(held, [large('accounts.csv', MAX_BYTES)]).added).toEqual(['accounts']);
  });
});
