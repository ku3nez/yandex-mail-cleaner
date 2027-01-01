# Adblock & Anti-Tracker for Yandex Mail

Лёгкое расширение Manifest V3 для Chromium-браузеров (Chrome, Яндекс.Браузер, Edge, Brave, Vivaldi).
Убирает рекламу и плавающий виджет «Алиса Про» в Яндекс Почте, а также блокирует рекламные сети и трекеры Яндекса на сетевом уровне через `declarativeNetRequest`.

## Возможности

- **Скрытие рекламы в Яндекс Почте** (`mail.yandex.ru`, `.com`, `.by`, `.kz`):
  - верхний рекламный баннер;
  - правая колонка с карточками и кнопкой «Отключить рекламу»;
  - плавающий виджет «Алиса Про» (можно включать/выключать отдельно);
  - компактный блок места: убирает большую кнопку «Увеличить место» / «Купить место», оставляя индикатор занятых ГБ.
  - Скрытие работает через CSS (`display: none !important`), не удаляя узлы из DOM и не ломая React.
  - Тела писем и строки со списком писем защищены от ложных срабатываний.
- **Блокировка рекламных сетей Яндекса (`rules/ads.json`)**:
  - `yabs.yandex.*`, `an.yandex.*`, `ads.adfox.ru`, `banners.adfox.ru`, `matchid.adfox.yandex.ru`, `awaps.yandex.net`, `bs.yandex.ru`, `yandex.*/ads/`, `direct.yandex.ru/ads/` и рекламные подкаталоги `avatars.mds.yandex.net` (`get-direct`, `get-yabs_performance`, `get-adfox-content`).
- **Блокировка трекеров Яндекса (`rules/trackers.json`)**:
  - Яндекс Метрика и Вебвизор: `mc.yandex.*`, `mc.webvisor.*`, `yandex.*/metrika/`, `metrika.yandex.ru/watch`, `metrika.yandex.ru/pixel`;
  - Телеметрия кликов и логов: `yandex.*/clck/`, `mail.yandex.*/clck/`, `appmetrica.yandex.ru`, `api.appmetrica.yandex.ru`, `log.strm.yandex.ru`, `ym-track.yandex.ru`, `yandex.*/an/`.
- **Минимальные права**: только `declarativeNetRequest` и `storage` — без `<all_urls>`, доступа к истории и содержимому страниц вне Яндекс Почты.

## Установка

### Из GitHub Releases (рекомендуемый способ)
1. Скачайте `yandex-mail-cleaner-v1.0.0.zip` со страницы [Releases](https://github.com/ku3nez/yandex-mail-cleaner/releases/tag/v1.0.0).
2. Распакуйте архив в удобную постоянную папку (не удаляйте её после установки).
3. Откройте страницу расширений в браузере:
   - Chrome: `chrome://extensions`
   - Яндекс.Браузер: `browser://extensions`
   - Edge: `edge://extensions`
   - Brave: `brave://extensions`
4. Включите **«Режим разработчика»** (Developer mode) в правом верхнем углу.
5. Нажмите **«Загрузить распакованное расширение»** (Load unpacked) и выберите распакованную папку.
6. Откройте (или перезагрузите) Яндекс Почту.

### Из исходников (через Git)
```bash
git clone https://github.com/ku3nez/yandex-mail-cleaner.git
```
Далее выполните шаги 3–6, выбрав склонированную папку `yandex-mail-cleaner`.

## Управление

Нажмите на иконку расширения, чтобы включить или выключить нужные модули:
- **Скрывать рекламу в Яндекс Почте**
- **Блокировать рекламные сети Яндекса**
- **Блокировать трекеры Яндекса**
- **Скрывать виджет «Алиса Про»**
- **Компактный блок места**

На самой иконке расширения отображается количество заблокированных рекламных и трекинг-запросов на текущей вкладке.

## Поддержать проект

Если расширение оказалось полезным, можно поддержать автора через Tribute:  
https://web.tribute.tg/d/VLb

## Структура

```text
yandex-mail-cleaner/
├── manifest.json
├── background.js
├── content.css
├── content.js
├── popup.html
├── popup.css
├── popup.js
├── rules/
│   ├── ads.json
│   └── trackers.json
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── README.md
```
