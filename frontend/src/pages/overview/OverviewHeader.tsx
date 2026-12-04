/**
 * The overview's header: the customer search (it filters the retention
 * queue; "/" anywhere on the page puts the cursor in it), the provenance of
 * the data and model, and the scored export.
 */
import { useEffect, useRef } from 'react';
import { exportUrl } from '../../api/client';
import type { ModelInfo } from '../../api/queries';
import { icons } from '../../components/icons';
import { Header } from '../../components/shell/Header';
import { Button, ButtonLink } from '../../components/ui/Button';
import { SearchField } from '../../components/ui/Field';
import { Popover } from '../../components/ui/Popover';
import { cleanCustomerId, MAX_CUSTOMER_ID } from '../../lib/customerId';
import { useSettledDraft } from '../../app/useSettledDraft';
import { ServerText } from '../../components/ui/ServerText';
import { t } from './messages';
import styles from './Overview.module.css';

interface OverviewHeaderProps {
  info: ModelInfo | undefined;
  /** The search in the address. */
  query: string;
  onSearch: (query: string) => void;
}

export function OverviewHeader({ info, query, onSearch }: OverviewHeaderProps) {
  return (
    <Header
      section="Book"
      page="Executive overview"
      brandOnSmall
      search={<Search query={query} onSearch={onSearch} />}
    >
      {info && <Provenance info={info} />}
      <ButtonLink href={exportUrl({})} download size="lg" className={styles.hideSm}>
        <icons.download size={15} />
        {t('Export scored CSV')}
      </ButtonLink>
    </Header>
  );
}

/** Whether a key pressed in ``target`` is someone typing: "/" is then a character, not a shortcut. */
export function typingIn(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}

/**
 * Typed text settles for 250 ms before it reaches the address (and so the
 * queue's request). A search cleared elsewhere (the queue's chip) clears the
 * box too. "/" pressed outside a text field puts the cursor in the box.
 */
function Search({ query, onSearch }: { query: string; onSearch: (query: string) => void }) {
  const [draft, setDraft] = useSettledDraft(query, onSearch);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const input = box.current?.querySelector('input');
    if (!input) return;
    input.setAttribute('aria-keyshortcuts', '/');
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.defaultPrevented || typingIn(event.target)) return;
      event.preventDefault();
      input.focus();
      input.select();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div ref={box} className={styles.searchBox}>
      <SearchField
        label={t('Find a customer by ID')}
        placeholder={t('Find a customer ID…')}
        value={draft}
        maxLength={MAX_CUSTOMER_ID}
        onChange={(value) => setDraft(cleanCustomerId(value))}
      />
      {draft === '' && (
        <span className={styles.kbd} aria-hidden="true" title={t('Press / to search')}>
          /
        </span>
      )}
    </div>
  );
}

/** "16320c9c…5e91": enough of a digest to compare by eye. */
function short(digest: string): string {
  return `${digest.slice(0, 8)}…${digest.slice(-4)}`;
}

function Provenance({ info }: { info: ModelInfo }) {
  const provenance = info.provenance;
  const verified = provenance?.verified === true;
  return (
    <Popover
      label={t('Data provenance')}
      className={styles.provenance}
      trigger={(props) => (
        <Button {...props} variant={verified ? 'status' : 'outline'} size="lg">
          {verified ? <icons.shield size={14} /> : <icons.warning size={14} />}
          <span>
            {/* The space stays outside the hidden word, so the name reads right at any width. */}
            <span className={styles.hideSm}>{t('Provenance')}</span>{' '}
            {verified ? t('verified') : t('not verified')}
          </span>
          <icons.chevronDown size={12} />
        </Button>
      )}
    >
      <dl className={styles.facts}>
        <div>
          <dt>{t('Dataset SHA-256')}</dt>
          <dd className={verified ? styles.ok : undefined}>
            {provenance?.data_sha256 ? short(provenance.data_sha256) : t('unknown')}
            {verified && ' ✓'}
          </dd>
        </div>
        <div>
          <dt>{t('Split digest')}</dt>
          <dd className={verified ? styles.ok : undefined}>
            {verified ? t('matches model ✓') : t('not verified')}
          </dd>
        </div>
        <div>
          <dt>{t('Model artifact')}</dt>
          <dd>{info.model_sha256 ? short(info.model_sha256) : t('unknown')}</dd>
        </div>
        <div>
          <dt>{t('Served on')}</dt>
          <dd>{t('{=0} · local only', window.location.host)}</dd>
        </div>
      </dl>
      <p className={styles.factsNote}>
        {verified || !provenance?.withheld_reason
          ? t(
              "Partition membership is trusted only while both digests match the model's record; otherwise every outcome on this page is withheld.",
            )
          : t.rich(
              'Every outcome on this page is withheld: {0}',
              <ServerText text={provenance.withheld_reason} />,
            )}
      </p>
    </Popover>
  );
}
