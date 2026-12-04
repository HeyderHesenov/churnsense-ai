/** tests/test_wording.py's CAUSAL, which reads the built bundle too: words no page may use. */
export const CAUSAL =
  /\b(causes|caused by|causing|drives?|driven by|driving|will prevent|prevents?|leads? to|guarantees?|guaranteed)\b/i;

/**
 * The same rule in Azerbaijani and Russian: verbs and phrases that make one
 * thing the cause of another, or promise an outcome. A bare noun that names
 * the idea in order to deny it ("səbəb iddiası deyil", "не утверждение о
 * причине") is allowed, as "causal claim" is in English.
 */
export const CAUSAL_AZ =
  /(səbəb ol(ur|ub|an|acaq|du)|səbəbindən|səbəbiylə|nəticəsində|gətirib çıxar|zəmanət|qarşısını al(ır|acaq))/iu;
export const CAUSAL_RU =
  /(вызыва(ет|ют|ло|л)|вызвал|привод(ит|ят) к|привел[аио]? к|привёл к|из-за|является причиной|являются причиной|гарантир|предотвра)/iu;
