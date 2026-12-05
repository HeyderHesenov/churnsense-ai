/**
 * A small button beside an identifier that copies it, exactly as shown, and
 * says so in a toast. The Clipboard API where the browser allows it; else a
 * selected text field and the older copy command; else the reader is told to
 * copy it by hand. The identifier itself is never translated.
 */
import { t } from '../../i18n/shared';
import { icons } from '../icons';
import styles from './CopyId.module.css';
import { showToast } from './Toast';

/** ``text`` on the clipboard: true when the browser confirmed it. */
export async function copyText(text: string): Promise<boolean> {
  // Absent outside a secure page, whatever the type says.
  const clipboard = (navigator as { clipboard?: Clipboard }).clipboard;
  try {
    if (clipboard) {
      await clipboard.writeText(text);
      return true;
    }
  } catch {
    // Refused (no permission, not a secure page): the fallback below may still work.
  }
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.className = 'sr';
  document.body.append(field);
  field.select();
  let copied: boolean;
  try {
    // The fallback for browsers without the Clipboard API; deprecated, still the only one.
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }
  field.remove();
  return copied;
}

export function CopyId({ id, className }: { id: string; className?: string | undefined }) {
  const copy = async () => {
    const copied = await copyText(id);
    showToast(
      copied
        ? t('Copied {=0}', id)
        : t('The ID could not be copied. Select it and copy it by hand.'),
    );
  };
  return (
    <button
      type="button"
      className={className ? `${styles.button} ${className}` : styles.button}
      aria-label={t('Copy {=0}', id)}
      title={t('Copy ID')}
      onClick={() => void copy()}
    >
      <icons.copy size={13} />
    </button>
  );
}
