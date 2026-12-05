/**
 * The interface language, in every page's header: English, Azerbaijani,
 * Russian, each named in its own language. A choice changes only words and
 * formats: the page, its filters and its address stay as they are, and no
 * figure is asked for again. It is remembered (``i18n/lang``).
 *
 * A button that opens a list of options (the listbox pattern): arrows move
 * between them, Enter or a press chooses, Esc or a press outside closes and
 * gives focus back to the button.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { LANGUAGES, setLanguage, useLanguage, type Lang } from '../../i18n/lang';
import { t } from '../../i18n/shared';
import { icons } from '../icons';
import styles from './Shell.module.css';

export function LanguageSelector() {
  const lang = useLanguage();
  const [open, setOpen] = useState(false);
  const listId = useId();
  const hintId = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const options = useRef<(HTMLButtonElement | null)[]>([]);
  const current = LANGUAGES.find((language) => language.code === lang) ?? LANGUAGES[0];

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>('[role="option"][aria-selected="true"]')?.focus();
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setOpen(false);
      button.current?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && root.current?.contains(event.target)) return;
      setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  const choose = (code: Lang) => {
    setLanguage(code);
    close(true);
  };

  const onOptionKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const moves: Record<string, number> = {
      ArrowDown: index + 1,
      ArrowUp: index - 1,
      Home: 0,
      End: LANGUAGES.length - 1,
    };
    const next = moves[event.key];
    if (next !== undefined) {
      event.preventDefault();
      options.current[(next + LANGUAGES.length) % LANGUAGES.length]?.focus();
    } else if (event.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div ref={root} className={styles.langSelect}>
      <button
        ref={button}
        type="button"
        className={styles.langButton}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        // The name holds what the button shows at every width: the native name, and the
        // short code it shows alone at ≤ 860px (WCAG 2.5.3, label in name). Not in brackets:
        // a bracketed word is not read as part of the name by label-in-name checks (axe).
        aria-label={t('Interface language: {=0}', `${current.name}, ${current.short}`)}
        onClick={() => setOpen(!open)}
      >
        <icons.globe size={15} />
        <span className={styles.hideSm} lang={current.code}>
          {current.name}
        </span>
        <span className={`${styles.langShort} ${styles.showSm}`}>{current.short}</span>
        <icons.chevronDown size={11} strokeWidth={2.4} />
      </button>
      {open && (
        <div className={styles.langPop}>
          <div
            id={listId}
            role="listbox"
            aria-label={t('Interface language')}
            aria-describedby={hintId}
            className={styles.langList}
          >
            {LANGUAGES.map((language, i) => {
              const selected = language.code === lang;
              return (
                <button
                  key={language.code}
                  ref={(node) => {
                    options.current[i] = node;
                  }}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  lang={language.code}
                  className={styles.langOption}
                  onClick={() => choose(language.code)}
                  onKeyDown={(event) => onOptionKey(event, i)}
                >
                  <span className={styles.langName}>{language.name}</span>
                  <span className={styles.langTag}>{language.tag}</span>
                  <span className={styles.langCheck} aria-hidden="true">
                    {selected && <icons.check size={13} strokeWidth={2.6} />}
                  </span>
                </button>
              );
            })}
          </div>
          <p id={hintId} className={styles.langHint}>
            {t('Numbers, dates and currency follow the language. Amounts keep their own currency.')}
          </p>
        </div>
      )}
    </div>
  );
}
