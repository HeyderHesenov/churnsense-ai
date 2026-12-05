import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setLanguage } from '../../i18n/lang';
import { CopyId } from './CopyId';
import { clearToast, showToast, Toaster } from './Toast';

afterEach(() => clearToast());

const toaster = () => document.querySelector('[data-toaster]');

describe('copying an ID', () => {
  it('puts the ID on the clipboard as shown and says so', async () => {
    const user = userEvent.setup();
    render(
      <>
        <CopyId id="DEMO-0042" />
        <Toaster />
      </>,
    );
    await user.click(screen.getByRole('button', { name: 'Copy DEMO-0042' }));
    expect(await navigator.clipboard.readText()).toBe('DEMO-0042');
    expect(toaster()).toHaveTextContent('Copied DEMO-0042');
  });

  it('says so in the reader’s language, the ID untranslated', async () => {
    const user = userEvent.setup();
    act(() => setLanguage('ru'));
    render(
      <>
        <CopyId id="DEMO-ACC-000188" />
        <Toaster />
      </>,
    );
    await user.click(screen.getByRole('button', { name: 'Копировать DEMO-ACC-000188' }));
    expect(toaster()).toHaveTextContent('Скопировано: DEMO-ACC-000188');
  });

  it('tells the reader to copy by hand when the browser refuses', async () => {
    const user = userEvent.setup();
    render(
      <>
        <CopyId id="DEMO-0042" />
        <Toaster />
      </>,
    );
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    // jsdom has no copy command: the fallback fails too.
    await user.click(screen.getByRole('button', { name: 'Copy DEMO-0042' }));
    expect(toaster()).toHaveTextContent(
      'The ID could not be copied. Select it and copy it by hand.',
    );
  });

  it('lets the toast go after 2.6 seconds, and a new one restarts the wait', () => {
    vi.useFakeTimers();
    try {
      render(<Toaster />);
      act(() => showToast('Downloaded scores.csv'));
      expect(toaster()).toHaveTextContent('Downloaded scores.csv');
      act(() => {
        vi.advanceTimersByTime(2000);
      });
      act(() => showToast('Copied DEMO-0042'));
      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(toaster()).toHaveTextContent('Copied DEMO-0042');
      act(() => {
        vi.advanceTimersByTime(700);
      });
      expect(toaster()).toBeEmptyDOMElement();
    } finally {
      vi.useRealTimers();
    }
  });
});
