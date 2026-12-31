/**
 * How many characters a long field still takes, under it, once its limit is near. It is read
 * out twice on the way, when the limit comes near and when it is reached, never at a letter.
 */
import styles from './CharactersLeft.module.css';
import { t } from './messages';

/** The last 100 characters; of a shorter field the last fifth. */
const near = (max: number) => Math.min(100, Math.floor(max / 5));

export function CharactersLeft({ text, max }: { text: string; max: number }) {
  // As the browser counts for ``maxlength``.
  const left = max - text.length;
  const close = left <= near(max);
  return (
    <div className={styles.left}>
      {close && <span>{t('{0} {0|character|characters} left', Math.max(0, left))}</span>}
      <span role="status" className="sr">
        {close &&
          t(
            left > 0
              ? 'The text is close to its limit of {0} characters.'
              : 'The text has reached its limit of {0} characters.',
            max,
          )}
      </span>
    </div>
  );
}
