/**
 * The segments and industries of the demo's accounts, in the reader's language: one set of
 * words for every page of V2.5. The address, the API and the files keep the API's own value;
 * one that is not known here is shown as the API gives it.
 */
import { translator, type Messages } from '../i18n/translate';

const SEGMENTS: Messages = {
  SMB: ['Kiçik biznes', 'Малый бизнес'],
  'Mid-Market': ['Orta biznes', 'Средний бизнес'],
  Enterprise: ['İri biznes', 'Крупный бизнес'],
};
const INDUSTRIES: Messages = {
  Software: ['Proqram təminatı', 'Разработка ПО'],
  Healthcare: ['Səhiyyə', 'Здравоохранение'],
  'Financial services': ['Maliyyə xidmətləri', 'Финансовые услуги'],
  Retail: ['Pərakəndə ticarət', 'Розничная торговля'],
  Manufacturing: ['İstehsal', 'Производство'],
  Education: ['Təhsil', 'Образование'],
  Logistics: ['Logistika', 'Логистика'],
  Media: ['Media', 'Медиа'],
  'Professional services': ['Peşəkar xidmətlər', 'Профессиональные услуги'],
};

const t = translator(SEGMENTS, INDUSTRIES);

/** A segment's or an industry's name on the screen. */
export const profileName = (value: string): string => t.known(value);

/** "Kiçik biznes · Proqram təminatı": what of the two is known of an account. */
export const profileLine = (...values: (string | null | undefined)[]): string =>
  values.flatMap((value) => (value ? [profileName(value)] : [])).join(' · ');

/** Letters alike but for their case and marks: "iri biznes" is "İri biznes". */
const alike = new Intl.Collator('en', { sensitivity: 'base' });

/** The API's segment for what a person typed: its value or the name shown, in any case. */
export function segmentValue(typed: string): string {
  const same = (name: string) => alike.compare(name, typed) === 0;
  return Object.keys(SEGMENTS).find((value) => same(value) || same(profileName(value))) ?? typed;
}
