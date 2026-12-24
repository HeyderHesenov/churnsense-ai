/**
 * The words that change with release 1 of V2.5, as a search of the built files can tell
 * them apart. A word that is right in one place and wrong in another ("мес." in a narrow
 * table, "Bəli" as an answer) cannot be searched for: ``i18n/words.test`` reads those from
 * their dictionaries.
 */
export const BEFORE: readonly RegExp[] = [
  /qeydiyyat/i,
  /включени[еяюй]/i,
  /Sahə \(sənaye\)/,
  /CSV faylı seçin/,
  /Выберите CSV-файл/,
  /Nəticə pəncərəsi, gün/,
  /Окно исхода, дней/,
  /nəticələr, zamanda/,
  /Zamanda ardıcıllıq/,
  /\{1\} içindən \{0\}/,
];

export const AFTER: readonly RegExp[] = [
  /Hesabların qoşulması/,
  /Начало набора/,
  /CSV faylı seç(?!i)/,
  /Выбрать CSV-файл/,
  /Nəticə neçə gün gözlənilir/,
  /Сколько дней ждать исхода/,
  /zaman ardıcıllığı ilə/,
];

/** Those of ``words`` that ``text`` holds. */
export function found(words: readonly RegExp[], text: string): string[] {
  return words.filter((word) => word.test(text)).map(String);
}
