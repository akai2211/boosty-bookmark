# Политика конфиденциальности Boosty Bookmark / Privacy Policy for Boosty Bookmark

Настоящая Политика конфиденциальности описывает, как браузерное расширение **Boosty Bookmark** обрабатывает пользовательские данные.
This Privacy Policy describes how the **Boosty Bookmark** browser extension handles user data.

---

### 1. Сбор и хранение информации / Collection and Storage of Information
* **Русский:** Расширение хранит список публикаций, прогресс просмотра, отметки, настройки, позиции плеера и заметки локально в хранилище браузера (`chrome.storage.local`). Для загрузки публикаций и состояния лайков оно обращается к Boosty с авторизационными данными текущей сессии, если они доступны. Если настроена необязательная синхронизация WebDAV, данные также передаются на выбранный вами сервер, как описано ниже.
* **English:** The extension stores post information, viewing progress, marks, settings, player positions and notes locally in browser storage (`chrome.storage.local`). To retrieve posts and like status, it contacts Boosty using the current session's authentication information when available. If you configure optional WebDAV synchronization, data is also transmitted to your chosen server as described below.

---

### 2. Облачная синхронизация (WebDAV) / Cloud Synchronization (WebDAV)
* **Русский:** Если вы настроите синхронизацию WebDAV, расширение скачивает и загружает ZIP-архив с резервной копией, включающей публикации, прогресс, заметки и настройки, на указанный вами сервер (например, Яндекс.Диск, Nextcloud или NAS). Имя пользователя и код доступа сохраняются локально и передаются выбранному серверу для авторизации. Соединения WebDAV разрешены только по HTTPS; автоматические перенаправления отключены. ZIP-архив **не шифруется расширением**. Доступ владельца сервера к данным зависит от выбранного вами сервиса и его настроек.
* **English:** If you configure WebDAV synchronization, the extension downloads and uploads a ZIP backup containing posts, progress, notes and settings to your chosen server (such as Yandex.Disk, Nextcloud or a NAS). Your username and access code are stored locally and sent to that server for authentication. WebDAV connections require HTTPS; automatic redirects are disabled. The ZIP archive is **not encrypted by the extension**. The server operator's access depends on your chosen service and its configuration.

---

### 3. Используемые разрешения / Permissions
* **Русский:**
  * `storage` и `unlimitedStorage`: Используются исключительно для сохранения вашего прогресса и заметок локально на вашем устройстве.
  * Доступ к `https://boosty.to/*`: используется для отображения боковой панели на страницах Boosty. Загрузка данных также обращается к API `api.boosty.to`.
  * Доступ к хосту (`https://webdav.yandex.ru/*`): Используется для загрузки и скачивания бэкапов с вашего Яндекс.Диска при включенной синхронизации.
* **English:**
  * `storage` and `unlimitedStorage`: Used solely to save your viewing progress and notes locally on your device.
  * Access to `https://boosty.to/*`: used to display the sidebar on Boosty pages. Data requests also contact the `api.boosty.to` API.
  * Host permission (`https://webdav.yandex.ru/*`): Used to upload and download backups to/from your Yandex.Disk cloud if synchronization is configured.

---

### 4. Передача данных третьим лицам / Third-Party Sharing
* **Русский:** Запросы к Boosty и, при настройке, синхронизация с выбранным WebDAV-сервером передают данные соответствующим сервисам. Расширение не содержит отдельной функции отправки аналитики разработчику. Правила обработки данных этими сервисами определяются их собственными условиями и политиками.
* **English:** Requests to Boosty and, if configured, synchronization with your chosen WebDAV server transmit data to those services. The extension has no separate feature for sending analytics to the developer. Those services handle data under their own terms and policies.

---

### 5. Изменения в политике / Changes to This Policy
* **Русский:** Мы можем периодически обновлять настоящую Политику конфиденциальности. Любые изменения будут отражены путем обновления этой страницы в официальном репозитории.
* **English:** We may update this Privacy Policy from time to time. Any changes will be reflected by updating this page in the official repository.

---

### Контакты / Contact
Если у вас возникли вопросы, вы можете связаться с разработчиком через GitHub или Boosty:  
If you have any questions, you can contact the developer via GitHub or Boosty:  
* **GitHub:** [https://github.com/akai2211/boosty-bookmark](https://github.com/akai2211/boosty-bookmark)
* **Boosty:** [https://boosty.to/akai2211](https://boosty.to/akai2211)
