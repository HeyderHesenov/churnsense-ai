/**
 * Words every dashboard page shares: the shell, the navigation, the common
 * states and the small marks a row carries. A page's own dictionary comes
 * first in its ``translator``; this one last.
 *
 * Translations follow the design's catalog (``docs/LOCALIZATION.md``). The V2
 * Preview's words live under ``src/v2`` alone, so a default build holds none.
 */
import type { Messages } from './translate';
import { translator } from './translate';

export const SHARED: Messages = {
  // --- the product, its sections and pages --------------------------------
  'Retention intelligence': ['Müştəri saxlama analitikası', 'Аналитика удержания'],
  Book: ['Baza', 'База'],
  Model: ['Model', 'Модель'],
  Act: ['Tədbir', 'Действие'],
  Understand: ['Vəziyyəti anla', 'Понять ситуацию'],
  'Trust the model': ['Modelə etibar', 'Доверие к модели'],
  'Take action': ['Tədbir gör', 'Действия'],
  'Executive overview': ['Rəhbərlik icmalı', 'Обзор для руководства'],
  'Where risk sits today': ['Risk bu gün harada cəmlənib', 'Где сегодня сосредоточен риск'],
  'Customer explorer': ['Müştərilər', 'Обзор клиентов'],
  'Every customer, filterable': ['Hər müştəri, filtrlərlə', 'Все клиенты, с фильтрами'],
  'Churn patterns': ['İtki meylləri', 'Закономерности оттока'],
  'Which groups left': ['Hansı qruplar ayrıldı', 'Какие группы ушли'],
  'Model performance': ['Modelin keyfiyyəti', 'Качество модели'],
  'How good, where blind': ['Nə qədər yaxşı, harada kor', 'Насколько хороша, где слепа'],
  Explainability: ['İzah', 'Объяснимость'],
  'What moves the score': ['Risk balına nə təsir edir', 'Что влияет на оценку'],
  'Single customer': ['Tək müştəri', 'Один клиент'],
  'Score and explain one': ['Birini qiymətləndir və izah et', 'Оценить и объяснить'],
  'Retention simulator': ['Saxlama simulyatoru', 'Симулятор удержания'],
  'Choose the cut-off': ['Həddi seç', 'Выбрать порог'],
  'Batch scoring': ['Toplu qiymətləndirmə', 'Пакетная оценка'],
  'Score a CSV file': ['CSV faylını qiymətləndir', 'Оценить CSV-файл'],

  // --- the shell -----------------------------------------------------------
  Navigation: ['Naviqasiya', 'Навигация'],
  Sections: ['Bölmələr', 'Разделы'],
  Breadcrumb: ['Naviqasiya zənciri', 'Навигационная цепочка'],
  'Open navigation menu': ['Naviqasiya menyusunu aç', 'Открыть меню навигации'],
  'Close navigation menu': ['Naviqasiya menyusunu bağla', 'Закрыть меню навигации'],
  'Collapse sidebar': ['Yan paneli yığ', 'Свернуть боковую панель'],
  'Expand sidebar': ['Yan paneli aç', 'Развернуть боковую панель'],
  'Skip to content': ['Məzmuna keç', 'Перейти к содержимому'],
  '{0}: {1}': ['{0}: {1}', '{0}: {1}'],
  '{0}: {1}, {2} customers': ['{0}: {1}, {2} müştəri', '{0}: {1}, {2} {2|клиент|клиента|клиентов}'],
  'Getting started': ['Başlanğıc', 'С чего начать'],
  'New here? Start with three steps': [
    'Yenisiniz? Üç addımla başlayın',
    'Впервые здесь? Начните с трёх шагов',
  ],
  'Hide the getting started guide': ['Başlanğıc bələdçisini gizlət', 'Скрыть вводное руководство'],
  'See where risk sits': ['Riskin harada olduğuna baxın', 'Посмотрите, где риск'],
  'Overview, 1 minute': ['İcmal, 1 dəqiqə', 'Обзор, 1 минута'],
  'Check you can trust it': ['Etibar edə biləcəyinizi yoxlayın', 'Проверьте, можно ли доверять'],
  'Performance and explanations': ['Keyfiyyət və izahlar', 'Качество и объяснения'],
  'Plan a campaign': ['Kampaniya planlayın', 'Спланируйте кампанию'],
  'Pick a cut-off, compare scenarios': [
    'Hədd seçin, ssenariləri müqayisə edin',
    'Выберите порог, сравните сценарии',
  ],
  'you are here': ['siz buradasınız', 'вы здесь'],
  'Decision support, not a decision system. A probability is similarity to past churners, not a causal claim.':
    [
      'Qərar dəstəyidir, qərar verən sistem deyil. Ehtimal əvvəllər ayrılmış müştərilərə oxşarlıqdır, səbəb iddiası deyil.',
      'Поддержка решений, а не система принятия решений. Вероятность — это сходство с ранее ушедшими клиентами, а не утверждение о причине.',
    ],

  // --- the language selector ----------------------------------------------
  'Interface language': ['İnterfeys dili', 'Язык интерфейса'],
  'Interface language: {=0}': ['İnterfeys dili: {=0}', 'Язык интерфейса: {=0}'],
  'Close the language menu': ['Dil menyusunu bağla', 'Закрыть меню языков'],
  'Numbers, dates and currency follow the language. Amounts keep their own currency.': [
    'Rəqəm, tarix və valyuta formatı dilə uyğunlaşır. Məbləğlər öz valyutasında qalır.',
    'Числа, даты и валюты форматируются по языку. Суммы остаются в своей валюте.',
  ],

  // --- pages that could not be shown --------------------------------------
  'Loading the page': ['Səhifə yüklənir', 'Загрузка страницы'],
  'Not found': ['Tapılmadı', 'Не найдено'],
  'There is no page here': ['Burada səhifə yoxdur', 'Здесь нет страницы'],
  'The address does not match any page of the dashboard.': [
    'Bu ünvan paneldəki heç bir səhifəyə uyğun gəlmir.',
    'Этот адрес не соответствует ни одной странице панели.',
  ],
  'Go to the executive overview': ['Rəhbərlik icmalına keç', 'Перейти к обзору для руководства'],
  'Reload the page': ['Səhifəni yenidən yüklə', 'Перезагрузить страницу'],
  'This page could not be shown.': [
    'Bu səhifəni göstərmək mümkün olmadı.',
    'Не удалось показать эту страницу.',
  ],

  // --- common controls and states -----------------------------------------
  'Try again': ['Yenidən cəhd edin', 'Повторить'],
  Rows: ['Sətirlər', 'Строки'],
  'Rows per page': ['Səhifədə sətir', 'Строк на странице'],
  'Previous page': ['Əvvəlki səhifə', 'Предыдущая страница'],
  'Next page': ['Növbəti səhifə', 'Следующая страница'],
  'Page sections': ['Səhifə bölmələri', 'Разделы страницы'],
  'About {0}': ['{0} haqqında', 'Что такое «{0}»'],
  'Copy ID': ['ID-ni kopyala', 'Копировать ID'],
  'Copy {=0}': ['{=0} kopyala', 'Копировать {=0}'],
  'Copied {=0}': ['{=0} kopyalandı', 'Скопировано: {=0}'],
  'The ID could not be copied. Select it and copy it by hand.': [
    'ID-ni kopyalamaq mümkün olmadı. Onu seçib əl ilə kopyalayın.',
    'Не удалось скопировать ID. Выделите его и скопируйте вручную.',
  ],
  'Swipe sideways to see the whole chart.': [
    'Bütün qrafiki görmək üçün yana sürüşdürün.',
    'Проведите в сторону, чтобы увидеть весь график.',
  ],
  SIMULATED: ['SİMULYASİYA', 'СМОДЕЛИРОВАНО'],

  // --- a value on a scale (the simulator's and the customer form's faders) --
  'Lower {0}': ['{0}: azalt', '{0}: уменьшить'],
  'Raise {0}': ['{0}: artır', '{0}: увеличить'],
  '{0} value': ['{0}: dəyər', '{0}: значение'],
  'Reset {0} to': ['{0} ilkin dəyərə qaytar:', 'Сбросить «{0}» к'],
  'no value chosen': ['dəyər seçilməyib', 'значение не выбрано'],
  ' The scale runs from {0} to {1}.': [' Şkala: {0} – {1}.', ' Шкала — от {0} до {1}.'],
  '“{=0}” is not a number.{1}': ['“{=0}” rəqəm deyil.{1}', '«{=0}» — не число.{1}'],
  '{=0} is outside the scale.{1}': ['{=0} şkaladan kənardadır.{1}', '{=0} — вне шкалы.{1}'],
  '{=0} is not one of the values on this scale. The nearest are {1} and {2}.': [
    '{=0} bu şkalanın dəyərlərindən deyil. Ən yaxınları {1} və {2}.',
    '{=0} нет среди значений шкалы. Ближайшие — {1} и {2}.',
  ],

  // --- the risk bands: the label only; the band's name stays the URL value --
  Low: ['Aşağı', 'Низкий'],
  Moderate: ['Orta', 'Умеренный'],
  High: ['Yüksək', 'Высокий'],
  Critical: ['Kritik', 'Критический'],

  // --- a customer's marks (outcome, partition) ----------------------------
  Churned: ['Ayrılıb', 'Ушёл'],
  Stayed: ['Qalıb', 'Остался'],
  Withheld: ['Gizlədilib', 'Скрыт'],
  train: ['təlim', 'обучение'],
  val: ['val.', 'вал.'],
  test: ['test', 'тест'],
  unverified: ['təsdiqlənməyib', 'не проверено'],
  synthetic: ['sintetik', 'синтетический'],
  'Synthetic · no outcome': ['Sintetik · nəticə yoxdur', 'Синтетический · без исхода'],
};

/** The shared words alone, for components every page uses. */
export const t = translator(SHARED);
