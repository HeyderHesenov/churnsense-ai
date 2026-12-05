/**
 * Why a validation figure is not shown: outcomes withheld (the server's
 * reason), no published sweep (the server's note), or neither. The server's
 * words are shown as it sent them unless they are one of its fixed sentences.
 */
import { ServerText, serverText } from '../../components/ui/ServerText';
import { UNAVAILABLE, WITHHELD } from './copy';
import { PERFORMANCE_SERVER, t } from './messages';
import styles from './Performance.module.css';

/**
 * Text the server wrote, with each `backticked` run as code: in the reader's
 * language when it is one of the API's fixed sentences, else as sent, marked
 * as English.
 */
export function Coded({ text }: { text: string }) {
  const shown = serverText(text, PERFORMANCE_SERVER);
  const parts = shown.text
    .split('`')
    .map((part, i) => (i % 2 === 1 ? <code key={i}>{part}</code> : part));
  return shown.lang ? <span lang={shown.lang}>{parts}</span> : <>{parts}</>;
}

/** "Validation outcomes are withheld: <the server's reason>". */
export function Withheld({ reason }: { reason: string }) {
  return t.rich(WITHHELD, <Coded key="reason" text={reason} />);
}

export function Unavailable({
  withheldReason,
  sweepNote,
}: {
  withheldReason: string | null | undefined;
  sweepNote: string | null;
}) {
  return (
    <p className={styles.unavailable}>
      {withheldReason ? (
        <Withheld reason={withheldReason} />
      ) : sweepNote ? (
        <ServerText text={sweepNote} />
      ) : (
        t(UNAVAILABLE)
      )}
    </p>
  );
}
