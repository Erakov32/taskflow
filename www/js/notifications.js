// Движок уведомлений, напоминаний, звуков, Web Push (VAPID) и Undo-тостов
window.TFNotify = (() => {
  const FIRED_KEY = 'tf_fired_notifications_v5';
  const VAPID_STORAGE_KEY = 'tf_vapid_public_key';
  let firedCache = {};

  try { firedCache = JSON.parse(localStorage.getItem(FIRED_KEY) || '{}'); }
  catch { firedCache = {}; }

  function saveFired() {
    const now = Date.now();
    Object.keys(firedCache).forEach((k) => {
      if (now - firedCache[k] > 48 * 3600 * 1000) delete firedCache[k];
    });
    try { localStorage.setItem(FIRED_KEY, JSON.stringify(firedCache)); } catch {}
  }

  function getVapidPublicKey() {
    return localStorage.getItem(VAPID_STORAGE_KEY) || (window.APP_CONFIG && window.APP_CONFIG.VAPID_PUBLIC_KEY) || '';
  }

  function setVapidPublicKey(key) {
    localStorage.setItem(VAPID_STORAGE_KEY, (key || '').trim());
  }

  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
    return outputArray;
  }

  function bufferToBase64Url(buf) {
    const bytes = new Uint8Array(buf);
    let str = '';
    for (let i = 0; i < bytes.byteLength; i++) str += String.fromCharCode(bytes[i]);
    return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  async function generateVapidKeyPair() {
    const keyPair = await crypto.subtle.generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' },
      true,
      ['sign', 'verify']
    );
    const rawPub = await crypto.subtle.exportKey('raw', keyPair.publicKey);
    const jwkPriv = await crypto.subtle.exportKey('jwk', keyPair.privateKey);
    return { publicKey: bufferToBase64Url(rawPub), privateKey: jwkPriv.d };
  }

  async function subscribeBackgroundPush(sbClient, userId) {
    if (!window.isSecureContext) {
      throw new Error('Фоновые Push требуют HTTPS (на http://127.0.0.1 работают локальные напоминания при открытом окне).');
    }
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      throw new Error('Этот браузер не поддерживает фоновый PushManager.');
    }
    const pubKey = getVapidPublicKey();
    if (!pubKey) throw new Error('Сначала вставь или сгенерируй VAPID Public Key.');

    const perm = await requestPermission();
    if (perm !== 'granted') throw new Error('Нет разрешения на показ уведомлений в браузере.');

    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(pubKey)
      });
    }

    const json = sub.toJSON();
    const { error } = await sbClient.from('push_subscriptions').upsert(
      {
        user_id: userId,
        endpoint: json.endpoint,
        p256dh: json.keys?.p256dh || '',
        auth: json.keys?.auth || '',
        user_agent: navigator.userAgent.slice(0, 180)
      },
      { onConflict: 'endpoint' }
    );
    if (error) throw new Error(`Ошибка сохранения подписки: ${error.message}`);
    return true;
  }

  async function isPushSubscribed() {
    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) return false;
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      return Boolean(sub);
    } catch { return false; }
  }

  function playChime() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      [587.33, 880].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.12);
        gain.gain.setValueAtTime(0.001, now + i * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.13, now + i * 0.12 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.12 + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.12);
        osc.stop(now + i * 0.12 + 0.46);
      });
    } catch {}
  }

  function getPermission() {
    if (!('Notification' in window)) return 'unsupported';
    return Notification.permission;
  }

  async function requestPermission() {
    if (!('Notification' in window)) return 'unsupported';
    return await Notification.requestPermission();
  }

  async function sendSystemNotification(title, body, taskId = '') {
    playChime();
    showToast(title, body, { taskId });

    if (getPermission() !== 'granted') return;
    const options = {
      body,
      icon: './icons/icon-192.png',
      badge: './icons/icon-192.png',
      tag: taskId ? `task-${taskId}` : `tf-${Date.now()}`,
      renotify: true,
      vibrate: [160, 80, 160],
      data: { taskId }
    };
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        if (reg && reg.showNotification) {
          await reg.showNotification(title, options);
          return;
        }
      }
      new Notification(title, options);
    } catch {
      try { new Notification(title, options); } catch {}
    }
  }

  function escapeHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, (m) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
  }

  function showToast(title, body = '', opts = {}) {
    const stack = document.getElementById('toast-stack');
    if (!stack) return;

    const { taskId = '', undoLabel = '', onUndo = null, duration = 7000 } = opts;
    const el = document.createElement('div');
    el.className = 'tf-card border rounded-xl p-3 shadow-2xl flex items-start gap-2.5 max-w-xs w-full pointer-events-auto animate-sheet';
    el.innerHTML = `
      <span class="text-emerald-400 mt-0.5">${window.TFIcons.render(onUndo ? 'rotateCcw' : 'bell', 'w-4 h-4')}</span>
      <div class="flex-1 min-w-0">
        <p class="text-xs font-semibold tf-text truncate">${escapeHtml(title)}</p>
        ${body ? `<p class="text-[11px] tf-text-muted mt-0.5 break-words">${escapeHtml(body)}</p>` : ''}
        <div class="flex items-center gap-3 mt-1.5">
          ${onUndo ? `<button class="toast-undo text-[11px] font-semibold text-amber-400 hover:underline">${escapeHtml(undoLabel || 'Отменить')}</button>` : ''}
          ${taskId ? `<button class="toast-open text-[11px] text-emerald-400 hover:underline">Открыть</button><button class="toast-snooze text-[11px] tf-text-muted hover:tf-text">+15 мин</button>` : ''}
        </div>
      </div>
      <button class="toast-close tf-text-muted hover:tf-text p-0.5">${window.TFIcons.render('x', 'w-3.5 h-3.5')}</button>
    `;

    el.querySelector('.toast-close').addEventListener('click', () => el.remove());
    const undoBtn = el.querySelector('.toast-undo');
    if (undoBtn && onUndo) {
      undoBtn.addEventListener('click', () => { onUndo(); el.remove(); });
    }
    const openBtn = el.querySelector('.toast-open');
    if (openBtn) {
      openBtn.addEventListener('click', () => {
        if (window.tf && window.tf.selectTask) window.tf.selectTask(taskId);
        el.remove();
      });
    }
    const snoozeBtn = el.querySelector('.toast-snooze');
    if (snoozeBtn) {
      snoozeBtn.addEventListener('click', () => {
        if (window.tf && window.tf.snoozeTask) window.tf.snoozeTask(taskId, 15);
        el.remove();
      });
    }

    stack.appendChild(el);
    setTimeout(() => { if (el.parentNode) el.remove(); }, duration);
  }

  function checkDueTasks(tasks) {
    const now = Date.now();
    tasks.forEach((t) => {
      if (t.status !== 'active' || !t.due_date || !t.due_time) return;
      const [y, m, d] = t.due_date.split('-').map(Number);
      const [hh, mm] = t.due_time.split(':').map(Number);
      if (!y || !m || !d || Number.isNaN(hh) || Number.isNaN(mm)) return;

      const taskTs = new Date(y, m - 1, d, hh, mm, 0, 0).getTime();
      const offsetMin = typeof t.reminder_min === 'number' ? t.reminder_min : 0;
      const triggerTs = taskTs - offsetMin * 60 * 1000;

      if (now >= triggerTs && now <= triggerTs + 120000) {
        const fireKey = `${t.id}_${t.due_date}_${t.due_time}_${offsetMin}`;
        if (!firedCache[fireKey]) {
          firedCache[fireKey] = now;
          saveFired();
          const label = offsetMin > 0 ? `Через ${offsetMin} мин (${t.due_time})` : `Время пришло (${t.due_time})`;
          sendSystemNotification(`Напоминание: ${t.title}`, label, t.id);
        }
      }
    });
  }

  return {
    getPermission,
    requestPermission,
    sendSystemNotification,
    showToast,
    playChime,
    checkDueTasks,
    getVapidPublicKey,
    setVapidPublicKey,
    generateVapidKeyPair,
    subscribeBackgroundPush,
    isPushSubscribed
  };
})();
