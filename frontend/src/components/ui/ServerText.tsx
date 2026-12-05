/**
 * Text the API wrote. Shown in the reader's language when it is one of the
 * API's fixed sentences (``i18n/serverMessages``, or a page's own list of
 * them); otherwise exactly as sent, marked ``lang="en"`` so a screen reader
 * pronounces it as English. Nothing here edits or parses what the API said.
 */
import { language } from '../../i18n/lang';
import { SERVER } from '../../i18n/serverMessages';
import { translator, type Messages } from '../../i18n/translate';

const server = translator(SERVER);

/** ``text`` translated when known; ``lang`` is "en" when it stays as the API sent it. */
export function serverText(
  text: string,
  known: Messages = SERVER,
): { text: string; lang: 'en' | undefined } {
  const shown = (known === SERVER ? server : translator(known, SERVER)).known(text);
  return { text: shown, lang: language() !== 'en' && shown === text ? 'en' : undefined };
}

export function ServerText({ text, known }: { text: string; known?: Messages }) {
  const shown = serverText(text, known);
  return shown.lang ? <span lang={shown.lang}>{shown.text}</span> : shown.text;
}
