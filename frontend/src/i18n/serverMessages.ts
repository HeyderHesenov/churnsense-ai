/**
 * Sentences the API sends as fixed text (``api/schemas.py``,
 * ``score_disclosure.py``), in Azerbaijani and Russian. A sentence is shown
 * translated only when the API sent exactly this English; anything else is
 * shown as the API wrote it, marked as English (``ServerText``).
 */
import type { Messages } from './translate';

export const SERVER: Messages = {
  'Synthetic demo customers': ['Sintetik demo müştəriləri', 'Синтетические демо-клиенты'],
  'IBM Telco sample': ['IBM Telco nümunəsi', 'Выборка IBM Telco'],
  'Every customer listed here was generated for this demo. None is a row of the IBM Telco sample, and none has an observed outcome.':
    [
      'Burada sadalanan hər müştəri bu demo üçün yaradılıb. Heç biri IBM Telco nümunəsinin sətri deyil və heç birinin müşahidə edilmiş nəticəsi yoxdur.',
      'Каждый клиент в этом списке сгенерирован для демо. Ни один из них не является строкой выборки IBM Telco, и ни у одного нет наблюдаемого исхода.',
    ],
  'Illustrative: these counts, charges and revenue at risk are of the synthetic demo customers, scored by the served model. They are not measured results.':
    [
      'İllüstrativdir: bu saylar, ödənişlər və risk altındakı gəlir xidmətdəki modelin qiymətləndirdiyi sintetik demo müştərilərinə aiddir. Bunlar ölçülmüş nəticələr deyil.',
      'Иллюстрация: эти количества, платежи и выручка под риском относятся к синтетическим демо-клиентам, оценённым рабочей моделью. Это не измеренные результаты.',
    ],
  "Observed churn rates, patterns and validation figures are aggregates of the IBM Telco sample's training and validation partitions. No row of that dataset is served. Figures that split validation customers by score are given only at cuts with at least 20 churners and 20 stayers between any two of them; the peak and the recommendation are read among those cuts.":
    [
      'Müşahidə edilən itki dərəcələri, meyllər və validasiya göstəriciləri IBM Telco nümunəsinin təlim və validasiya hissələrinin ümumiləşdirilmiş göstəriciləridir. Həmin datasetin heç bir sətri təqdim edilmir. Validasiya müştərilərini bala görə bölən göstəricilər yalnız istənilən iki hədd arasında ən azı 20 ayrılan və 20 qalan müştəri olan həddlərdə verilir; pik və tövsiyə bu həddlər arasından götürülür.',
      'Наблюдаемые доли оттока, закономерности и показатели валидации — агрегаты обучающей и валидационной частей выборки IBM Telco. Ни одна строка этого набора данных не передаётся. Показатели, делящие клиентов валидации по оценке, приводятся только на порогах, между любыми двумя из которых не менее 20 ушедших и 20 оставшихся клиентов; пик и рекомендация выбираются среди этих порогов.',
    ],
  'The validation sweep is not published here: no set of thresholds keeps at least 20 churners and 20 stayers between every two of them, so neither the sweep nor any figure at a threshold is shown.':
    [
      'Validasiya üzrə hədd təhlili burada dərc edilmir: heç bir hədd dəsti hər iki hədd arasında ən azı 20 ayrılan və 20 qalan müştərini saxlamır. Nə təhlil, nə də hər hansı həddə aid göstərici göstərilmir.',
      'Перебор порогов на валидации здесь не публикуется: ни один набор порогов не сохраняет не менее 20 ушедших и 20 оставшихся клиентов между любыми двумя порогами. Не показываются ни перебор, ни показатели при каком-либо пороге.',
    ],
};
