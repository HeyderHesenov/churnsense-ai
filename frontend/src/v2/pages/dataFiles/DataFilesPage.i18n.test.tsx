/**
 * The seven files in Azerbaijani and Russian: with every part, row and detail open nothing is
 * left untranslated, and only names of files, columns and codes stay as they are.
 */
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { Shell } from '../../../components/shell/Shell';
import { englishWordsIn, expectNothingUntranslated, useLanguageInTest } from '../../../test/i18n';
import { renderAt } from '../../../test/render';
import { server } from '../../../test/server';
import type { FilesCheck } from '../../api';
import captured from '../../test/dataFiles.fixtures.json';
import { summary, SUMMARY, v2Answer } from '../../test/v2Api';
import DataFilesPage from './DataFilesPage';
import { fileIssueWords } from './issues';

const answers = captured as unknown as Record<string, FilesCheck>;
const csv = (name: string) => new File([`${name}\n1\n`], `${name}.csv`, { type: 'text/csv' });

/** Codes and units the design keeps in every language. */
const KEPT = ['CSV', 'UTF', 'YYYY', 'MRR', 'NPS', 'ISO', 'SMB', 'EUR', 'USD', 'ChurnSense'];

/** The page's text without what is kept as it is: marked names and server English, names inside a sentence. */
function shownText(): string {
  const main = screen.getByRole('main').cloneNode(true) as HTMLElement;
  for (const kept of main.querySelectorAll('[lang="en"], [translate="no"], option')) kept.remove();
  const texts: string[] = [];
  const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) texts.push(walker.currentNode.textContent ?? '');
  const columns = Object.values(answers).flatMap(({ files }) =>
    files.flatMap(({ contract }) => contract.map(({ name }) => name)),
  );
  const names = new Set([...columns, 'pilot_assigned_calls', 'pilot_assigned_no_calls']);
  return texts
    .join('\n')
    .replace(/\b[a-z_]+\.csv\b|'[a-z_]+'/g, '')
    .replace(/\b[a-z_]+\b/g, (word) => (names.has(word) ? '' : word));
}

describe.each(['az', 'ru'] as const)('the Data Hub of seven files in %s', (lang) => {
  it.each(Object.keys(answers))('leaves no word in English: %s', async (kind) => {
    useLanguageInTest(lang);
    const answer = answers[kind];
    if (!answer) throw new Error(kind);
    server.use(
      v2Answer('get', SUMMARY, summary()),
      http.post('/api/v2/imports/files', () => HttpResponse.json(answer)),
    );
    renderAt(
      <Shell>
        <DataFilesPage />
      </Shell>,
      '/v2/data-hub',
    );
    // Azerbaijani has the same letters: there the dictionary's own account of itself must do.
    const words = (at: string) => {
      if (lang === 'ru') expect.soft(englishWordsIn(shownText(), KEPT), at).toEqual([]);
    };
    words('empty');
    const input = document.querySelector<HTMLInputElement>('input[type="file"][multiple]');
    if (!input) throw new Error('nowhere to put the files');
    await userEvent.upload(
      input,
      [csv('accounts'), csv('subscriptions'), csv('unknown'), new File(['a'], 'accounts.pdf')],
      { applyAccept: false },
    );
    const tabs = screen.getAllByRole('tab');
    for (const [i, tab] of tabs.entries()) {
      await userEvent.click(tab);
      if (i === 1)
        await waitFor(() => expect(document.getElementById('checks-verdict')).not.toBeNull());
      for (const closed of document.querySelectorAll('main details:not([open]) > summary'))
        await userEvent.click(closed);
      for (const row of document.querySelectorAll('main [role="table"] button[aria-expanded]'))
        await userEvent.click(row);
      words(`part ${String(i + 1)}`);
    }
    expectNothingUntranslated();
  });

  it('words each problem of the files by its code, and never in English', () => {
    useLanguageInTest(lang);
    for (const { files } of Object.values(answers)) {
      for (const { problems, warnings } of files) {
        for (const [kind, issues] of [
          ['problem', problems],
          ['warning', warnings],
        ] as const)
          for (const issue of issues) {
            const { text, detail } = fileIssueWords(issue, kind);
            expect(detail, issue.code).toBeNull();
            expect(text, issue.code).not.toBe(issue.message);
          }
      }
    }
  });
});
