import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { navigate, useLocation } from '../../app/router';
import { language, useLanguage } from '../../i18n/lang';
import { renderAt } from '../../test/render';
import { setViewport } from '../../test/viewport';
import { Header } from './Header';
import { Shell } from './Shell';

/** A page with something held only in memory, to show a language change keeps it. */
function Page() {
  const [count, setCount] = useState(0);
  const { search } = useLocation();
  return (
    <>
      <Header section="Book" page="Customer explorer" />
      <button type="button" onClick={() => setCount(count + 1)}>
        held {count}
      </button>
      <output>{search}</output>
    </>
  );
}

/** As ``App`` does: the root reads the language, so the whole tree follows it. */
function Root() {
  useLanguage();
  return (
    <Shell>
      <Page />
    </Shell>
  );
}

function renderPage(path = '/explorer?band=High&q=7590&id=DEMO-0042') {
  return renderAt(<Root />, path);
}

const button = () =>
  screen.getByRole('button', { name: /^Interface language|^İnterfeys dili|^Язык интерфейса/ });

describe('the language selector', () => {
  it('is in the header, names the language in its own words, and lists all three', async () => {
    renderPage();
    // The short code the button shows at ≤ 860px is part of its name (WCAG 2.5.3, label in name).
    expect(button()).toHaveAccessibleName('Interface language: English, EN');
    expect(button()).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(button());
    const list = screen.getByRole('listbox', { name: 'Interface language' });
    const options = within(list).getAllByRole('option');
    expect(options.map((option) => option.getAttribute('lang'))).toEqual(['en', 'az', 'ru']);
    expect(options[0]).toHaveAccessibleName(/English.*en-US/);
    expect(options[1]).toHaveAccessibleName(/Azərbaycan.*az-AZ/);
    expect(options[2]).toHaveAccessibleName(/Русский.*ru-RU/);
    expect(options[0]).toHaveAttribute('aria-selected', 'true');
    expect(options[0]).toHaveFocus();
    expect(
      screen.getByText(
        'Numbers, dates and currency follow the language. Amounts keep their own currency.',
      ),
    ).toBeInTheDocument();
  });

  it('switches the words in place, keeping the address and what is held in memory', async () => {
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'held 0' }));
    await userEvent.click(button());
    await userEvent.click(screen.getByRole('option', { name: /Azərbaycan/ }));
    expect(language()).toBe('az');
    expect(document.documentElement.lang).toBe('az');
    expect(window.localStorage.getItem('churnsense:language')).toBe('az');
    expect(screen.getByRole('navigation', { name: 'Naviqasiya zənciri' })).toHaveTextContent(
      'Baza/Müştərilər',
    );
    expect(document.title).toBe('ChurnSense AI — Müştərilər');
    expect(screen.getByRole('button', { name: 'held 1' })).toBeInTheDocument();
    expect(window.location.pathname + window.location.search).toBe(
      '/explorer?band=High&q=7590&id=DEMO-0042',
    );
    expect(button()).toHaveFocus();
    expect(button()).toHaveAccessibleName('İnterfeys dili: Azərbaycan, AZ');
  });

  it('is remembered on the next visit and survives a change of page', async () => {
    window.localStorage.setItem('churnsense:language', 'ru');
    const { resetLanguage } = await import('../../i18n/lang');
    resetLanguage();
    renderPage();
    expect(button()).toHaveAccessibleName('Язык интерфейса: Русский, RU');
    act(() => navigate('/patterns'));
    expect(screen.getByRole('link', { name: /^Закономерности оттока:/ })).toBeInTheDocument();
  });

  it('closes on Escape, giving focus back, and moves with the arrow keys', async () => {
    renderPage();
    await userEvent.click(button());
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('option', { name: /Azərbaycan/ })).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}{ArrowUp}');
    expect(screen.getByRole('option', { name: /Русский/ })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(button()).toHaveFocus();
    expect(language()).toBe('en');
  });

  it('closes on a press outside', async () => {
    renderPage();
    await userEvent.click(button());
    await userEvent.click(screen.getByRole('button', { name: 'held 0' }));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('shows the short code on a small screen', () => {
    setViewport(800);
    renderPage();
    expect(within(button()).getByText('EN')).toBeInTheDocument();
  });
});
