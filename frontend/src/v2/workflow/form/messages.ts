/** The words under a long field that nears its limit (V2.5, release 1), in Azerbaijani and Russian. */
import { translator, type Messages } from '../../../i18n/translate';

export const FORM: Messages = {
  '{0} {0|character|characters} left': [
    '{0} simvol qalıb',
    '{0|Остался|Осталось|Осталось} {0} {0|символ|символа|символов}',
  ],
  'The text is close to its limit of {0} characters.': [
    'Mətn {0} simvolluq həddə yaxınlaşır.',
    'Текст близок к пределу в {0} {0|символ|символа|символов}.',
  ],
  'The text has reached its limit of {0} characters.': [
    'Mətn {0} simvolluq həddə çatıb.',
    'Текст достиг предела в {0} {0|символ|символа|символов}.',
  ],
};

export const t = /* @__PURE__ */ translator(FORM);
