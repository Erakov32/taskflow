// ============================================================================
// Нативная обёртка TaskFlow Pro (Capacitor) — Android APK
// Загружается ПОСЛЕ js/notifications.js и ДО js/app.js.
// Все нативные вызовы деградируют gracefully в браузерной (PWA) версии.
// ============================================================================
(function () {
  const isNative = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  window.TF_NATIVE = isNative;

  function plugins() {
    if (!isNative) return null;
    try {
      return {
        App: window.Capacitor.Plugins.App,
        Push: window.Capacitor.Plugins.PushNotifications,
        LocalNotif: window.Capacitor.Plugins.LocalNotifications,
        FS: window.Capacitor.Plugins.Filesystem,
        Share: window.Capacitor.Plugins.Share
      };
    } catch (e) {
      console.warn('TFBridge: не удалось получить плагины', e);
      return null;
    }
  }

  const P = plugins();

  // ------------------------------------------------------------------
  // 1. Аппаратная кнопка «Назад» Android: закрытие оверлеев → выход
  // ------------------------------------------------------------------
  if (P && P.App) {
    P.App.addListener('backButton', () => {
      const closers = [
        document.getElementById('create-task-modal'),
        document.getElementById('cmd-modal'),
        document.getElementById('theme-modal'),
        document.getElementById('project-modal'),
        document.getElementById('notify-modal')
      ];
      for (const el of closers) {
        if (el && !el.classList.contains('hidden')) {
          el.classList.add('hidden');
          return;
        }
      }
      if (history.length > 1) history.back();
      else P.App.exitApp();
    });
  }

  // ------------------------------------------------------------------
  // 2. Deep links: taskflow://today, https://app.taskflow.pro/#inbox …
  // ------------------------------------------------------------------
  function applyDeepLink(url) {
    try {
      const u = new URL(url);
      const hash = u.hash || (u.protocol === 'taskflow:' ? '#' + u.host + (u.pathname || '') : '');
      if (/#(new-task|today|inbox)/.test(hash)) location.hash = hash.replace(/^#/, '#');
    } catch (e) { /* noop */ }
  }
  if (isNative) {
    const intent = window.Capacitor.getIntent();
    if (intent && intent.url) applyDeepLink(intent.url);
    if (P && P.App) P.App.addListener('appUrlOpen', (data) => applyDeepLink(data.url));
  }

  // ------------------------------------------------------------------
  // 3. Push-токен FCM → серверная функция send-reminders
  // ------------------------------------------------------------------
  async function registerFcmPush() {
    if (!P || !P.Push) return;
    try {
      const perm = await P.Push.requestPermissions({ presentationOptions: ['badge', 'sound', 'alert'] });
      if (perm.receive === 'granted' || perm.receive === 'prompt') {
        const token = (await P.Push.register()).value;
        if (token && window.supabase && window.TFBridgeSupabase) {
          await window.TFBridgeSupabase.functions.invoke('send-reminders', {
            body: { action: 'save-push-token', token, platform: 'android' }
          });
        }
        P.Push.addListener('pushNotificationReceived', (n) => {
          try {
            if (navigator.serviceWorker && navigator.serviceWorker.controller) {
              navigator.serviceWorker.controller.postMessage({ type: 'push-payload', data: n });
            }
          } catch (e) { /* noop */ }
        });
        P.Push.addListener('pushNotificationActionPerformed', (a) => {
          const link = a.notification && a.notification.data && a.notification.data.link;
          if (link) applyDeepLink(link);
        });
      }
    } catch (e) {
      console.warn('FCM push недоступен (нужен google-services.json):', e.message);
    }
  }
  window.TFRegisterFcmPush = registerFcmPush;

  // ------------------------------------------------------------------
  // 4. Фоновые напоминания через нативные LocalNotifications
  //    (надёжнее клиентских таймеров WebView)
  // ------------------------------------------------------------------
  window.TFScheduleNativeReminder = async function (id, title, body, fireAtMs) {
    if (!P || !P.LocalNotif) return false;
    try {
      const perm = await P.LocalNotif.requestPermissions();
      if (perm.display !== 'granted') return false;
      await P.LocalNotif.schedule([{
        id: Math.abs(hashCode(String(id))) % 2000000000,
        title,
        body,
        schedule: { at: new Date(fireAtMs), allowWhileIdle: true },
        smallIcon: 'ic_stat_icon',
        color: '#0c1222'
      }]);
      return true;
    } catch (e) {
      console.warn('LocalNotification schedule failed:', e.message);
      return false;
    }
  };
  window.TFCancelNativeReminder = async function (id) {
    if (!P || !P.LocalNotif) return;
    try { await P.LocalNotif.cancel([{ id: Math.abs(hashCode(String(id))) % 2000000000 }]); } catch {}
  };
  function hashCode(s) { let h = 0; for (let i = 0; i < s.length; i++) { h = (Math.imul(31, h) + s.charCodeAt(i)) | 0; } return h; }

  // ------------------------------------------------------------------
  // 5. Экспорт JSON: Filesystem + Share вместо blob-download (WebView)
  // ------------------------------------------------------------------
  window.TFExportJson = async function (jsonString, filename) {
    if (P && P.FS && P.Share) {
      try {
        const saved = await P.FS.writeFile({
          path: filename, data: jsonString, encoding: 'utf8',
          directory: P.FS.Directory.Documents, recursive: true
        });
        await P.Share.share({ title: 'Резервная копия TaskFlow', url: saved.uri });
        return true;
      } catch (e) {
        console.warn('Native export failed, fallback to blob:', e.message);
      }
    }
    // PWA fallback
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
    return true;
  };

  // Перехват штатной кнопки экспорта app.js без правки его кода
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest && e.target.closest('#export-json-btn');
    if (!btn || !isNative) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    let dump = {};
    try { dump = window.tf && window.tf.getExportDump ? window.tf.getExportDump() : {}; } catch {}
    const name = `taskflow-backup-${new Date().toISOString().slice(0, 10)}.json`;
    await window.TFExportJson(JSON.stringify(dump, null, 2), name);
  }, true);

  // ------------------------------------------------------------------
  // 6. Статус-бар / splash
  // ------------------------------------------------------------------
  document.addEventListener('DOMContentLoaded', () => {
    if (isNative) {
      registerFcmPush();
      setTimeout(() => { try { P && P.App && P.App.hideSplashScreen(); } catch {} }, 900);
    }
  });
})();
