(() => {
  const { SUPABASE_URL, SUPABASE_ANON_KEY } = window.APP_CONFIG || {};
  const ICONS = window.TFIcons;
  const NOTIFY = window.TFNotify;
  const STORE = window.TFStorage;

  const PROJECT_COLORS = ['#10b981', '#38bdf8', '#818cf8', '#a855f7', '#f43f5e', '#f59e0b', '#14b8a6', '#94a3b8'];

  const THEMES = [
    { id: 'obsidian', name: 'Obsidian Emerald', desc: 'Глубокий темный с изумрудом', bg: '#0c1222', card: '#17223d', accent: '#10b981', meta: '#0c1222' },
    { id: 'nordic', name: 'Nordic Indigo', desc: 'Спокойный скандинавский графит', bg: '#151c29', card: '#222e42', accent: '#6366f1', meta: '#151c29' },
    { id: 'espresso', name: 'Warm Espresso', desc: 'Теплый вечерний шоколад и янтарь', bg: '#1c1714', card: '#2d2520', accent: '#f59e0b', meta: '#1c1714' },
    { id: 'rosepine', name: 'Rosé Pine', desc: 'Мягкий темно-сливовый и лаванда', bg: '#1f1d2e', card: '#2e2a45', accent: '#c4a7e7', meta: '#1f1d2e' },
    { id: 'paper', name: 'Clean Paper', desc: 'Чистая теплая светлая тема', bg: '#efede8', card: '#ffffff', accent: '#059669', meta: '#efede8' },
    { id: 'arctic', name: 'Arctic Sky', desc: 'Холодный белый с королевским синим', bg: '#e9eff7', card: '#ffffff', accent: '#2563eb', meta: '#e9eff7' }
  ];

  const RECURRENCE_LABELS = {
    daily: 'Ежедневно',
    weekdays: 'По будням',
    weekly: 'Еженедельно',
    monthly: 'Ежемесячно'
  };

  // Контекстные подсказки для каждого раздела (как в SingularityApp / Things / TickTick)
  const SECTION_HINTS = {
    today: {
      title: 'План на сегодня — фокус текущего дня',
      text: 'Сюда автоматически попадают все задачи со сроком на сегодня и просроченные дела. Нажми «+» внизу справа (или клавишу N), чтобы добавить задачу.',
      actionLabel: 'Добавить задачу на сегодня',
      actionFn: () => openCreateTaskModal({ dueDate: getTodayStr() })
    },
    inbox: {
      title: 'Входящие — буфер для быстрых мыслей (GTD)',
      text: 'Записывай сюда всё, что пришло в голову на бегу, не тратя время на выбор проекта и даты. Вечером разбери список через «Режим проверки».',
      actionLabel: 'Закинуть во Входящие',
      actionFn: () => openCreateTaskModal({ projectId: '' })
    },
    upcoming: {
      title: 'Планы — горизонт ближайших дней',
      text: 'Все задачи с назначенными датами сгруппированы по срокам: просроченные, сегодня, завтра, ближайшая неделя и далее.',
      actionLabel: 'Запланировать на завтра',
      actionFn: () => openCreateTaskModal({ dueDate: getOffsetDateStr(1) })
    },
    calendar: {
      title: 'Календарь — визуальная сетка месяца',
      text: 'Кликни по любой ячейке дня, чтобы мгновенно создать задачу на эту дату. Нажми на задачу внутри дня, чтобы открыть её детали.',
      actionLabel: 'Задача на сегодня',
      actionFn: () => openCreateTaskModal({ dueDate: getTodayStr() })
    },
    someday: {
      title: 'Когда-нибудь — идеи без жестких сроков',
      text: 'Храни здесь книги, фильмы, идеи подарков и будущие проекты, чтобы они не засоряли ежедневный план, но не потерялись.',
      actionLabel: 'Добавить идею',
      actionFn: () => openCreateTaskModal({ isSomeday: true })
    },
    matrix: {
      title: 'Матрица Эйзенхауэра (как в TickTick)',
      text: 'Распределяй задачи по 4 квадрантам важности и срочности. Перетаскивай карточки мышью между блоками — приоритет и срок обновятся автоматически.',
      actionLabel: 'Добавить срочную и важную (!3)',
      actionFn: () => openCreateTaskModal({ dueDate: getTodayStr(), priority: 3 })
    },
    review: {
      title: 'Режим проверки (как в SingularityApp)',
      text: 'Еженедельный аудит порядка: разбери неразобранные «Входящие» и задачи без даты, чтобы ни одно дело не зависло в системе.',
      actionLabel: 'Перейти во Входящие',
      actionFn: () => window.tf.setView('inbox')
    },
    habits: {
      title: 'Трекер привычек — регулярность и серии',
      text: 'Отмечай ежедневные ритуалы в сетке за последние 7 дней и следи за непрерывной серией (стриком) без пропусков.',
      actionLabel: null
    },
    stats: {
      title: 'Аналитика продуктивности',
      text: 'Сводка закрытых задач за последние 7 дней, распределение нагрузки по проектам и суммарное время в фокус-сессиях Помодоро.',
      actionLabel: null
    },
    project: {
      title: 'Рабочее пространство проекта',
      text: 'Переключай вид между Списком и Канбан-доской в шапке справа. Добавляй секции-колонки и перетаскивай задачи между этапами.',
      actionLabel: 'Новая задача в проект',
      actionFn: () => openCreateTaskModal({})
    }
  };

  let sb = null;
  let currentUserId = null;
  let isFlushingQueue = false;
  let donePageSize = 50;

  let state = {
    projects: [],
    sections: [],
    tasks: [],
    habits: [],
    habitLogs: [],
    currentView: 'today',
    selectedTaskId: null,
    searchQuery: '',
    priorityFilter: 'ALL',
    focusMode: false,
    editingProjectId: null,
    collapsedSections: new Set(),
    calendarCursor: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
    draggedTaskId: null,
    bulkMode: false,
    selectedIds: new Set(),
    forceShowHint: false
  };

  let pomo = {
    mode: 'work',
    secondsLeft: 25 * 60,
    running: false,
    timerId: null,
    taskId: null
  };

  // === ТАЙМЕР ТРЕКИНГА ВРЕМЕНИ (как в Toggle) ===
  let timerState = {
    running: false,
    startTime: null,
    elapsedMs: 0,
    taskId: null,
    intervalId: null
  };

  function formatTimeSpent(minutes) {
    if (!minutes || minutes <= 0) return '';
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (h > 0) return `${h}ч ${m}м`;
    return `${m}м`;
  }

  function formatElapsedMs(ms) {
    const totalSec = Math.floor(ms / 1000);
    const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
    const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
    const s = String(totalSec % 60).padStart(2, '0');
    return `${h}:${m}:${s}`;
  }

  function formatElapsedShort(ms) {
    const totalSec = Math.floor(ms / 1000);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  let notesSaveTimer = null;

  // === УТИЛИТЫ ===
  function escapeHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, (m) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
  }

  function toDateStr(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function getTodayStr() { return toDateStr(new Date()); }

  function getOffsetDateStr(days, baseDateStr = null) {
    const d = baseDateStr ? new Date(baseDateStr + 'T12:00:00') : new Date();
    d.setDate(d.getDate() + days);
    return toDateStr(d);
  }

  function formatHumanDate(dateStr) {
    if (!dateStr) return '';
    const today = getTodayStr();
    if (dateStr === today) return 'Сегодня';
    if (dateStr === getOffsetDateStr(1)) return 'Завтра';
    if (dateStr === getOffsetDateStr(-1)) return 'Вчера';
    const [y, m, d] = dateStr.split('-');
    const months = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
    return `${parseInt(d, 10)} ${months[parseInt(m, 10) - 1]}`;
  }

  function computeNextRecurrenceDate(currentDateStr, rule) {
    const baseStr = currentDateStr || getTodayStr();
    const d = new Date(baseStr + 'T12:00:00');
    if (rule === 'daily') d.setDate(d.getDate() + 1);
    else if (rule === 'weekdays') {
      do { d.setDate(d.getDate() + 1); } while (d.getDay() === 0 || d.getDay() === 6);
    } else if (rule === 'weekly') d.setDate(d.getDate() + 7);
    else if (rule === 'monthly') d.setMonth(d.getMonth() + 1);
    return toDateStr(d);
  }

  function parseSmartInput(rawText) {
    let text = rawText;
    const tags = [];
    let priority = null;
    let dueDate = null;
    let dueTime = null;
    let recurrence = null;
    let isSomeday = false;

    text = text.replace(/(?:^|\s)#([а-яА-ЯёЁa-zA-Z0-9_-]+)/g, (_m, tag) => {
      const clean = tag.toLowerCase();
      if (!tags.includes(clean)) tags.push(clean);
      return '';
    });

    text = text.replace(/(?:^|\s)(!3|!!!)(?=\s|$)/g, () => { priority = 3; return ''; });
    text = text.replace(/(?:^|\s)(!2|!!)(?=\s|$)/g, () => { priority = 2; return ''; });
    text = text.replace(/(?:^|\s)(!1|!)(?=\s|$)/g, () => { priority = 1; return ''; });

    text = text.replace(/(?:^|\s)(?:в\s+)?([01]?\d|2[0-3]):([0-5]\d)(?=\s|$)/gi, (_m, hh, mm) => {
      dueTime = `${String(hh).padStart(2, '0')}:${mm}`;
      return '';
    });

    text = text.replace(/(?:^|\s)(каждый день|ежедневно)(?=\s|$)/gi, () => { recurrence = 'daily'; return ''; });
    text = text.replace(/(?:^|\s)(по будням|будни)(?=\s|$)/gi, () => { recurrence = 'weekdays'; return ''; });
    text = text.replace(/(?:^|\s)(раз в неделю|еженедельно)(?=\s|$)/gi, () => { recurrence = 'weekly'; return ''; });
    text = text.replace(/(?:^|\s)(раз в месяц|ежемесячно)(?=\s|$)/gi, () => { recurrence = 'monthly'; return ''; });

    text = text.replace(/(?:^|\s)(сегодня|today)(?=\s|$)/gi, () => { dueDate = getTodayStr(); return ''; });
    text = text.replace(/(?:^|\s)(завтра|tomorrow)(?=\s|$)/gi, () => { dueDate = getOffsetDateStr(1); return ''; });
    text = text.replace(/(?:^|\s)(послезавтра)(?=\s|$)/gi, () => { dueDate = getOffsetDateStr(2); return ''; });
    text = text.replace(/(?:^|\s)(когда-нибудь|someday)(?=\s|$)/gi, () => { isSomeday = true; return ''; });

    text = text.replace(/(?:^|\s)(\d{1,2})\.(\d{2})(?=\s|$)/g, (_m, d, m) => {
      const year = new Date().getFullYear();
      dueDate = `${year}-${m}-${String(d).padStart(2, '0')}`;
      return '';
    });

    return {
      title: text.replace(/\s{2,}/g, ' ').trim(),
      tags,
      priority,
      dueDate,
      dueTime,
      recurrence,
      isSomeday
    };
  }

  function showError(msg) {
    const sbEl = document.getElementById('status-bar');
    if (sbEl) sbEl.innerHTML = `<span class="text-rose-400">${escapeHtml(msg)}</span>`;
  }

  // === LOCAL-FIRST: ОПТИМИСТИЧНОЕ СОХРАНЕНИЕ И ОЧЕРЕДЬ СИНХРОНИЗАЦИИ ===
  async function updateSyncIndicator(pendingCount = null) {
    const badge = document.getElementById('net-badge');
    const textEl = document.getElementById('sync-status-text');
    const queueBadge = document.getElementById('queue-count-badge');

    const count = pendingCount !== null
      ? pendingCount
      : (currentUserId ? (await STORE.getQueue(currentUserId)).length : 0);

    if (queueBadge) queueBadge.textContent = `В очереди: ${count}`;

    if (!navigator.onLine) {
      if (badge) badge.className = 'w-2 h-2 rounded-full bg-amber-400 inline-block shrink-0';
      if (textEl) textEl.textContent = count > 0 ? `Офлайн • в очереди: ${count}` : 'Офлайн (локальный кэш)';
    } else if (count > 0) {
      if (badge) badge.className = 'w-2 h-2 rounded-full bg-sky-400 animate-pulse inline-block shrink-0';
      if (textEl) textEl.textContent = `Синхронизация (${count})...`;
    } else {
      if (badge) badge.className = 'w-2 h-2 rounded-full bg-emerald-400 inline-block shrink-0';
      if (textEl) textEl.textContent = 'Синхронизировано';
    }
  }

  async function persistLocalSnapshot() {
    if (!currentUserId) return;
    await STORE.saveSnapshot(currentUserId, {
      projects: state.projects,
      sections: state.sections,
      tasks: state.tasks,
      habits: state.habits,
      habitLogs: state.habitLogs
    });
  }

  async function commitMutation(mutation) {
    if (!currentUserId) return;
    await persistLocalSnapshot();
    renderAfterEdit(); // update sidebar + detail panel only, skip workspace to prevent flicker
    await STORE.enqueueMutation(currentUserId, mutation);
    await updateSyncIndicator();
    flushSyncQueue();
  }

  async function flushSyncQueue() {
    if (!sb || !currentUserId || !navigator.onLine || isFlushingQueue) return;
    isFlushingQueue = true;
    try {
      const queue = await STORE.getQueue(currentUserId);
      for (const item of queue) {
        let res = { error: null };
        if (item.op === 'insert') {
          res = await sb.from(item.table).insert(item.payload);
        } else if (item.op === 'update') {
          res = await sb.from(item.table).update(item.payload).eq('id', item.recordId);
        } else if (item.op === 'delete') {
          res = await sb.from(item.table).delete().eq('id', item.recordId);
        } else if (item.op === 'delete_where') {
          res = await sb.from(item.table).delete().eq(item.whereCol, item.whereVal);
        }

        if (res.error) {
          if (!navigator.onLine || String(res.error.message || '').toLowerCase().includes('fetch')) {
            break;
          }
          console.warn('Sync item skipped:', item, res.error.message);
        }
        await STORE.removeQueueItem(item.qid);
      }
    } finally {
      isFlushingQueue = false;
      await updateSyncIndicator();
    }
  }

  window.addEventListener('online', () => {
    updateSyncIndicator();
    flushSyncQueue().then(() => loadAllData());
  });
  window.addEventListener('offline', () => updateSyncIndicator());

  // === ТЕМЫ ===
  function applyTheme(themeId) {
    const theme = THEMES.find((t) => t.id === themeId) || THEMES[0];
    document.documentElement.setAttribute('data-theme', theme.id);
    localStorage.setItem('tf_theme', theme.id);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme.meta);
    renderThemesModal();
  }

  function renderThemesModal() {
    const current = localStorage.getItem('tf_theme') || 'obsidian';
    const grid = document.getElementById('themes-grid');
    if (!grid) return;
    grid.innerHTML = THEMES.map((t) => {
      const active = t.id === current;
      return `
        <button type="button" onclick="window.tf.setTheme('${t.id}')"
          class="flex items-center gap-3 p-3 rounded-xl border text-left transition ${active ? 'tf-accent-pill' : 'tf-input hover:opacity-90'}">
          <div class="w-10 h-10 rounded-lg border border-white/10 flex flex-col justify-between p-1.5 shrink-0" style="background:${t.bg}">
            <div class="w-full h-2 rounded-sm" style="background:${t.card}"></div>
            <div class="w-5 h-2 rounded-full" style="background:${t.accent}"></div>
          </div>
          <div class="min-w-0">
            <p class="text-xs font-semibold tf-text truncate">${t.name}</p>
            <p class="text-[11px] tf-text-muted leading-tight mt-0.5">${t.desc}</p>
          </div>
        </button>
      `;
    }).join('');
  }

  // === УВЕДОМЛЕНИЯ UI ===
  async function updateNotifyModalUI() {
    const perm = NOTIFY.getPermission();
    const dot = document.getElementById('notify-dot');
    const iconWrap = document.getElementById('notify-icon-wrap');
    const permBadge = document.getElementById('notify-perm-badge');
    const pushBadge = document.getElementById('push-status-badge');
    const vapidInput = document.getElementById('vapid-pub-input');

    if (vapidInput && !vapidInput.value) {
      vapidInput.value = NOTIFY.getVapidPublicKey();
    }

    if (perm === 'granted') {
      dot.classList.remove('hidden');
      iconWrap.innerHTML = ICONS.render('bell', 'w-4 h-4 text-emerald-400');
      if (permBadge) {
        permBadge.textContent = 'Разрешены';
        permBadge.className = 'px-2 py-0.5 rounded-md tf-accent-pill text-[11px]';
      }
    } else if (perm === 'denied') {
      dot.classList.add('hidden');
      iconWrap.innerHTML = ICONS.render('bellOff', 'w-4 h-4 text-rose-400');
      if (permBadge) {
        permBadge.textContent = 'Заблокированы';
        permBadge.className = 'px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-400 text-[11px]';
      }
    } else {
      dot.classList.add('hidden');
      iconWrap.innerHTML = ICONS.render('bell', 'w-4 h-4');
      if (permBadge) {
        permBadge.textContent = 'Не включены';
        permBadge.className = 'px-2 py-0.5 rounded-md tf-elevated tf-text-muted text-[11px]';
      }
    }

    if (pushBadge) {
      const subActive = await NOTIFY.isPushSubscribed();
      if (subActive) {
        pushBadge.textContent = 'Активны';
        pushBadge.className = 'px-2 py-0.5 rounded-md tf-accent-pill text-[11px]';
      } else {
        pushBadge.textContent = window.isSecureContext ? 'Готово к подключению' : 'Нужен HTTPS';
        pushBadge.className = 'px-2 py-0.5 rounded-md tf-elevated tf-text-muted text-[11px]';
      }
    }
  }

  // === ЭКРАН АВТОРИЗАЦИИ / РЕГИСТРАЦИИ ===
  function setAuthTab(tab) {
    const loginForm = document.getElementById('login-form');
    const regForm = document.getElementById('register-form');
    const resetForm = document.getElementById('reset-form');
    const tabsBar = document.getElementById('auth-tabs');
    const msgEl = document.getElementById('auth-message');

    msgEl.classList.add('hidden');
    loginForm.classList.add('hidden');
    regForm.classList.add('hidden');
    resetForm.classList.add('hidden');

    if (tab === 'reset') {
      tabsBar.classList.add('hidden');
      resetForm.classList.remove('hidden');
      return;
    }

    tabsBar.classList.remove('hidden');
    document.querySelectorAll('.auth-tab-btn').forEach((btn) => {
      const active = btn.dataset.authTab === tab;
      btn.className = `auth-tab-btn py-2 rounded-lg transition ${active ? 'tf-elevated tf-text' : 'tf-text-muted'}`;
    });

    if (tab === 'register') regForm.classList.remove('hidden');
    else loginForm.classList.remove('hidden');
  }

  function showAuthMessage(text, isError = true) {
    const msgEl = document.getElementById('auth-message');
    msgEl.textContent = text;
    msgEl.className = isError
      ? 'text-xs rounded-xl p-3 border border-rose-500/40 bg-rose-500/10 text-rose-300'
      : 'text-xs rounded-xl p-3 border border-emerald-500/40 bg-emerald-500/10 text-emerald-300';
    msgEl.classList.remove('hidden');
  }

  // Стартовые проекты и приветственные задачи при регистрации нового пользователя
  async function seedStarterWorkspace(userId) {
    const now = new Date().toISOString();
    const today = getTodayStr();
    const projWork = {
      id: STORE.generateUUID(),
      user_id: userId,
      title: 'Работа и дела',
      icon: 'briefcase',
      color: '#38bdf8',
      view_mode: 'list',
      is_archived: false,
      sort_order: 0,
      created_at: now
    };
    const projHome = {
      id: STORE.generateUUID(),
      user_id: userId,
      title: 'Личное и дом',
      icon: 'home',
      color: '#10b981',
      view_mode: 'list',
      is_archived: false,
      sort_order: 1,
      created_at: now
    };

    const starterTasks = [
      {
        id: STORE.generateUUID(),
        user_id: userId,
        title: 'Нажми на кнопку «+» внизу справа, чтобы добавить свою первую задачу',
        notes: 'В названии задачи можно сразу писать дату, время, #тег и приоритет (!1, !2, !3).',
        project_id: null,
        due_date: today,
        priority: 2,
        tags: ['старт'],
        checklist: [
          { text: 'Открыть карточку этой задачи кликом', done: true },
          { text: 'Попробовать сменить тему оформления (иконка палитры)', done: false },
          { text: 'Включить уведомления (иконка колокольчика)', done: false }
        ],
        status: 'active',
        is_pinned: true,
        is_important: false,
        created_at: now
      },
      {
        id: STORE.generateUUID(),
        user_id: userId,
        title: 'Разобрать идеи в разделе «Входящие»',
        notes: 'Всё, что добавлено без проекта и даты, попадает во Входящие.',
        project_id: null,
        due_date: null,
        priority: 1,
        tags: ['gtd'],
        checklist: [],
        status: 'active',
        is_pinned: false,
        is_important: false,
        created_at: now
      }
    ];

    await sb.from('projects').insert([projWork, projHome]);
    await sb.from('tasks').insert(starterTasks);
  }

  // === ИНИЦИАЛИЗАЦИЯ ===
  async function init() {
    applyTheme(localStorage.getItem('tf_theme') || 'obsidian');
    ICONS.hydrateDom();
    initProjectModalPickers();
    updateNotifyModalUI();

    sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    // Экспорт клиента для нативной обёртки (js/native-bridge.js)
    window.TFBridgeSupabase = sb;
    const { data: { session } } = await sb.auth.getSession();

    if (session) startApp(session.user);
    else document.getElementById('auth-screen').classList.remove('hidden');

    sb.auth.onAuthStateChange((_event, session) => {
      if (session) startApp(session.user);
      else {
        currentUserId = null;
        document.getElementById('app-screen').classList.add('hidden');
        document.getElementById('auth-screen').classList.remove('hidden');
      }
    });

    setInterval(() => {
      if (state.tasks.length) NOTIFY.checkDueTasks(state.tasks);
    }, 15000);

    setInterval(() => {
      flushSyncQueue();
    }, 30000);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', (event) => {
        if (event.data?.type === 'OPEN_TASK' && event.data.taskId) {
          window.tf.selectTask(event.data.taskId);
        }
      });
    }
  }

  async function startApp(user) {
    currentUserId = user.id;
    document.getElementById('auth-screen').classList.add('hidden');
    document.getElementById('app-screen').classList.remove('hidden');
    document.getElementById('user-email-label').textContent = user?.user_metadata?.name || user?.email || '';

    // Обработка ярлыков PWA (#new-task, #today, #inbox)
    const hash = window.location.hash;
    if (hash === '#today') state.currentView = 'today';
    else if (hash === '#inbox') state.currentView = 'inbox';

    const cached = await STORE.loadSnapshot(currentUserId);
    if (cached) {
      state.projects = cached.projects || [];
      state.sections = cached.sections || [];
      state.tasks = cached.tasks || [];
      state.habits = cached.habits || [];
      state.habitLogs = cached.habitLogs || [];
      renderAll();
    }

    await flushSyncQueue();
    await loadAllData();

    if (hash === '#new-task') {
      history.replaceState(null, '', window.location.pathname);
      openCreateTaskModal({});
    }

    sb.channel('taskflow-v5-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, () => loadAllData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, () => loadAllData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sections' }, () => loadAllData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'habits' }, () => loadAllData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'habit_logs' }, () => loadAllData())
      .subscribe();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && sb && currentUserId) {
      flushSyncQueue().then(() => loadAllData());
    }
  });

  async function loadAllData() {
    if (!sb || !currentUserId) return;
    if (!navigator.onLine) {
      await updateSyncIndicator();
      return;
    }

    const [projRes, secRes, taskRes, habRes, logRes] = await Promise.all([
      sb.from('projects').select('*').eq('is_archived', false).order('sort_order', { ascending: true }).order('created_at', { ascending: true }),
      sb.from('sections').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: true }),
      sb.from('tasks').select('*').order('is_pinned', { ascending: false }).order('priority', { ascending: false }).order('created_at', { ascending: false }),
      sb.from('habits').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: true }),
      sb.from('habit_logs').select('*')
    ]);

    if (projRes.error || secRes.error || taskRes.error) {
      await updateSyncIndicator();
      return;
    }

    const pending = await STORE.getQueue(currentUserId);
    const pendingTaskIds = new Set(pending.filter((q) => q.table === 'tasks' && q.recordId).map((q) => q.recordId));

    const remoteTasks = taskRes.data || [];
    if (pendingTaskIds.size > 0) {
      const localMap = new Map(state.tasks.map((t) => [t.id, t]));
      const merged = remoteTasks.map((rt) => (pendingTaskIds.has(rt.id) && localMap.has(rt.id) ? localMap.get(rt.id) : rt));
      state.tasks.forEach((lt) => {
        if (pendingTaskIds.has(lt.id) && !merged.some((m) => m.id === lt.id)) {
          merged.unshift(lt);
        }
      });
      state.tasks = merged;
    } else {
      state.tasks = remoteTasks;
    }

    state.projects = projRes.data || [];
    state.sections = secRes.data || [];
    state.habits = habRes.error ? [] : (habRes.data || []);
    state.habitLogs = logRes.error ? [] : (logRes.data || []);

    await persistLocalSnapshot();
    await updateSyncIndicator(pending.length);
    renderAll();
    NOTIFY.checkDueTasks(state.tasks);
  }

  // === МОДАЛЬНОЕ ОКНО СОЗДАНИЯ ЗАДАЧИ (ПО КНОПКЕ "+") ===
  function openCreateTaskModal(preset = {}) {
    const modal = document.getElementById('create-task-modal');
    const titleInput = document.getElementById('modal-task-title');
    const notesInput = document.getElementById('modal-task-notes');
    const projSelect = document.getElementById('modal-task-project');
    const dateInput = document.getElementById('modal-task-date');
    const timeInput = document.getElementById('modal-task-time');
    const prioSelect = document.getElementById('modal-task-priority');
    const recSelect = document.getElementById('modal-task-recurrence');
    const deadInput = document.getElementById('modal-task-deadline');
    const preview = document.getElementById('modal-smart-preview');

    titleInput.value = preset.title || '';
    notesInput.value = '';
    preview.classList.add('hidden');
    preview.innerHTML = '';

    // Автоподстановка контекста текущего раздела
    let defaultProj = '';
    if (preset.projectId !== undefined) defaultProj = preset.projectId;
    else if (state.currentView.startsWith('project:')) defaultProj = state.currentView.split(':')[1];
    projSelect.value = defaultProj;

    let defaultDate = '';
    if (preset.dueDate !== undefined) defaultDate = preset.dueDate;
    else if (state.currentView === 'today') defaultDate = getTodayStr();
    dateInput.value = defaultDate;

    timeInput.value = preset.dueTime || '';
    prioSelect.value = String(preset.priority || 0);
    recSelect.value = preset.recurrence || '';
    deadInput.value = '';
    modal.dataset.someday = (preset.isSomeday || state.currentView === 'someday') ? '1' : '0';

    modal.classList.remove('hidden');
    setTimeout(() => titleInput.focus(), 40);
  }

  function closeCreateTaskModal() {
    document.getElementById('create-task-modal').classList.add('hidden');
  }

  // === КОНТЕКСТНЫЕ ПОДСКАЗКИ РАЗДЕЛОВ ===
  function renderSectionHint(viewKey, isEmpty) {
    const box = document.getElementById('section-hint-box');
    if (!box) return;

    const normalizedKey = viewKey.startsWith('project:') ? 'project' : viewKey;
    const hint = SECTION_HINTS[normalizedKey];
    if (!hint) {
      box.innerHTML = '';
      return;
    }

    const dismissed = STORE.getDismissedHints();
    // Показываем подсказку, если пользователь её не закрывал ИЛИ раздел пуст (или нажата кнопка "?")
    const shouldShow = state.forceShowHint || !dismissed.has(normalizedKey) || isEmpty;
    if (!shouldShow) {
      box.innerHTML = '';
      return;
    }

    box.innerHTML = `
      <div class="tf-card border rounded-2xl p-3.5 sm:p-4 flex items-start justify-between gap-3 animate-fade">
        <div class="flex items-start gap-3 min-w-0">
          <span class="w-8 h-8 rounded-xl tf-accent-pill border flex items-center justify-center shrink-0 mt-0.5">
            ${ICONS.render('sparkles', 'w-4 h-4')}
          </span>
          <div class="space-y-1 min-w-0">
            <h4 class="text-xs sm:text-sm font-semibold tf-text">${escapeHtml(hint.title)}</h4>
            <p class="text-xs tf-text-muted leading-relaxed">${escapeHtml(hint.text)}</p>
            ${hint.actionLabel ? `
              <div class="pt-1.5">
                <button type="button" id="hint-action-btn"
                  class="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg tf-btn-accent transition">
                  ${ICONS.render('plus', 'w-3.5 h-3.5')}
                  <span>${escapeHtml(hint.actionLabel)}</span>
                </button>
              </div>` : ''}
          </div>
        </div>
        ${!isEmpty ? `
          <button type="button" onclick="window.tf.dismissSectionHint('${normalizedKey}')" title="Скрыть подсказку"
            class="p-1 rounded-lg tf-text-muted hover:tf-text shrink-0">
            ${ICONS.render('x', 'w-4 h-4')}
          </button>` : ''}
      </div>
    `;

    const actBtn = document.getElementById('hint-action-btn');
    if (actBtn && hint.actionFn) {
      actBtn.addEventListener('click', hint.actionFn);
    }
  }

  // === РЕНДЕР ВСЕГО ИНТЕРФЕЙСА ===
  function renderAll() {
    renderSidebar();
    syncProjectSelects();
    renderBulkBar();
    renderWorkspace();
    if (state.selectedTaskId) {
      const stillExists = state.tasks.find((t) => t.id === state.selectedTaskId);
      if (stillExists) renderDetailPanel(stillExists);
      else closeDetailPanel();
    }
  }

  // === ЧАСТИЧНЫЙ РЕНДЕР (без перерисовки списка задач — предотвращает мигание) ===
  function renderAfterEdit() {
    renderSidebar();
    syncProjectSelects();
    renderBulkBar();
    if (state.selectedTaskId) {
      const stillExists = state.tasks.find((t) => t.id === state.selectedTaskId);
      if (stillExists) renderDetailPanel(stillExists);
      else closeDetailPanel();
    }
  }

  function renderBulkBar() {
    const bar = document.getElementById('bulk-bar');
    const btn = document.getElementById('bulk-mode-btn');
    if (!state.bulkMode) {
      bar.classList.add('hidden');
      btn.classList.remove('tf-accent-pill');
      return;
    }
    bar.classList.remove('hidden');
    btn.classList.add('tf-accent-pill');
    document.getElementById('bulk-count').textContent = `Выбрано: ${state.selectedIds.size}`;
  }

  function renderSidebar() {
    const today = getTodayStr();
    const topTasks = state.tasks.filter((t) => !t.parent_id);

    const inboxCount = topTasks.filter((t) => t.status === 'active' && !t.project_id).length;
    const noDateCount = topTasks.filter((t) => t.status === 'active' && !t.due_date).length;

    document.getElementById('count-today').textContent = topTasks.filter((t) => t.status === 'active' && t.due_date && t.due_date <= today).length || '';
    document.getElementById('count-inbox').textContent = inboxCount || '';
    document.getElementById('count-upcoming').textContent = topTasks.filter((t) => t.status === 'active' && t.due_date).length || '';
    document.getElementById('count-someday').textContent = topTasks.filter((t) => t.status === 'someday').length || '';
    document.getElementById('count-review').textContent = noDateCount || '';
    document.getElementById('count-habits').textContent = state.habits.length || '';
    document.getElementById('count-done').textContent = topTasks.filter((t) => t.status === 'done').length || '';
    document.getElementById('count-trash').textContent = topTasks.filter((t) => t.status === 'trash').length || '';

    document.querySelectorAll('.nav-btn').forEach((btn) => {
      const isActive = state.currentView === btn.dataset.view;
      btn.classList.toggle('tf-nav-active', isActive);
      btn.classList.toggle('tf-nav-idle', !isActive);
    });

    document.querySelectorAll('.mobile-nav-btn').forEach((btn) => {
      const isActive = state.currentView === btn.dataset.view;
      btn.style.color = isActive ? 'var(--accent-text)' : 'var(--text-muted)';
    });

    const projContainer = document.getElementById('projects-list');
    if (!state.projects.length) {
      projContainer.innerHTML = `<p class="text-xs tf-text-muted px-3 py-1">Нет проектов</p>`;
    } else {
      projContainer.innerHTML = state.projects.map((p) => {
        const viewKey = `project:${p.id}`;
        const isActive = state.currentView === viewKey;
        const count = topTasks.filter((t) => t.status === 'active' && t.project_id === p.id).length;
        const color = escapeHtml(p.color || '#10b981');
        return `
          <button onclick="window.tf.setView('${viewKey}')"
            class="w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm transition ${isActive ? 'tf-nav-active' : 'tf-nav-idle'}">
            <span class="flex items-center gap-2.5 min-w-0">
              <span class="shrink-0 flex items-center" style="color:${color}">
                ${ICONS.render(p.icon, 'w-4 h-4')}
              </span>
              <span class="truncate">${escapeHtml(p.title)}</span>
            </span>
            <span class="text-xs tf-text-muted ml-2">${count || ''}</span>
          </button>
        `;
      }).join('');
    }

    const tagCounts = {};
    state.tasks.filter((t) => t.status === 'active' || t.status === 'someday').forEach((t) => {
      (t.tags || []).forEach((tag) => { tagCounts[tag] = (tagCounts[tag] || 0) + 1; });
    });
    const tagKeys = Object.keys(tagCounts).sort();
    const tagsBlock = document.getElementById('tags-block');
    if (!tagKeys.length) {
      tagsBlock.classList.add('hidden');
    } else {
      tagsBlock.classList.remove('hidden');
      document.getElementById('tags-list').innerHTML = tagKeys.map((tag) => {
        const viewKey = `tag:${tag}`;
        const isActive = state.currentView === viewKey;
        return `
          <button onclick="window.tf.setView('${viewKey}')"
            class="text-xs px-2.5 py-1 rounded-lg border transition ${isActive ? 'tf-accent-pill' : 'tf-input tf-text-muted hover:tf-text'}">
            #${escapeHtml(tag)} <span class="opacity-60">${tagCounts[tag]}</span>
          </button>
        `;
      }).join('');
    }
  }

  function syncProjectSelects() {
    const optionsHtml = `<option value="">Входящие</option>` +
      state.projects.map((p) => `<option value="${p.id}">${escapeHtml(p.title)}</option>`).join('');

    const modalProj = document.getElementById('modal-task-project');
    const detailProj = document.getElementById('detail-project');
    const prevModal = modalProj.value;
    modalProj.innerHTML = optionsHtml;
    detailProj.innerHTML = optionsHtml;

    if (prevModal && state.projects.some((p) => p.id === prevModal)) modalProj.value = prevModal;
  }

  function getFilteredTasksForCurrentView() {
    const today = getTodayStr();
    const view = state.currentView;
    let filtered = state.tasks.filter((t) => !t.parent_id);

    if (view === 'inbox') filtered = filtered.filter((t) => t.status === 'active' && !t.project_id);
    else if (view === 'today') filtered = filtered.filter((t) => t.status === 'active' && t.due_date && t.due_date <= today);
    else if (view === 'upcoming') filtered = filtered.filter((t) => t.status === 'active' && t.due_date);
    else if (view === 'someday') filtered = filtered.filter((t) => t.status === 'someday');
    else if (view === 'done') filtered = filtered.filter((t) => t.status === 'done');
    else if (view === 'trash') filtered = filtered.filter((t) => t.status === 'trash');
    else if (view.startsWith('project:')) {
      const pid = view.split(':')[1];
      filtered = filtered.filter((t) => t.status === 'active' && t.project_id === pid);
    } else if (view.startsWith('tag:')) {
      const tag = view.slice(4);
      filtered = filtered.filter((t) => (t.status === 'active' || t.status === 'someday') && (t.tags || []).includes(tag));
    }

    if (state.priorityFilter !== 'ALL') {
      const pVal = parseInt(state.priorityFilter, 10);
      filtered = filtered.filter((t) => (t.priority || 0) === pVal);
    }
    if (state.searchQuery.trim()) {
      const q = state.searchQuery.trim().toLowerCase();
      filtered = filtered.filter((t) =>
        t.title.toLowerCase().includes(q) ||
        (t.notes || '').toLowerCase().includes(q) ||
        (t.tags || []).some((tg) => tg.includes(q))
      );
    }
    return filtered;
  }

  function renderWorkspace() {
    const view = state.currentView;

    const addSectionBtn = document.getElementById('add-section-btn');
    const editProjectBtn = document.getElementById('edit-project-btn');
    const viewModeSwitcher = document.getElementById('view-mode-switcher');
    const emptyTrashBtn = document.getElementById('empty-trash-btn');
    const searchToolbar = document.getElementById('search-toolbar');
    const bulkBtn = document.getElementById('bulk-mode-btn');

    addSectionBtn.classList.add('hidden');
    editProjectBtn.classList.add('hidden');
    viewModeSwitcher.classList.add('hidden');
    emptyTrashBtn.classList.add('hidden');
    searchToolbar.classList.remove('hidden');
    bulkBtn.classList.remove('hidden');

    const container = document.getElementById('tasks-container');

    if (view === 'calendar') {
      document.getElementById('view-icon').innerHTML = `<span class="text-violet-400">${ICONS.render('calendarDays', 'w-5 h-5')}</span>`;
      document.getElementById('view-title').textContent = 'Календарь';
      searchToolbar.classList.add('hidden');
      bulkBtn.classList.add('hidden');
      renderSectionHint('calendar', false);
      renderCalendarView(container);
      return;
    }

    if (view === 'matrix') {
      document.getElementById('view-icon').innerHTML = `<span class="text-amber-400">${ICONS.render('grid', 'w-5 h-5')}</span>`;
      document.getElementById('view-title').textContent = 'Матрица Эйзенхауэра';
      searchToolbar.classList.add('hidden');
      bulkBtn.classList.add('hidden');
      renderSectionHint('matrix', false);
      renderEisenhowerMatrix(container);
      return;
    }

    if (view === 'review') {
      document.getElementById('view-icon').innerHTML = `<span class="text-cyan-400">${ICONS.render('compass', 'w-5 h-5')}</span>`;
      document.getElementById('view-title').textContent = 'Режим проверки';
      searchToolbar.classList.add('hidden');
      bulkBtn.classList.add('hidden');
      renderSectionHint('review', false);
      renderReviewView(container);
      return;
    }

    if (view === 'habits') {
      document.getElementById('view-icon').innerHTML = `<span class="text-rose-400">${ICONS.render('activity', 'w-5 h-5')}</span>`;
      document.getElementById('view-title').textContent = 'Трекер привычек';
      searchToolbar.classList.add('hidden');
      bulkBtn.classList.add('hidden');
      renderSectionHint('habits', state.habits.length === 0);
      renderHabitsView(container);
      return;
    }

    if (view === 'stats') {
      document.getElementById('view-icon').innerHTML = `<span class="text-emerald-400">${ICONS.render('barChart', 'w-5 h-5')}</span>`;
      document.getElementById('view-title').textContent = 'Статистика';
      searchToolbar.classList.add('hidden');
      bulkBtn.classList.add('hidden');
      renderSectionHint('stats', false);
      renderStatsView(container);
      return;
    }

    let viewTitle = '';
    let viewIconHtml = '';
    const filtered = getFilteredTasksForCurrentView();

    if (view === 'inbox') {
      viewIconHtml = `<span class="text-sky-400">${ICONS.render('inbox', 'w-5 h-5')}</span>`;
      viewTitle = 'Входящие';
    } else if (view === 'today') {
      viewIconHtml = `<span class="text-amber-400">${ICONS.render('sun', 'w-5 h-5')}</span>`;
      viewTitle = 'Сегодня';
    } else if (view === 'upcoming') {
      viewIconHtml = `<span class="text-emerald-400">${ICONS.render('calendarRange', 'w-5 h-5')}</span>`;
      viewTitle = 'Планы по датам';
    } else if (view === 'someday') {
      viewIconHtml = `<span class="text-indigo-400">${ICONS.render('cloudSun', 'w-5 h-5')}</span>`;
      viewTitle = 'Когда-нибудь';
    } else if (view === 'done') {
      viewIconHtml = `<span class="text-emerald-400">${ICONS.render('checkCircle', 'w-5 h-5')}</span>`;
      viewTitle = 'Выполненные';
    } else if (view === 'trash') {
      viewIconHtml = `<span class="text-rose-400">${ICONS.render('trash', 'w-5 h-5')}</span>`;
      viewTitle = 'Корзина';
      emptyTrashBtn.classList.remove('hidden');
    } else if (view.startsWith('project:')) {
      const pid = view.split(':')[1];
      const proj = state.projects.find((p) => p.id === pid);
      const pColor = escapeHtml(proj?.color || '#10b981');
      viewIconHtml = `<span style="color:${pColor}">${ICONS.render(proj?.icon, 'w-5 h-5')}</span>`;
      viewTitle = proj?.title || 'Проект';
      addSectionBtn.classList.remove('hidden');
      editProjectBtn.classList.remove('hidden');
      viewModeSwitcher.classList.remove('hidden');
      updateViewModeButtons(proj?.view_mode || 'list');
    } else if (view.startsWith('tag:')) {
      const tag = view.slice(4);
      viewIconHtml = `<span class="text-sky-400">${ICONS.render('hash', 'w-5 h-5')}</span>`;
      viewTitle = tag;
    }

    document.getElementById('view-icon').innerHTML = viewIconHtml;
    document.getElementById('view-title').textContent = viewTitle;
    document.getElementById('status-bar').textContent = `Задач в списке: ${filtered.length}`;

    renderSectionHint(view, filtered.length === 0);

    if (view === 'upcoming') {
      renderUpcomingGroups(container, filtered);
      return;
    }

    if (view.startsWith('project:')) {
      const pid = view.split(':')[1];
      const proj = state.projects.find((p) => p.id === pid);
      if (proj?.view_mode === 'kanban') renderKanbanBoard(container, pid, filtered);
      else renderProjectSections(container, pid, filtered);
      return;
    }

    if (!filtered.length) {
      container.innerHTML = `
        <div class="text-center py-12 px-4 border border-dashed tf-border rounded-2xl space-y-3">
          <div class="w-11 h-11 rounded-2xl tf-elevated mx-auto flex items-center justify-center tf-text-muted">
            ${ICONS.render('checkCheck', 'w-5 h-5')}
          </div>
          <p class="text-sm font-medium tf-text">Здесь пока нет задач</p>
          <p class="text-xs tf-text-muted max-w-xs mx-auto">Нажми кнопку «+» в правом нижнем углу, чтобы добавить новую задачу</p>
        </div>`;
      return;
    }

    if (view === 'done') {
      const slice = filtered.slice(0, donePageSize);
      const hasMore = filtered.length > slice.length;
      container.innerHTML = `
        <div class="space-y-1.5">${slice.map(renderTaskRow).join('')}</div>
        ${hasMore ? `
          <button onclick="window.tf.loadMoreDone()" class="w-full py-2.5 rounded-xl tf-card border text-xs tf-text-sec hover:tf-text">
            Показать ещё (${filtered.length - slice.length})
          </button>` : ''}
      `;
      return;
    }

    const pinned = filtered.filter((t) => t.is_pinned && t.status === 'active');
    const regular = filtered.filter((t) => !t.is_pinned || t.status !== 'active');

    let html = '';
    if (pinned.length) {
      html += `
        <div class="space-y-1.5">
          <div class="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-400 px-1">
            ${ICONS.render('pin', 'w-3.5 h-3.5')}
            <span>Закрепленные</span>
          </div>
          <div class="space-y-1.5">${pinned.map(renderTaskRow).join('')}</div>
        </div>`;
    }
    if (regular.length) {
      html += `<div class="space-y-1.5">${regular.map(renderTaskRow).join('')}</div>`;
    }
    container.innerHTML = html;
  }

  function updateViewModeButtons(mode) {
    const listBtn = document.getElementById('mode-list-btn');
    const kanbanBtn = document.getElementById('mode-kanban-btn');
    listBtn.className = `inline-flex items-center gap-1 px-2.5 py-1 rounded-lg transition ${mode !== 'kanban' ? 'tf-elevated tf-text font-medium' : 'tf-text-muted'}`;
    kanbanBtn.className = `inline-flex items-center gap-1 px-2.5 py-1 rounded-lg transition ${mode === 'kanban' ? 'tf-elevated tf-text font-medium' : 'tf-text-muted'}`;
  }

  // === МАТРИЦА ЭЙЗЕНХАУЭРА (4 КВАДРАНТА С DRAG & DROP) ===
  function renderEisenhowerMatrix(container) {
    const today = getTodayStr();
    const soon = getOffsetDateStr(2);
    const active = state.tasks.filter((t) => !t.parent_id && t.status === 'active');

    document.getElementById('status-bar').textContent = `Активных задач в матрице: ${active.length}`;

    const isUrgent = (t) => Boolean(t.due_date && t.due_date <= soon);
    const isImportant = (t) => (t.priority || 0) >= 2;

    const quads = [
      {
        id: 'do',
        title: '1. Срочно и важно',
        sub: 'Сделать прямо сейчас',
        color: 'text-rose-400',
        badge: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
        items: active.filter((t) => isUrgent(t) && isImportant(t))
      },
      {
        id: 'schedule',
        title: '2. Важно, но не срочно',
        sub: 'Запланировать в календарь',
        color: 'text-amber-400',
        badge: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
        items: active.filter((t) => !isUrgent(t) && isImportant(t))
      },
      {
        id: 'delegate',
        title: '3. Срочно, но не важно',
        sub: 'Делегировать или сделать быстро',
        color: 'text-sky-400',
        badge: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
        items: active.filter((t) => isUrgent(t) && !isImportant(t))
      },
      {
        id: 'eliminate',
        title: '4. Не срочно и не важно',
        sub: 'Отложить или убрать',
        color: 'tf-text-muted',
        badge: 'tf-elevated tf-text-muted border-transparent',
        items: active.filter((t) => !isUrgent(t) && !isImportant(t))
      }
    ];

    container.innerHTML = `
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        ${quads.map((q) => `
          <div class="matrix-quad tf-sidebar border rounded-2xl p-3.5 flex flex-col gap-2.5 min-h-[240px] transition"
            ondragover="window.tf.onDragOver(event)"
            ondragleave="window.tf.onDragLeave(event)"
            ondrop="window.tf.onDropToMatrix(event, '${q.id}')">

            <div class="flex items-center justify-between gap-2">
              <div>
                <h3 class="text-xs sm:text-sm font-semibold ${q.color}">${q.title}</h3>
                <p class="text-[11px] tf-text-muted">${q.sub}</p>
              </div>
              <span class="text-xs px-2 py-0.5 rounded-lg border ${q.badge}">${q.items.length}</span>
            </div>

            <div class="space-y-1.5 flex-1">
              ${q.items.length ? q.items.map((t) => `
                <div draggable="true"
                  ondragstart="window.tf.onDragStart(event, '${t.id}')"
                  ondragend="window.tf.onDragEnd(event)"
                  onclick="window.tf.selectTask('${t.id}')"
                  class="matrix-card tf-card tf-card-hover border rounded-xl px-3 py-2 flex items-center gap-2.5 cursor-grab active:cursor-grabbing transition">
                  <input type="checkbox" onclick="event.stopPropagation()" onchange="window.tf.toggleTaskDone('${t.id}', this.checked)"
                    class="prio-checkbox ${t.priority ? 'prio-' + t.priority : ''}" />
                  <span class="text-xs sm:text-sm tf-text truncate flex-1">${escapeHtml(t.title)}</span>
                  ${t.due_date ? `<span class="text-[10px] tf-text-muted shrink-0">${formatHumanDate(t.due_date)}</span>` : ''}
                </div>
              `).join('') : `<p class="text-xs tf-text-muted py-6 text-center opacity-70">Перетащи задачу сюда</p>`}
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  // === РЕЖИМ ПРОВЕРКИ (GTD REVIEW) ===
  function renderReviewView(container) {
    const today = getTodayStr();
    const topActive = state.tasks.filter((t) => !t.parent_id && t.status === 'active');
    const overdue = topActive.filter((t) => t.due_date && t.due_date < today);
    const inbox = topActive.filter((t) => !t.project_id);
    const unscheduled = topActive.filter((t) => !t.due_date);

    document.getElementById('status-bar').textContent = `Требуют внимания: просрочено ${overdue.length}, без срока ${unscheduled.length}`;

    container.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div class="tf-card border rounded-2xl p-4 space-y-1">
          <p class="text-xs tf-text-muted">Просроченные</p>
          <p class="text-2xl font-bold ${overdue.length ? 'text-rose-400' : 'tf-text'}">${overdue.length}</p>
        </div>
        <div class="tf-card border rounded-2xl p-4 space-y-1">
          <p class="text-xs tf-text-muted">Во Входящих</p>
          <p class="text-2xl font-bold text-sky-400">${inbox.length}</p>
        </div>
        <div class="tf-card border rounded-2xl p-4 space-y-1">
          <p class="text-xs tf-text-muted">Без назначенной даты</p>
          <p class="text-2xl font-bold text-amber-400">${unscheduled.length}</p>
        </div>
      </div>

      ${overdue.length ? `
        <div class="space-y-2">
          <div class="flex items-center justify-between px-1">
            <h3 class="text-xs font-semibold uppercase tracking-wider text-rose-400">1. Просроченные задачи (${overdue.length})</h3>
            <button onclick="window.tf.rescheduleAllOverdue()" class="text-xs text-emerald-400 hover:underline">Перенести все на сегодня</button>
          </div>
          <div class="space-y-1.5">${overdue.map(renderTaskRow).join('')}</div>
        </div>` : ''}

      ${unscheduled.length ? `
        <div class="space-y-2">
          <h3 class="text-xs font-semibold uppercase tracking-wider text-amber-400 px-1">2. Задачи без срока (${unscheduled.length}) — назначь дату или отправь в «Когда-нибудь»</h3>
          <div class="space-y-1.5">${unscheduled.map((t) => `
            <div onclick="window.tf.selectTask('${t.id}')" class="tf-card tf-card-hover border rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 cursor-pointer">
              <span class="text-sm tf-text truncate flex-1 min-w-[180px]">${escapeHtml(t.title)}</span>
              <div class="flex items-center gap-1.5 shrink-0" onclick="event.stopPropagation()">
                <button onclick="window.tf.setTaskToday('${t.id}')" class="text-[11px] px-2.5 py-1 rounded-lg tf-accent-pill border">Сегодня</button>
                <button onclick="window.tf.setTaskTomorrow('${t.id}')" class="text-[11px] px-2.5 py-1 rounded-lg tf-input border tf-text-sec">Завтра</button>
                <button onclick="window.tf.setTaskSomeday('${t.id}')" class="text-[11px] px-2.5 py-1 rounded-lg tf-input border tf-text-muted">Когда-нибудь</button>
              </div>
            </div>
          `).join('')}</div>
        </div>` : ''}

      ${!overdue.length && !unscheduled.length ? `
        <div class="text-center py-14 border border-dashed tf-border rounded-2xl space-y-2">
          <p class="text-base font-semibold text-emerald-400">Идеальный порядок!</p>
          <p class="text-xs tf-text-muted">Все задачи разобраны по проектам и срокам.</p>
        </div>` : ''}
    `;
  }

  // === СТАТИСТИКА ПРОДУКТИВНОСТИ ===
  function renderStatsView(container) {
    const topTasks = state.tasks.filter((t) => !t.parent_id);
    const doneTasks = topTasks.filter((t) => t.status === 'done');
    const activeTasks = topTasks.filter((t) => t.status === 'active');
    const totalPomoMin = state.tasks.reduce((acc, t) => acc + (t.pomodoro_minutes || 0), 0);

    document.getElementById('status-bar').textContent = `Всего выполнено задач: ${doneTasks.length}`;

    // График за последние 7 дней
    const days = [];
    const dayNames = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const str = toDateStr(d);
      const count = doneTasks.filter((t) => t.completed_at && t.completed_at.slice(0, 10) === str).length;
      days.push({ label: dayNames[d.getDay()], num: d.getDate(), count });
    }
    const maxDay = Math.max(1, ...days.map((d) => d.count));

    // Прогресс по проектам
    const projStats = state.projects.map((p) => {
      const pDone = doneTasks.filter((t) => t.project_id === p.id).length;
      const pActive = activeTasks.filter((t) => t.project_id === p.id).length;
      const total = pDone + pActive;
      const pct = total ? Math.round((pDone / total) * 100) : 0;
      return { title: p.title, color: p.color || '#10b981', pDone, total, pct };
    });

    container.innerHTML = `
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div class="tf-card border rounded-2xl p-4">
          <p class="text-xs tf-text-muted">Активных задач</p>
          <p class="text-2xl font-bold tf-text mt-1">${activeTasks.length}</p>
        </div>
        <div class="tf-card border rounded-2xl p-4">
          <p class="text-xs tf-text-muted">Выполнено всего</p>
          <p class="text-2xl font-bold text-emerald-400 mt-1">${doneTasks.length}</p>
        </div>
        <div class="tf-card border rounded-2xl p-4">
          <p class="text-xs tf-text-muted">Фокус Помодоро</p>
          <p class="text-2xl font-bold text-rose-400 mt-1">${totalPomoMin} м</p>
        </div>
        <div class="tf-card border rounded-2xl p-4">
          <p class="text-xs tf-text-muted">Активных привычек</p>
          <p class="text-2xl font-bold text-amber-400 mt-1">${state.habits.length}</p>
        </div>
      </div>

      <div class="tf-card border rounded-2xl p-5 space-y-4">
        <h3 class="text-sm font-semibold tf-text">Выполнено задач за последние 7 дней</h3>
        <div class="grid grid-cols-7 gap-2 items-end h-36 pt-4">
          ${days.map((d) => {
            const hPct = Math.round((d.count / maxDay) * 100);
            return `
              <div class="flex flex-col items-center gap-1.5 h-full justify-end">
                <span class="text-[11px] font-semibold tf-text-sec">${d.count || ''}</span>
                <div class="w-full max-w-[34px] rounded-t-lg transition-all" style="height:${Math.max(8, hPct)}%; background: var(--accent); opacity:${d.count ? 1 : 0.2}"></div>
                <span class="text-[11px] tf-text-muted">${d.label} ${d.num}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      ${projStats.length ? `
        <div class="tf-card border rounded-2xl p-5 space-y-3">
          <h3 class="text-sm font-semibold tf-text">Прогресс по проектам</h3>
          <div class="space-y-3">
            ${projStats.map((ps) => `
              <div class="space-y-1">
                <div class="flex justify-between text-xs">
                  <span class="tf-text font-medium">${escapeHtml(ps.title)}</span>
                  <span class="tf-text-muted">${ps.pDone} из ${ps.total} (${ps.pct}%)</span>
                </div>
                <div class="tf-progress-track h-2">
                  <div class="tf-progress-fill" style="width:${ps.pct}%; background:${escapeHtml(ps.color)}"></div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>` : ''}
    `;
  }

  // === КАНБАН-ДОСКА ===
  function renderKanbanBoard(container, projectId, tasks) {
    const projectSections = state.sections.filter((s) => s.project_id === projectId);
    const unsectioned = tasks.filter((t) => !t.section_id || !projectSections.some((s) => s.id === t.section_id));

    const columns = [
      { id: '', title: 'Без секции', items: unsectioned, canDelete: false },
      ...projectSections.map((s) => ({
        id: s.id,
        title: s.title,
        items: tasks.filter((t) => t.section_id === s.id),
        canDelete: true
      }))
    ];

    container.innerHTML = `
      <div class="flex gap-3.5 overflow-x-auto pb-4 items-start min-h-[420px]">
        ${columns.map((col) => `
          <div class="kanban-col tf-sidebar border rounded-2xl p-3 w-72 shrink-0 flex flex-col gap-2.5 transition"
            data-section-id="${col.id}"
            ondragover="window.tf.onDragOver(event)"
            ondragleave="window.tf.onDragLeave(event)"
            ondrop="window.tf.onDropToSection(event, '${projectId}', '${col.id}')">

            <div class="flex items-center justify-between gap-2 px-1">
              <div class="flex items-center gap-2 min-w-0">
                <h3 class="text-xs font-semibold uppercase tracking-wider tf-text truncate">${escapeHtml(col.title)}</h3>
                <span class="text-[11px] px-1.5 py-0.5 rounded-md tf-elevated tf-text-muted">${col.items.length}</span>
              </div>
              ${col.canDelete ? `
                <button onclick="window.tf.deleteSection('${col.id}')" title="Удалить колонку" class="tf-text-muted hover:text-rose-400 p-1">
                  ${ICONS.render('x', 'w-3.5 h-3.5')}
                </button>` : ''}
            </div>

            <div class="space-y-2 min-h-[60px]">
              ${col.items.map(renderKanbanCard).join('')}
            </div>

            <button onclick="window.tf.quickAddToSection('${projectId}', '${col.id}')"
              class="w-full py-2 rounded-xl border border-dashed tf-border text-xs tf-text-muted hover:tf-text tf-card-hover inline-flex items-center justify-center gap-1 transition">
              ${ICONS.render('plus', 'w-3.5 h-3.5')}
              <span>Добавить задачу</span>
            </button>
          </div>
        `).join('')}

        <button onclick="document.getElementById('add-section-btn').click()"
          class="w-64 shrink-0 py-3.5 rounded-2xl border border-dashed tf-border tf-card-hover text-xs tf-text-muted hover:tf-text inline-flex items-center justify-center gap-1.5 transition">
          ${ICONS.render('plus', 'w-4 h-4')}
          <span>Добавить колонку</span>
        </button>
      </div>
    `;
  }

  function renderKanbanCard(t) {
    const today = getTodayStr();
    const isSelected = state.selectedTaskId === t.id;
    const prioClass = t.priority ? `prio-${t.priority}` : '';
    const checklist = Array.isArray(t.checklist) ? t.checklist : [];
    const doneChecks = checklist.filter((c) => c.done).length;

    return `
      <div draggable="true"
        ondragstart="window.tf.onDragStart(event, '${t.id}')"
        ondragend="window.tf.onDragEnd(event)"
        onclick="window.tf.selectTask('${t.id}')"
        class="kanban-card tf-card tf-card-hover border rounded-xl p-3 cursor-grab active:cursor-grabbing space-y-2 transition ${isSelected ? 'tf-selected-row' : ''}">
        <div class="flex items-start gap-2.5">
          <input type="checkbox" ${t.status === 'done' ? 'checked' : ''}
            onclick="event.stopPropagation()"
            onchange="window.tf.toggleTaskDone('${t.id}', this.checked)"
            class="prio-checkbox ${prioClass} mt-0.5" />
          <p class="text-xs sm:text-sm tf-text leading-snug break-words flex-1">${escapeHtml(t.title)}</p>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          ${t.due_date ? `
            <span class="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded border ${t.due_date < today ? 'bg-rose-500/15 text-rose-400 border-rose-500/30' : 'tf-input tf-text-muted'}">
              ${ICONS.render('calendar', 'w-3 h-3')} ${formatHumanDate(t.due_date)}${t.due_time ? ' ' + escapeHtml(t.due_time) : ''}
            </span>` : ''}
          ${t.recurrence ? `<span class="text-[10px] tf-text-muted inline-flex items-center">${ICONS.render('repeat', 'w-3 h-3')}</span>` : ''}
          ${checklist.length ? `<span class="text-[10px] tf-text-muted inline-flex items-center gap-0.5">${ICONS.render('checkSquare', 'w-3 h-3')} ${doneChecks}/${checklist.length}</span>` : ''}
          ${t.time_spent > 0 ? `<span class="text-[10px] tf-text-muted inline-flex items-center gap-0.5">${ICONS.render('clock', 'w-3 h-3')} ${formatTimeSpent(t.time_spent)}</span>` : ''}
          ${(t.tags || []).map((tg) => `<span class="text-[10px] text-sky-400">#${escapeHtml(tg)}</span>`).join('')}
        </div>
      </div>
    `;
  }

  // === КАЛЕНДАРЬ ===
  function renderCalendarView(container) {
    const cursor = state.calendarCursor;
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const today = getTodayStr();
    const monthNames = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
    const weekDays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

    document.getElementById('status-bar').textContent = `${monthNames[month]} ${year}`;

    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

    const tasksByDate = {};
    state.tasks.filter((t) => !t.parent_id && t.status !== 'trash' && t.due_date).forEach((t) => {
      if (!tasksByDate[t.due_date]) tasksByDate[t.due_date] = [];
      tasksByDate[t.due_date].push(t);
    });

    let cellsHtml = '';
    for (let i = 0; i < totalCells; i++) {
      const cellDate = new Date(year, month, 1 - startOffset + i);
      const dateStr = toDateStr(cellDate);
      const isCurrentMonth = cellDate.getMonth() === month;
      const isToday = dateStr === today;
      const dayTasks = tasksByDate[dateStr] || [];

      cellsHtml += `
        <div onclick="window.tf.quickAddOnDate('${dateStr}')"
          class="min-h-[96px] p-1.5 border-r border-b tf-border cursor-pointer tf-card-hover transition flex flex-col gap-1 ${isCurrentMonth ? '' : 'opacity-40'}">
          <div class="flex items-center justify-between">
            <span class="text-xs font-medium w-6 h-6 rounded-full inline-flex items-center justify-center ${isToday ? 'tf-btn-accent' : 'tf-text-sec'}">
              ${cellDate.getDate()}
            </span>
            ${dayTasks.length > 3 ? `<span class="text-[10px] tf-text-muted">+${dayTasks.length - 3}</span>` : ''}
          </div>
          <div class="space-y-1">
            ${dayTasks.slice(0, 3).map((t) => `
              <div onclick="event.stopPropagation(); window.tf.selectTask('${t.id}')"
                class="text-[11px] px-1.5 py-0.5 rounded truncate border ${t.status === 'done' ? 'line-through opacity-50 tf-input' : 'tf-accent-pill'}">
                ${t.due_time ? `<span class="opacity-75 mr-1">${escapeHtml(t.due_time)}</span>` : ''}${escapeHtml(t.title)}
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }

    container.innerHTML = `
      <div class="tf-card border rounded-2xl overflow-hidden shadow-lg">
        <div class="px-4 py-3 border-b tf-border flex items-center justify-between">
          <h3 class="text-sm font-semibold tf-text">${monthNames[month]} ${year}</h3>
          <div class="flex items-center gap-1.5">
            <button onclick="window.tf.shiftCalendar(-1)" class="p-1.5 rounded-lg tf-input border tf-text-sec hover:tf-text">${ICONS.render('chevronLeft', 'w-4 h-4')}</button>
            <button onclick="window.tf.shiftCalendar(0)" class="px-2.5 py-1 rounded-lg tf-input border text-xs tf-text-sec hover:tf-text">Сегодня</button>
            <button onclick="window.tf.shiftCalendar(1)" class="p-1.5 rounded-lg tf-input border tf-text-sec hover:tf-text">${ICONS.render('chevronRight', 'w-4 h-4')}</button>
          </div>
        </div>
        <div class="grid grid-cols-7 border-b tf-border tf-sidebar">
          ${weekDays.map((w) => `<div class="text-center text-[11px] font-semibold tf-text-muted py-2">${w}</div>`).join('')}
        </div>
        <div class="grid grid-cols-7">${cellsHtml}</div>
      </div>
    `;
  }

  // === ПРИВЫЧКИ ===
  function renderHabitsView(container) {
    const days = [];
    const dayNames = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      days.push({ str: toDateStr(d), label: dayNames[d.getDay()], num: d.getDate() });
    }

    document.getElementById('status-bar').textContent = `Активных привычек: ${state.habits.length}`;
    const logSet = new Set(state.habitLogs.map((l) => `${l.habit_id}_${l.log_date}`));

    function calcStreak(habitId) {
      let streak = 0;
      const d = new Date();
      while (true) {
        const s = toDateStr(d);
        if (logSet.has(`${habitId}_${s}`)) {
          streak++;
          d.setDate(d.getDate() - 1);
        } else if (streak === 0 && s === getTodayStr()) {
          d.setDate(d.getDate() - 1);
        } else {
          break;
        }
      }
      return streak;
    }

    container.innerHTML = `
      <form id="habit-add-form" class="tf-card border rounded-2xl p-3 flex flex-wrap items-center gap-2 shadow-lg">
        <input id="habit-title-input" type="text" required placeholder="Новая привычка (например: Зарядка, Читать 20 мин, Вода 2л)..."
          class="flex-1 min-w-[200px] bg-transparent px-2 py-1 text-sm tf-text focus:outline-none" />
        <input id="habit-color-input" type="color" value="#10b981" class="w-7 h-7 rounded-lg tf-input border cursor-pointer p-0.5" />
        <button type="submit" class="px-4 py-1.5 rounded-lg tf-btn-accent text-xs font-medium">Добавить</button>
      </form>

      ${state.habits.length ? `
        <div class="tf-card border rounded-2xl overflow-x-auto">
          <table class="w-full text-left border-collapse min-w-[520px]">
            <thead>
              <tr class="border-b tf-border text-[11px] tf-text-muted">
                <th class="py-3 px-4 font-semibold">Привычка</th>
                ${days.map((d) => `<th class="py-2 px-2 text-center font-medium"><div>${d.label}</div><div class="text-[10px] opacity-75">${d.num}</div></th>`).join('')}
                <th class="py-3 px-3 text-center font-semibold">Серия</th>
                <th class="py-3 px-2"></th>
              </tr>
            </thead>
            <tbody class="divide-y tf-border">
              ${state.habits.map((h) => {
                const streak = calcStreak(h.id);
                return `
                  <tr class="tf-card-hover transition">
                    <td class="py-3 px-4">
                      <div class="flex items-center gap-2.5">
                        <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${escapeHtml(h.color || '#10b981')}"></span>
                        <span class="text-sm font-medium tf-text">${escapeHtml(h.title)}</span>
                      </div>
                    </td>
                    ${days.map((d) => {
                      const done = logSet.has(`${h.id}_${d.str}`);
                      return `
                        <td class="py-2 px-2 text-center">
                          <button onclick="window.tf.toggleHabitLog('${h.id}', '${d.str}')"
                            class="w-7 h-7 rounded-lg border inline-flex items-center justify-center transition ${done ? 'text-white border-transparent' : 'tf-input tf-text-muted hover:opacity-80'}"
                            style="${done ? `background:${escapeHtml(h.color || '#10b981')}` : ''}">
                            ${done ? '✓' : ''}
                          </button>
                        </td>
                      `;
                    }).join('')}
                    <td class="py-2 px-3 text-center">
                      <span class="inline-flex items-center gap-1 text-xs font-semibold ${streak > 0 ? 'text-amber-400' : 'tf-text-muted'}">
                        ${ICONS.render('flame', 'w-3.5 h-3.5')} ${streak}
                      </span>
                    </td>
                    <td class="py-2 px-2 text-right">
                      <button onclick="window.tf.deleteHabit('${h.id}')" class="tf-text-muted hover:text-rose-400 p-1">
                        ${ICONS.render('x', 'w-3.5 h-3.5')}
                      </button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      ` : ''}
    `;

    const form = document.getElementById('habit-add-form');
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const title = document.getElementById('habit-title-input').value.trim();
        const color = document.getElementById('habit-color-input').value;
        if (!title) return;
        const newHabit = {
          id: STORE.generateUUID(),
          user_id: currentUserId,
          title,
          color,
          icon: 'zap',
          sort_order: state.habits.length,
          created_at: new Date().toISOString()
        };
        state.habits.push(newHabit);
        await commitMutation({ table: 'habits', op: 'insert', recordId: newHabit.id, payload: newHabit });
      });
    }
  }

  function renderUpcomingGroups(container, tasks) {
    if (!tasks.length) {
      container.innerHTML = `<div class="text-center text-sm tf-text-muted py-14 border border-dashed tf-border rounded-2xl">Нет запланированных задач с датами</div>`;
      return;
    }
    const today = getTodayStr();
    const tomorrow = getOffsetDateStr(1);
    const weekEnd = getOffsetDateStr(7);

    const groups = [
      { icon: 'flame', title: 'Просрочено', color: 'text-rose-400', items: tasks.filter((t) => t.due_date < today) },
      { icon: 'sun', title: 'Сегодня', color: 'text-amber-400', items: tasks.filter((t) => t.due_date === today) },
      { icon: 'sunrise', title: 'Завтра', color: 'text-sky-400', items: tasks.filter((t) => t.due_date === tomorrow) },
      { icon: 'calendarRange', title: 'Ближайшие 7 дней', color: 'text-emerald-400', items: tasks.filter((t) => t.due_date > tomorrow && t.due_date <= weekEnd) },
      { icon: 'calendar', title: 'Позже', color: 'tf-text-muted', items: tasks.filter((t) => t.due_date > weekEnd) }
    ].filter((g) => g.items.length > 0);

    container.innerHTML = groups.map((g) => `
      <div class="space-y-1.5">
        <h3 class="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider ${g.color} px-1">
          ${ICONS.render(g.icon, 'w-3.5 h-3.5')}
          <span>${g.title} (${g.items.length})</span>
        </h3>
        <div class="space-y-1.5">${g.items.map(renderTaskRow).join('')}</div>
      </div>
    `).join('');
  }

  function renderProjectSections(container, projectId, tasks) {
    const projectSections = state.sections.filter((s) => s.project_id === projectId);
    const unsectioned = tasks.filter((t) => !t.section_id || !projectSections.some((s) => s.id === t.section_id));

    let html = '';
    if (unsectioned.length) html += `<div class="space-y-1.5">${unsectioned.map(renderTaskRow).join('')}</div>`;

    projectSections.forEach((sec) => {
      const secTasks = tasks.filter((t) => t.section_id === sec.id);
      const isCollapsed = state.collapsedSections.has(sec.id);

      html += `
        <div class="tf-sidebar border rounded-2xl p-3 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <button onclick="window.tf.toggleSection('${sec.id}')" class="flex items-center gap-2 text-left font-semibold text-sm tf-text">
              <span class="tf-text-muted">${ICONS.render(isCollapsed ? 'chevronRight' : 'chevronDown', 'w-3.5 h-3.5')}</span>
              <span>${escapeHtml(sec.title)}</span>
              <span class="text-xs font-normal tf-text-muted">${secTasks.length}</span>
            </button>
            <div class="flex items-center gap-1">
              <button onclick="window.tf.quickAddToSection('${projectId}', '${sec.id}')" class="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-lg tf-text-muted hover:text-emerald-400 tf-card-hover">
                ${ICONS.render('plus', 'w-3.5 h-3.5')}<span>Задача</span>
              </button>
              <button onclick="window.tf.deleteSection('${sec.id}')" class="p-1.5 rounded-lg tf-text-muted hover:text-rose-400">
                ${ICONS.render('x', 'w-3.5 h-3.5')}
              </button>
            </div>
          </div>
          ${isCollapsed ? '' : (
            secTasks.length
              ? `<div class="space-y-1.5 pt-1">${secTasks.map(renderTaskRow).join('')}</div>`
              : `<p class="text-xs tf-text-muted px-2 py-1">В этой секции пока нет задач</p>`
          )}
        </div>
      `;
    });

    if (!html) {
      html = `
        <div class="text-center py-12 px-4 border border-dashed tf-border rounded-2xl space-y-2">
          <p class="text-sm font-medium tf-text">В проекте пока пусто</p>
          <p class="text-xs tf-text-muted">Нажми «+» внизу справа для новой задачи или добавь «Секцию» в шапке проекта</p>
        </div>`;
    }
    container.innerHTML = html;
  }

  function renderTaskRow(t) {
    const today = getTodayStr();
    const isDone = t.status === 'done';
    const isTrash = t.status === 'trash';
    const isSelected = state.selectedTaskId === t.id;
    const isBulkChecked = state.selectedIds.has(t.id);
    const prioClass = t.priority ? `prio-${t.priority}` : '';

    const proj = t.project_id ? state.projects.find((p) => p.id === t.project_id) : null;
    const checklist = Array.isArray(t.checklist) ? t.checklist : [];
    const doneChecks = checklist.filter((c) => c.done).length;
    const subtasks = state.tasks.filter((st) => st.parent_id === t.id && st.status !== 'trash');
    const doneSubtasks = subtasks.filter((st) => st.status === 'done').length;

    let dateBadge = '';
    if (t.due_date) {
      const isOverdue = !isDone && t.due_date < today;
      const isToday = !isDone && t.due_date === today;
      const cls = isOverdue
        ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
        : isToday
          ? 'tf-accent-pill'
          : 'tf-input tf-text-muted';
      dateBadge = `
        <span class="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded-md border ${cls}">
          ${ICONS.render('calendar', 'w-3 h-3')}
          <span>${formatHumanDate(t.due_date)}${t.due_time ? ' ' + escapeHtml(t.due_time) : ''}</span>
        </span>`;
    }

    const deadlineBadge = t.deadline && !isDone
      ? `<span class="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded-md border border-rose-500/30 bg-rose-500/10 text-rose-400" title="Крайний срок">
           ${ICONS.render('alertCircle', 'w-3 h-3')} до ${formatHumanDate(t.deadline)}
         </span>`
      : '';

    const tagsHtml = (t.tags || []).map((tag) =>
      `<span onclick="event.stopPropagation(); window.tf.setView('tag:${escapeHtml(tag)}')" class="text-[11px] text-sky-400 hover:underline cursor-pointer">#${escapeHtml(tag)}</span>`
    ).join(' ');

    return `
      <div onclick="window.tf.onTaskRowClick('${t.id}')"
        class="task-row group flex items-start gap-3 px-3.5 py-2.5 rounded-xl border cursor-pointer transition tf-card tf-card-hover ${isSelected || isBulkChecked ? 'tf-selected-row' : ''}">

        ${state.bulkMode ? `
          <input type="checkbox" ${isBulkChecked ? 'checked' : ''}
            onclick="event.stopPropagation(); window.tf.toggleBulkSelect('${t.id}')"
            class="w-4 h-4 accent-emerald-500 mt-1 cursor-pointer" />
        ` : `
          <input type="checkbox" ${isDone ? 'checked' : ''}
            onclick="event.stopPropagation()"
            onchange="window.tf.toggleTaskDone('${t.id}', this.checked)"
            class="prio-checkbox ${prioClass} mt-0.5" />
        `}

        <div class="flex-1 min-w-0">
          <div class="flex items-center gap-1.5">
            ${t.is_pinned && !isDone ? `<span class="text-amber-400">${ICONS.render('pin', 'w-3.5 h-3.5')}</span>` : ''}
            <p class="text-sm break-words leading-snug ${isDone ? 'line-through tf-text-muted' : 'tf-text'}">
              ${escapeHtml(t.title)}
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-1.5 mt-1.5">
            ${dateBadge}
            ${deadlineBadge}
            ${t.recurrence ? `<span class="inline-flex items-center gap-1 text-[11px] tf-text-muted" title="${RECURRENCE_LABELS[t.recurrence] || ''}">${ICONS.render('repeat', 'w-3 h-3')}</span>` : ''}
            ${t.duration_min ? `<span class="inline-flex items-center gap-0.5 text-[11px] tf-text-muted">${ICONS.render('clock', 'w-3 h-3')} ${t.duration_min}м</span>` : ''}
            ${proj && !state.currentView.startsWith('project:') ? `
              <span class="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded-md tf-elevated tf-text-sec">
                <span style="color:${escapeHtml(proj.color || '#10b981')}">${ICONS.render(proj.icon, 'w-3 h-3')}</span>
                <span>${escapeHtml(proj.title)}</span>
              </span>` : ''}
            ${t.notes ? `<span class="inline-flex items-center tf-text-muted">${ICONS.render('fileText', 'w-3.5 h-3.5')}</span>` : ''}
            ${t.time_spent > 0 ? `<span class="inline-flex items-center gap-0.5 text-[11px] tf-text-muted">${ICONS.render('clock', 'w-3 h-3')} ${formatTimeSpent(t.time_spent)}</span>` : ''}
            ${checklist.length ? `<span class="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded tf-elevated tf-text-muted">${ICONS.render('checkSquare', 'w-3 h-3')} ${doneChecks}/${checklist.length}</span>` : ''}
            ${subtasks.length ? `<span class="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded tf-elevated tf-text-muted">${ICONS.render('cornerDownRight', 'w-3 h-3')} ${doneSubtasks}/${subtasks.length}</span>` : ''}
            ${tagsHtml}
          </div>
        </div>

        <div class="flex items-center gap-1 shrink-0 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition" onclick="event.stopPropagation()">
          ${isTrash ? `
            <button onclick="window.tf.restoreTask('${t.id}')" title="Восстановить" class="p-1.5 rounded bg-emerald-500/15 text-emerald-400">${ICONS.render('rotateCcw', 'w-3.5 h-3.5')}</button>
            <button onclick="window.tf.hardDeleteTask('${t.id}')" title="Удалить навсегда" class="p-1.5 rounded bg-rose-500/15 text-rose-400">${ICONS.render('x', 'w-3.5 h-3.5')}</button>
          ` : `
            ${t.due_date !== today && !isDone ? `<button onclick="window.tf.setTaskToday('${t.id}')" title="На сегодня" class="p-1.5 rounded-lg tf-text-muted hover:text-amber-400 tf-elevated">${ICONS.render('sun', 'w-3.5 h-3.5')}</button>` : ''}
            <button onclick="window.tf.moveToTrash('${t.id}')" title="В корзину" class="p-1.5 rounded-lg tf-text-muted hover:text-rose-400 tf-elevated">${ICONS.render('x', 'w-3.5 h-3.5')}</button>
          `}
        </div>
      </div>
    `;
  }

  // === ПРАВАЯ ПАНЕЛЬ ДЕТАЛЕЙ ===
  function renderDetailPanel(task) {
    document.getElementById('detail-panel').classList.remove('hidden');

    const cb = document.getElementById('detail-done-cb');
    cb.checked = task.status === 'done';
    cb.className = `prio-checkbox mt-1 ${task.priority ? 'prio-' + task.priority : ''}`;

    const pinBtn = document.getElementById('detail-pin-btn');
    pinBtn.classList.toggle('text-amber-400', Boolean(task.is_pinned));
    pinBtn.classList.toggle('border-amber-500/50', Boolean(task.is_pinned));

    document.getElementById('detail-status').value = task.status || 'active';
    document.getElementById('detail-title').value = task.title || '';
    document.getElementById('detail-project').value = task.project_id || '';

    const secSelect = document.getElementById('detail-section');
    const projSections = task.project_id ? state.sections.filter((s) => s.project_id === task.project_id) : [];
    secSelect.innerHTML = `<option value="">Без секции</option>` +
      projSections.map((s) => `<option value="${s.id}">${escapeHtml(s.title)}</option>`).join('');
    secSelect.value = task.section_id || '';

    document.getElementById('detail-date').value = task.due_date || '';
    document.getElementById('detail-time').value = task.due_time || '';
    document.getElementById('detail-deadline').value = task.deadline || '';
    document.getElementById('detail-duration').value = String(task.duration_min || 0);
    document.getElementById('detail-reminder').value = task.reminder_min != null ? String(task.reminder_min) : '';
    document.getElementById('detail-recurrence').value = task.recurrence || '';
    document.getElementById('detail-priority').value = String(task.priority || 0);

    document.getElementById('detail-tags-list').innerHTML = (task.tags || []).map((tag) => `
      <span class="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-lg bg-sky-500/15 text-sky-400 border border-sky-500/30">
        #${escapeHtml(tag)}
        <button type="button" onclick="window.tf.removeTaskTag('${escapeHtml(tag)}')" class="ml-0.5">${ICONS.render('x', 'w-3 h-3')}</button>
      </span>
    `).join('');

    const notesEl = document.getElementById('detail-notes');
    if (document.activeElement !== notesEl) notesEl.value = task.notes || '';

    const checklist = Array.isArray(task.checklist) ? task.checklist : [];
    const doneChecks = checklist.filter((c) => c.done).length;
    document.getElementById('checklist-progress').textContent = checklist.length ? `${doneChecks} из ${checklist.length}` : '';
    document.getElementById('detail-checklist').innerHTML = checklist.map((item, idx) => `
      <div class="flex items-center gap-2 tf-card px-2.5 py-1.5 rounded-lg border">
        <input type="checkbox" ${item.done ? 'checked' : ''} onchange="window.tf.toggleChecklistItem(${idx})" class="w-4 h-4 accent-emerald-500 cursor-pointer" />
        <span class="flex-1 text-xs ${item.done ? 'line-through tf-text-muted' : 'tf-text'}">${escapeHtml(item.text)}</span>
        <button type="button" onclick="window.tf.deleteChecklistItem(${idx})" class="tf-text-muted hover:text-rose-400">${ICONS.render('x', 'w-3.5 h-3.5')}</button>
      </div>
    `).join('');

    const subtasksWrapper = document.getElementById('subtasks-wrapper');
    if (task.parent_id) {
      subtasksWrapper.classList.add('hidden');
    } else {
      subtasksWrapper.classList.remove('hidden');
      const subs = state.tasks.filter((st) => st.parent_id === task.id && st.status !== 'trash');
      const doneSubs = subs.filter((st) => st.status === 'done').length;
      document.getElementById('subtasks-progress').textContent = subs.length ? `${doneSubs} из ${subs.length}` : '';
      document.getElementById('detail-subtasks').innerHTML = subs.map((st) => `
        <div class="flex items-center gap-2 tf-card px-2.5 py-1.5 rounded-lg border">
          <input type="checkbox" ${st.status === 'done' ? 'checked' : ''} onchange="window.tf.toggleTaskDone('${st.id}', this.checked)" class="w-4 h-4 accent-emerald-500 cursor-pointer" />
          <span onclick="window.tf.selectTask('${st.id}')" class="flex-1 text-xs cursor-pointer ${st.status === 'done' ? 'line-through tf-text-muted' : 'tf-text'}">${escapeHtml(st.title)}</span>
          <button type="button" onclick="window.tf.hardDeleteTask('${st.id}')" class="tf-text-muted hover:text-rose-400">${ICONS.render('x', 'w-3.5 h-3.5')}</button>
        </div>
      `).join('');
    }

    const created = task.created_at ? new Date(task.created_at).toLocaleDateString('ru-RU') : '';
    const pomoMin = task.pomodoro_minutes ? ` • Помодоро: ${task.pomodoro_minutes} мин` : '';
    const timeSpent = task.time_spent > 0 ? ` • Затрачено: ${formatTimeSpent(task.time_spent)}` : '';
    document.getElementById('detail-meta-footer').textContent = `Создано: ${created}${pomoMin}${timeSpent}`;
  }

  function closeDetailPanel() {
    state.selectedTaskId = null;
    document.getElementById('detail-panel').classList.add('hidden');
    renderWorkspace();
  }

  async function patchTaskOptimistic(id, patch) {
    const idx = state.tasks.findIndex((t) => t.id === id);
    if (idx === -1) return;
    if ('due_date' in patch || 'due_time' in patch || 'reminder_min' in patch) {
      patch.notified_at = null;
    }
    state.tasks[idx] = { ...state.tasks[idx], ...patch };
    await commitMutation({ table: 'tasks', op: 'update', recordId: id, payload: patch });
  }

  async function updateSelectedTask(patch) {
    if (!state.selectedTaskId) return;
    await patchTaskOptimistic(state.selectedTaskId, patch);
  }

  // === КОМАНДНАЯ ПАЛИТРА (CTRL + K) ===
  function openCommandPalette() {
    const modal = document.getElementById('cmd-modal');
    const input = document.getElementById('cmd-input');
    input.value = '';
    modal.classList.remove('hidden');
    renderCommandResults('');
    setTimeout(() => input.focus(), 30);
  }

  function closeCommandPalette() {
    document.getElementById('cmd-modal').classList.add('hidden');
  }

  function renderCommandResults(q) {
    const query = q.trim().toLowerCase();
    const box = document.getElementById('cmd-results');

    const commands = [
      { label: 'Создать новую задачу', icon: 'plus', fn: () => openCreateTaskModal({}) },
      { label: 'Перейти: Сегодня', icon: 'sun', fn: () => window.tf.setView('today') },
      { label: 'Перейти: Входящие', icon: 'inbox', fn: () => window.tf.setView('inbox') },
      { label: 'Перейти: Календарь', icon: 'calendarDays', fn: () => window.tf.setView('calendar') },
      { label: 'Перейти: Матрица Эйзенхауэра', icon: 'grid', fn: () => window.tf.setView('matrix') },
      { label: 'Перейти: Режим проверки', icon: 'compass', fn: () => window.tf.setView('review') },
      { label: 'Перейти: Привычки', icon: 'activity', fn: () => window.tf.setView('habits') },
      { label: 'Перейти: Статистика', icon: 'barChart', fn: () => window.tf.setView('stats') },
      { label: 'Сменить тему оформления', icon: 'palette', fn: () => { renderThemesModal(); document.getElementById('theme-modal').classList.remove('hidden'); } }
    ];

    const matchedCmds = query
      ? commands.filter((c) => c.label.toLowerCase().includes(query))
      : commands.slice(0, 6);

    const matchedTasks = query
      ? state.tasks.filter((t) => !t.parent_id && t.status !== 'trash' && (t.title.toLowerCase().includes(query) || (t.tags || []).some((tg) => tg.includes(query)))).slice(0, 6)
      : [];

    window._cmdHandlers = [];
    let html = '';

    if (matchedCmds.length) {
      html += `<p class="text-[10px] font-semibold uppercase tracking-wider tf-text-muted px-2.5 pt-1">Действия и разделы</p>`;
      matchedCmds.forEach((c) => {
        const idx = window._cmdHandlers.push(c.fn) - 1;
        html += `
          <button type="button" onclick="window.tf.runCmd(${idx})"
            class="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs tf-text-sec hover:tf-text tf-card-hover text-left transition">
            ${ICONS.render(c.icon, 'w-4 h-4 text-emerald-400')}
            <span>${escapeHtml(c.label)}</span>
          </button>`;
      });
    }

    if (matchedTasks.length) {
      html += `<p class="text-[10px] font-semibold uppercase tracking-wider tf-text-muted px-2.5 pt-2">Найденные задачи</p>`;
      matchedTasks.forEach((t) => {
        const idx = window._cmdHandlers.push(() => window.tf.selectTask(t.id)) - 1;
        html += `
          <button type="button" onclick="window.tf.runCmd(${idx})"
            class="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs tf-text tf-card-hover text-left transition">
            <span class="truncate">${escapeHtml(t.title)}</span>
            ${t.due_date ? `<span class="text-[10px] tf-text-muted shrink-0">${formatHumanDate(t.due_date)}</span>` : ''}
          </button>`;
      });
    }

    if (!html) {
      html = `<p class="text-xs tf-text-muted text-center py-6">Ничего не найдено</p>`;
    }
    box.innerHTML = html;
  }

  // === ПОМОДОРО ===
  function updatePomoUI() {
    const mm = String(Math.floor(pomo.secondsLeft / 60)).padStart(2, '0');
    const ss = String(pomo.secondsLeft % 60).padStart(2, '0');
    const str = `${mm}:${ss}`;
    document.getElementById('pomo-display').textContent = str;
    document.getElementById('pomo-mini-clock').textContent = str;

    const btn = document.getElementById('pomo-start-btn');
    btn.innerHTML = pomo.running
      ? `${ICONS.render('pause', 'w-3.5 h-3.5')}<span>Пауза</span>`
      : `${ICONS.render('play', 'w-3.5 h-3.5')}<span>Старт</span>`;

    const task = pomo.taskId ? state.tasks.find((t) => t.id === pomo.taskId) : null;
    document.getElementById('pomo-task-label').textContent = task ? `Задача: ${task.title}` : 'Свободная фокус-сессия';
  }

  function setPomoMode(mode) {
    pomo.mode = mode;
    pomo.running = false;
    clearInterval(pomo.timerId);
    pomo.secondsLeft = mode === 'work' ? 25 * 60 : mode === 'short' ? 5 * 60 : 15 * 60;
    document.querySelectorAll('.pomo-mode-btn').forEach((b) => {
      const active = b.dataset.pomo === mode;
      b.className = `pomo-mode-btn flex-1 py-1 rounded-lg transition ${active ? 'tf-elevated tf-text font-medium' : 'tf-text-muted'}`;
    });
    updatePomoUI();
  }

  function togglePomoRun() {
    if (pomo.running) {
      pomo.running = false;
      clearInterval(pomo.timerId);
    } else {
      pomo.running = true;
      pomo.timerId = setInterval(async () => {
        pomo.secondsLeft--;
        if (pomo.secondsLeft <= 0) {
          clearInterval(pomo.timerId);
          pomo.running = false;
          if (pomo.mode === 'work' && pomo.taskId) {
            const t = state.tasks.find((x) => x.id === pomo.taskId);
            if (t) await patchTaskOptimistic(t.id, { pomodoro_minutes: (t.pomodoro_minutes || 0) + 25 });
          }
          NOTIFY.sendSystemNotification(
            pomo.mode === 'work' ? 'Помодоро завершен!' : 'Перерыв окончен!',
            pomo.mode === 'work' ? 'Время сделать короткую паузу (5 мин).' : 'Пора возвращаться к задаче.',
            pomo.taskId || ''
          );
          setPomoMode(pomo.mode === 'work' ? 'short' : 'work');
        }
        updatePomoUI();
      }, 1000);
    }
    updatePomoUI();
  }

  // === ТАЙМЕР ТРЕКИНГА ВРЕМЕНИ (как в Toggle) ===
  function updateTimerUI() {
    const display = document.getElementById('timer-display');
    const miniDisplay = document.getElementById('timer-mini-display');
    const elapsedMin = document.getElementById('timer-elapsed-min');
    const startBtn = document.getElementById('timer-start-btn');
    const taskLabel = document.getElementById('timer-task-label');

    if (display) display.textContent = formatElapsedMs(timerState.elapsedMs);
    if (miniDisplay) miniDisplay.textContent = formatElapsedShort(timerState.elapsedMs);

    if (startBtn) {
      if (timerState.running) {
        startBtn.innerHTML = `${ICONS.render('pause', 'w-3.5 h-3.5')}<span>Стоп</span>`;
        startBtn.className = 'flex-1 py-2 rounded-xl bg-rose-500/20 border border-rose-500/40 text-xs font-medium text-rose-400 inline-flex items-center justify-center gap-1.5 hover:bg-rose-500/30 transition';
      } else {
        startBtn.innerHTML = `${ICONS.render('play', 'w-3.5 h-3.5')}<span>Старт</span>`;
        startBtn.className = 'flex-1 py-2 rounded-xl bg-sky-500/20 border border-sky-500/40 text-xs font-medium text-sky-400 inline-flex items-center justify-center gap-1.5 hover:bg-sky-500/30 transition';
      }
    }

    const task = timerState.taskId ? state.tasks.find((t) => t.id === timerState.taskId) : null;
    if (taskLabel) {
      taskLabel.textContent = task ? `Задача: ${task.title}` : 'Выберите задачу';
    }

    if (elapsedMin) {
      const mins = Math.floor(timerState.elapsedMs / 60000);
      elapsedMin.textContent = mins > 0 ? `Эквивалент: ${formatTimeSpent(mins)} к задаче` : '';
    }
  }

  function openTimerWidget() {
    document.getElementById('timer-widget').classList.remove('hidden');
    updateTimerUI();
  }

  function closeTimerWidget() {
    if (timerState.running) {
      if (!confirm('Таймер запущен. Остановить и сохранить время?')) return;
      stopTimer();
    }
    document.getElementById('timer-widget').classList.add('hidden');
  }

  function startTimer(taskId) {
    if (timerState.running) return;

    timerState.taskId = taskId || state.selectedTaskId || null;
    timerState.startTime = Date.now();
    timerState.elapsedMs = 0;
    timerState.running = true;

    // Скрываем пикер задач при запуске
    const picker = document.getElementById('timer-task-picker');
    if (picker) picker.classList.add('hidden');

    timerState.intervalId = setInterval(() => {
      timerState.elapsedMs = Date.now() - timerState.startTime;
      updateTimerUI();
    }, 1000);

    updateTimerUI();

    // Если таймер запущен из хедера без выбора задачи — показываем пикер
    if (!timerState.taskId) {
      renderTimerTaskPicker();
      const picker = document.getElementById('timer-task-picker');
      if (picker) picker.classList.remove('hidden');
    }
  }

  async function stopTimer() {
    if (!timerState.running) return;

    clearInterval(timerState.intervalId);
    timerState.elapsedMs = Date.now() - timerState.startTime;
    timerState.running = false;

    if (timerState.elapsedMs < 500) {
      // Слишком короткий таймер — не сохраняем
      timerState.elapsedMs = 0;
      updateTimerUI();
      return;
    }

    const mins = Math.ceil(timerState.elapsedMs / 60000); // округляем до целых минут

    if (timerState.taskId) {
      const task = state.tasks.find((t) => t.id === timerState.taskId);
      if (task) {
        await patchTaskOptimistic(timerState.taskId, {
          time_spent: (task.time_spent || 0) + mins
        });
        NOTIFY.showToast('Время сохранено', `${formatTimeSpent(mins)} добавлено к "${task.title}"`);
      }
    } else {
      NOTIFY.showToast('Время не сохранено', 'Не выбрана задача для трекинга');
    }

    // Сбрасываем
    timerState.elapsedMs = 0;
    timerState.taskId = null;
    updateTimerUI();
    renderWorkspace(); // обновить бейджи time_spent в списке
  }

  function resetTimer() {
    if (timerState.running) {
      stopTimer();
    }
    timerState.elapsedMs = 0;
    timerState.taskId = null;
    updateTimerUI();
  }

  function renderTimerTaskPicker() {
    const container = document.getElementById('timer-task-list');
    if (!container) return;

    // Показываем активные задачи без даты или с текущей датой
    const today = getTodayStr();
    const relevantTasks = state.tasks
      .filter((t) => !t.parent_id && t.status === 'active')
      .slice(0, 30);

    container.innerHTML = relevantTasks.map((t) => `
      <button type="button" onclick="window.tf.startTimer('${t.id}')"
        class="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs tf-text-sec hover:tf-text tf-card-hover transition truncate">
        <span class="truncate">${escapeHtml(t.title)}</span>
        ${t.time_spent > 0 ? `<span class="shrink-0 text-[10px] tf-text-muted">${formatTimeSpent(t.time_spent)}</span>` : ''}
      </button>
    `).join('');
  }

  // === ПИКЕР ИКОНОК ПРОЕКТА ===
  function initProjectModalPickers() {
    const picker = document.getElementById('project-icon-picker');
    picker.innerHTML = ICONS.projectIconKeys.map((key) => `
      <button type="button" data-picon="${key}"
        class="proj-icon-opt flex items-center justify-center p-2.5 rounded-xl border tf-input tf-text-muted hover:tf-text transition">
        ${ICONS.render(key, 'w-4 h-4')}
      </button>
    `).join('');
    picker.querySelectorAll('.proj-icon-opt').forEach((btn) => {
      btn.addEventListener('click', () => selectProjectIconInModal(btn.dataset.picon));
    });

    const swatches = document.getElementById('project-color-swatches');
    const colorInput = document.getElementById('project-color-input');
    swatches.innerHTML = PROJECT_COLORS.map((hex) => `
      <button type="button" data-pcolor="${hex}" class="w-6 h-6 rounded-full hover:scale-110 transition" style="background:${hex}"></button>
    `).join('');
    swatches.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => { colorInput.value = btn.dataset.pcolor; });
    });
    selectProjectIconInModal('folder');
  }

  function selectProjectIconInModal(iconKey) {
    const resolved = ICONS.resolveProjectIcon(iconKey);
    document.getElementById('project-icon-input').value = resolved;
    document.querySelectorAll('.proj-icon-opt').forEach((btn) => {
      btn.classList.toggle('tf-accent-pill', btn.dataset.picon === resolved);
    });
  }

  // === ГЛОБАЛЬНЫЕ ДЕЙСТВИЯ ===
  window.tf = {
    setTheme(id) { applyTheme(id); },
    setView(view) {
      state.currentView = view;
      state.forceShowHint = false;
      state.bulkMode = false;
      state.selectedIds.clear();
      donePageSize = 50;
      closeMobileSidebar();
      renderAll();
    },
    dismissSectionHint(key) {
      STORE.dismissHint(key);
      state.forceShowHint = false;
      renderWorkspace();
    },
    startTimer(taskId) {
      if (taskId) timerState.taskId = taskId;
      startTimer();
    },
    runCmd(idx) {
      closeCommandPalette();
      if (window._cmdHandlers && window._cmdHandlers[idx]) window._cmdHandlers[idx]();
    },
    loadMoreDone() {
      donePageSize += 50;
      renderWorkspace();
    },
    onTaskRowClick(id) {
      if (state.bulkMode) {
        window.tf.toggleBulkSelect(id);
        return;
      }
      window.tf.selectTask(id);
    },
    toggleBulkSelect(id) {
      if (state.selectedIds.has(id)) state.selectedIds.delete(id);
      else state.selectedIds.add(id);
      renderBulkBar();
      renderWorkspace();
    },
    selectTask(id) {
      state.selectedTaskId = id;
      renderAll();
    },
    async toggleTaskDone(id, isDone) {
      const task = state.tasks.find((t) => t.id === id);
      if (!task) return;
      const prevStatus = task.status;
      const prevDate = task.due_date;

      if (isDone && task.recurrence) {
        const nextDate = computeNextRecurrenceDate(task.due_date, task.recurrence);
        await patchTaskOptimistic(id, { due_date: nextDate, status: 'active', is_done: false });
        NOTIFY.showToast('Повторяющаяся задача выполнена', `Следующий срок: ${formatHumanDate(nextDate)}`, {
          undoLabel: 'Отменить',
          onUndo: () => patchTaskOptimistic(id, { due_date: prevDate, status: prevStatus, is_done: false })
        });
        return;
      }
      await patchTaskOptimistic(id, {
        status: isDone ? 'done' : 'active',
        is_done: isDone,
        completed_at: isDone ? new Date().toISOString() : null
      });
      if (isDone) {
        NOTIFY.showToast('Задача выполнена', task.title, {
          undoLabel: 'Вернуть',
          onUndo: () => patchTaskOptimistic(id, { status: prevStatus, is_done: false, completed_at: null })
        });
      }
    },
    async snoozeTask(id, mins) {
      const d = new Date(Date.now() + mins * 60000);
      const due_date = toDateStr(d);
      const due_time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      await patchTaskOptimistic(id, { due_date, due_time, reminder_min: 0 });
    },
    async setTaskToday(id) {
      await patchTaskOptimistic(id, { due_date: getTodayStr(), status: 'active' });
    },
    async setTaskTomorrow(id) {
      await patchTaskOptimistic(id, { due_date: getOffsetDateStr(1), status: 'active' });
    },
    async setTaskSomeday(id) {
      await patchTaskOptimistic(id, { status: 'someday', due_date: null });
    },
    async rescheduleAllOverdue() {
      const today = getTodayStr();
      const overdue = state.tasks.filter((t) => !t.parent_id && t.status === 'active' && t.due_date && t.due_date < today);
      for (const t of overdue) {
        await patchTaskOptimistic(t.id, { due_date: today });
      }
      NOTIFY.showToast(`Перенесено задач: ${overdue.length}`, 'Все просроченные дела теперь на сегодня.');
    },
    async moveToTrash(id) {
      const task = state.tasks.find((t) => t.id === id);
      const prevStatus = task ? task.status : 'active';
      await patchTaskOptimistic(id, { status: 'trash' });
      if (state.selectedTaskId === id) closeDetailPanel();
      if (task) {
        NOTIFY.showToast('Перемещено в корзину', task.title, {
          undoLabel: 'Отменить',
          onUndo: () => patchTaskOptimistic(id, { status: prevStatus })
        });
      }
    },
    async restoreTask(id) {
      await patchTaskOptimistic(id, { status: 'active', is_done: false });
    },
    async hardDeleteTask(id) {
      state.tasks = state.tasks.filter((t) => t.id !== id && t.parent_id !== id);
      if (state.selectedTaskId === id) closeDetailPanel();
      await commitMutation({ table: 'tasks', op: 'delete', recordId: id });
    },
    toggleSection(secId) {
      if (state.collapsedSections.has(secId)) state.collapsedSections.delete(secId);
      else state.collapsedSections.add(secId);
      renderWorkspace();
    },
    async quickAddToSection(projectId, sectionId) {
      const title = prompt('Название новой задачи:');
      if (!title || !title.trim()) return;
      const newTask = {
        id: STORE.generateUUID(),
        user_id: currentUserId,
        title: title.trim(),
        project_id: projectId,
        section_id: sectionId || null,
        status: 'active',
        priority: 0,
        tags: [],
        checklist: [],
        created_at: new Date().toISOString()
      };
      state.tasks.unshift(newTask);
      await commitMutation({ table: 'tasks', op: 'insert', recordId: newTask.id, payload: newTask });
      renderWorkspace(); // show new task in list
    },
    async deleteSection(secId) {
      if (!confirm('Удалить секцию? Задачи останутся в проекте без секции.')) return;
      state.sections = state.sections.filter((s) => s.id !== secId);
      state.tasks.forEach((t) => { if (t.section_id === secId) t.section_id = null; });
      await commitMutation({ table: 'sections', op: 'delete', recordId: secId });
    },
    onDragStart(e, taskId) {
      state.draggedTaskId = taskId;
      e.dataTransfer.effectAllowed = 'move';
      e.currentTarget.classList.add('dragging');
    },
    onDragEnd(e) {
      e.currentTarget.classList.remove('dragging');
      document.querySelectorAll('.kanban-col, .matrix-quad').forEach((c) => c.classList.remove('drag-over'));
    },
    onDragOver(e) {
      e.preventDefault();
      e.currentTarget.classList.add('drag-over');
    },
    onDragLeave(e) {
      e.currentTarget.classList.remove('drag-over');
    },
    async onDropToSection(e, projectId, sectionId) {
      e.preventDefault();
      e.currentTarget.classList.remove('drag-over');
      if (!state.draggedTaskId) return;
      const tid = state.draggedTaskId;
      state.draggedTaskId = null;
      await patchTaskOptimistic(tid, { project_id: projectId, section_id: sectionId || null });
    },
    async onDropToMatrix(e, quadId) {
      e.preventDefault();
      e.currentTarget.classList.remove('drag-over');
      if (!state.draggedTaskId) return;
      const tid = state.draggedTaskId;
      state.draggedTaskId = null;
      const today = getTodayStr();
      const nextWeek = getOffsetDateStr(5);
      if (quadId === 'do') await patchTaskOptimistic(tid, { due_date: today, priority: 3, is_important: true });
      else if (quadId === 'schedule') await patchTaskOptimistic(tid, { due_date: nextWeek, priority: 2, is_important: false });
      else if (quadId === 'delegate') await patchTaskOptimistic(tid, { due_date: today, priority: 1, is_important: false });
      else if (quadId === 'eliminate') await patchTaskOptimistic(tid, { due_date: null, priority: 0, is_important: false });
    },
    shiftCalendar(delta) {
      if (delta === 0) {
        const now = new Date();
        state.calendarCursor = new Date(now.getFullYear(), now.getMonth(), 1);
      } else {
        state.calendarCursor = new Date(state.calendarCursor.getFullYear(), state.calendarCursor.getMonth() + delta, 1);
      }
      renderWorkspace();
    },
    quickAddOnDate(dateStr) {
      openCreateTaskModal({ dueDate: dateStr });
    },
    async toggleHabitLog(habitId, logDate) {
      const existing = state.habitLogs.find((l) => l.habit_id === habitId && l.log_date === logDate);
      if (existing) {
        state.habitLogs = state.habitLogs.filter((l) => l.id !== existing.id);
        await commitMutation({ table: 'habit_logs', op: 'delete', recordId: existing.id });
      } else {
        const newLog = {
          id: STORE.generateUUID(),
          user_id: currentUserId,
          habit_id: habitId,
          log_date: logDate,
          created_at: new Date().toISOString()
        };
        state.habitLogs.push(newLog);
        await commitMutation({ table: 'habit_logs', op: 'insert', recordId: newLog.id, payload: newLog });
      }
    },
    async deleteHabit(habitId) {
      if (!confirm('Удалить привычку и всю её историю?')) return;
      state.habits = state.habits.filter((h) => h.id !== habitId);
      state.habitLogs = state.habitLogs.filter((l) => l.habit_id !== habitId);
      await commitMutation({ table: 'habits', op: 'delete', recordId: habitId });
    },
    async removeTaskTag(tagToRemove) {
      const task = state.tasks.find((t) => t.id === state.selectedTaskId);
      if (!task) return;
      await updateSelectedTask({ tags: (task.tags || []).filter((t) => t !== tagToRemove) });
    },
    async toggleChecklistItem(idx) {
      const task = state.tasks.find((t) => t.id === state.selectedTaskId);
      if (!task) return;
      const list = [...(task.checklist || [])];
      if (!list[idx]) return;
      list[idx] = { ...list[idx], done: !list[idx].done };
      await updateSelectedTask({ checklist: list });
    },
    async deleteChecklistItem(idx) {
      const task = state.tasks.find((t) => t.id === state.selectedTaskId);
      if (!task) return;
      await updateSelectedTask({ checklist: (task.checklist || []).filter((_, i) => i !== idx) });
    },
    // Снимок данных для экспорта (используется js/native-bridge.js в APK)
    getExportDump() {
      return {
        exportedAt: new Date().toISOString(),
        projects: state.projects,
        sections: state.sections,
        tasks: state.tasks,
        habits: state.habits,
        habitLogs: state.habitLogs
      };
    }
  };

  // === ОБРАБОТЧИКИ АВТОРИЗАЦИИ И РЕГИСТРАЦИИ ===
  document.querySelectorAll('.auth-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => setAuthTab(btn.dataset.authTab));
  });
  document.getElementById('forgot-pass-link').addEventListener('click', () => setAuthTab('reset'));
  document.getElementById('back-to-login-btn').addEventListener('click', () => setAuthTab('login'));

  document.querySelectorAll('[data-toggle-pass]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const inp = document.getElementById(btn.dataset.togglePass);
      if (!inp) return;
      const isPass = inp.type === 'password';
      inp.type = isPass ? 'text' : 'password';
      btn.innerHTML = ICONS.render(isPass ? 'eyeOff' : 'eye', 'w-4 h-4');
    });
  });

  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) showAuthMessage('Ошибка входа: ' + error.message, true);
  });

  document.getElementById('register-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('reg-name').value.trim();
    const email = document.getElementById('reg-email').value.trim();
    const password = document.getElementById('reg-password').value;
    const password2 = document.getElementById('reg-password2').value;
    const seedDemo = document.getElementById('reg-seed-demo').checked;

    if (password !== password2) {
      showAuthMessage('Пароли не совпадают.', true);
      return;
    }

    const { data, error } = await sb.auth.signUp({
      email,
      password,
      options: { data: { name } }
    });

    if (error) {
      showAuthMessage('Ошибка регистрации: ' + error.message, true);
      return;
    }

    if (data?.session && data?.user) {
      if (seedDemo) await seedStarterWorkspace(data.user.id);
      startApp(data.user);
    } else {
      showAuthMessage('Аккаунт создан! Проверь почту для подтверждения или войди во вкладке «Вход».', false);
      setAuthTab('login');
      document.getElementById('login-email').value = email;
    }
  });

  document.getElementById('reset-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('reset-email').value.trim();
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + window.location.pathname });
    if (error) showAuthMessage('Ошибка: ' + error.message, true);
    else showAuthMessage('Письмо со ссылкой для сброса пароля отправлено на ' + email, false);
  });

  document.getElementById('logout-btn').addEventListener('click', () => sb && sb.auth.signOut());

  // === ОБРАБОТЧИКИ НАВИГАЦИИ И МОДАЛКИ СОЗДАНИЯ ЗАДАЧИ ===
  document.querySelectorAll('.nav-btn, .mobile-nav-btn[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => window.tf.setView(btn.dataset.view));
  });

  document.getElementById('fab-add-btn').addEventListener('click', () => openCreateTaskModal({}));
  document.getElementById('close-create-modal-btn').addEventListener('click', closeCreateTaskModal);
  document.getElementById('cancel-create-modal-btn').addEventListener('click', closeCreateTaskModal);

  document.getElementById('toggle-hint-btn').addEventListener('click', () => {
    state.forceShowHint = !state.forceShowHint;
    renderWorkspace();
  });

  // Живой парсер в модальном окне создания задачи
  const modalTitleInput = document.getElementById('modal-task-title');
  const modalSmartPreview = document.getElementById('modal-smart-preview');
  modalTitleInput.addEventListener('input', () => {
    const p = parseSmartInput(modalTitleInput.value);
    const pills = [];
    if (p.dueDate) pills.push(`<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded tf-accent-pill">${ICONS.render('calendar', 'w-3 h-3')} ${formatHumanDate(p.dueDate)}</span>`);
    if (p.dueTime) pills.push(`<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded tf-accent-pill">${ICONS.render('clock', 'w-3 h-3')} ${p.dueTime}</span>`);
    if (p.recurrence) pills.push(`<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-violet-500/15 text-violet-400">${ICONS.render('repeat', 'w-3 h-3')} ${RECURRENCE_LABELS[p.recurrence]}</span>`);
    if (p.priority) pills.push(`<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 text-amber-400">${ICONS.render('flag', 'w-3 h-3')} !${p.priority}</span>`);
    p.tags.forEach((tg) => pills.push(`<span class="px-2 py-0.5 rounded tf-elevated text-sky-400">#${escapeHtml(tg)}</span>`));
    if (pills.length) {
      modalSmartPreview.innerHTML = pills.join('');
      modalSmartPreview.classList.remove('hidden');
    } else {
      modalSmartPreview.classList.add('hidden');
    }
  });

  document.querySelectorAll('.modal-date-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.modalDate;
      const dateInput = document.getElementById('modal-task-date');
      const modal = document.getElementById('create-task-modal');
      modal.dataset.someday = '0';
      if (mode === 'today') dateInput.value = getTodayStr();
      else if (mode === 'tomorrow') dateInput.value = getOffsetDateStr(1);
      else if (mode === 'nextweek') dateInput.value = getOffsetDateStr(7);
      else if (mode === 'someday') {
        dateInput.value = '';
        modal.dataset.someday = '1';
      }
    });
  });

  document.getElementById('create-task-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const raw = modalTitleInput.value.trim();
    if (!raw || !currentUserId) return;

    const p = parseSmartInput(raw);
    const modal = document.getElementById('create-task-modal');
    const projectId = document.getElementById('modal-task-project').value || null;
    const dueDate = p.dueDate || document.getElementById('modal-task-date').value || null;
    const dueTime = p.dueTime || document.getElementById('modal-task-time').value || null;
    const recurrence = p.recurrence || document.getElementById('modal-task-recurrence').value || '';
    const deadline = document.getElementById('modal-task-deadline').value || null;
    const priority = p.priority !== null ? p.priority : parseInt(document.getElementById('modal-task-priority').value, 10);
    const notes = document.getElementById('modal-task-notes').value.trim();
    const isSomeday = p.isSomeday || modal.dataset.someday === '1';

    const newTask = {
      id: STORE.generateUUID(),
      user_id: currentUserId,
      title: p.title || raw,
      notes,
      project_id: projectId,
      due_date: dueDate,
      due_time: dueTime,
      deadline,
      recurrence,
      priority,
      tags: p.tags,
      checklist: [],
      status: isSomeday ? 'someday' : 'active',
      is_important: priority === 3,
      created_at: new Date().toISOString()
    };

    closeCreateTaskModal();
    state.tasks.unshift(newTask);
    await commitMutation({ table: 'tasks', op: 'insert', recordId: newTask.id, payload: newTask });
    renderWorkspace(); // show new task in list after mutation
  });

  // === МАССОВЫЕ ДЕЙСТВИЯ ===
  document.getElementById('bulk-mode-btn').addEventListener('click', () => {
    state.bulkMode = !state.bulkMode;
    state.selectedIds.clear();
    renderBulkBar();
    renderWorkspace();
  });
  document.getElementById('bulk-cancel-btn').addEventListener('click', () => {
    state.bulkMode = false;
    state.selectedIds.clear();
    renderBulkBar();
    renderWorkspace();
  });
  document.getElementById('bulk-select-all').addEventListener('click', () => {
    getFilteredTasksForCurrentView().forEach((t) => state.selectedIds.add(t.id));
    renderBulkBar();
    renderWorkspace();
  });
  document.getElementById('bulk-today-btn').addEventListener('click', async () => {
    const today = getTodayStr();
    const ids = Array.from(state.selectedIds);
    state.bulkMode = false;
    state.selectedIds.clear();
    for (const id of ids) await patchTaskOptimistic(id, { due_date: today, status: 'active' });
  });
  document.getElementById('bulk-done-btn').addEventListener('click', async () => {
    const ids = Array.from(state.selectedIds);
    state.bulkMode = false;
    state.selectedIds.clear();
    for (const id of ids) await window.tf.toggleTaskDone(id, true);
  });
  document.getElementById('bulk-trash-btn').addEventListener('click', async () => {
    const ids = Array.from(state.selectedIds);
    state.bulkMode = false;
    state.selectedIds.clear();
    for (const id of ids) await patchTaskOptimistic(id, { status: 'trash' });
  });

  // === КОМАНДНАЯ ПАЛИТРА ===
  document.getElementById('cmd-open-btn').addEventListener('click', openCommandPalette);
  document.getElementById('cmd-input').addEventListener('input', (e) => renderCommandResults(e.target.value));
  document.getElementById('cmd-modal').addEventListener('click', (e) => {
    if (e.target.id === 'cmd-modal') closeCommandPalette();
  });

  // === ТЕМЫ, УВЕДОМЛЕНИЯ, ЭКСПОРТ/ИМПОРТ ===
  document.getElementById('theme-modal-btn').addEventListener('click', () => {
    renderThemesModal();
    document.getElementById('theme-modal').classList.remove('hidden');
  });
  document.getElementById('theme-close-btn').addEventListener('click', () => document.getElementById('theme-modal').classList.add('hidden'));

  const notifyModal = document.getElementById('notify-modal');
  document.getElementById('notify-btn').addEventListener('click', async () => {
    await updateNotifyModalUI();
    await updateSyncIndicator();
    notifyModal.classList.remove('hidden');
  });
  document.getElementById('notify-close-btn').addEventListener('click', () => notifyModal.classList.add('hidden'));

  document.getElementById('notify-enable-btn').addEventListener('click', async () => {
    const res = await NOTIFY.requestPermission();
    await updateNotifyModalUI();
    if (res === 'granted') NOTIFY.sendSystemNotification('Уведомления TaskFlow включены', 'Напоминания по задачам активны.');
  });

  document.getElementById('notify-test-btn').addEventListener('click', () => {
    NOTIFY.sendSystemNotification('Проверка TaskFlow Pro', 'Звук и системное уведомление работают!');
  });

  document.getElementById('vapid-gen-btn').addEventListener('click', async () => {
    const pair = await NOTIFY.generateVapidKeyPair();
    document.getElementById('vapid-pub-input').value = pair.publicKey;
    NOTIFY.setVapidPublicKey(pair.publicKey);
    document.getElementById('vapid-priv-val').textContent = pair.privateKey;
    document.getElementById('vapid-priv-box').classList.remove('hidden');
  });
  document.getElementById('vapid-pub-input').addEventListener('input', (e) => NOTIFY.setVapidPublicKey(e.target.value));

  document.getElementById('push-subscribe-btn').addEventListener('click', async () => {
    try {
      NOTIFY.setVapidPublicKey(document.getElementById('vapid-pub-input').value);
      await NOTIFY.subscribeBackgroundPush(sb, currentUserId);
      await updateNotifyModalUI();
      NOTIFY.showToast('Фоновые Push подключены', 'Устройство зарегистрировано.');
    } catch (err) {
      NOTIFY.showToast('Не удалось подключить Push', err.message || String(err));
    }
  });

  document.getElementById('export-json-btn').addEventListener('click', async () => {
    const dump = {
      exportedAt: new Date().toISOString(),
      projects: state.projects,
      sections: state.sections,
      tasks: state.tasks,
      habits: state.habits,
      habitLogs: state.habitLogs
    };
    const filename = `taskflow-backup-${getTodayStr()}.json`;
    // В APK — Filesystem+Share, в браузере — blob-download (внутри TFExportJson)
    if (window.TFExportJson) {
      await window.TFExportJson(JSON.stringify(dump, null, 2), filename);
      return;
    }
    const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  });

  document.getElementById('import-json-input').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file || !currentUserId) return;
    try {
      const parsed = JSON.parse(await file.text());
      const tasks = Array.isArray(parsed.tasks) ? parsed.tasks : [];
      if (!tasks.length) {
        NOTIFY.showToast('Файл пуст', 'В выбранном JSON нет задач для импорта.');
        return;
      }
      for (const rawT of tasks) {
        if (!rawT.title) continue;
        const cleanTask = {
          id: STORE.generateUUID(),
          user_id: currentUserId,
          title: rawT.title,
          notes: rawT.notes || '',
          due_date: rawT.due_date || null,
          due_time: rawT.due_time || null,
          deadline: rawT.deadline || null,
          priority: rawT.priority || 0,
          tags: Array.isArray(rawT.tags) ? rawT.tags : [],
          checklist: Array.isArray(rawT.checklist) ? rawT.checklist : [],
          status: rawT.status === 'trash' ? 'active' : (rawT.status || 'active'),
          created_at: new Date().toISOString()
        };
        state.tasks.unshift(cleanTask);
        await STORE.enqueueMutation(currentUserId, { table: 'tasks', op: 'insert', recordId: cleanTask.id, payload: cleanTask });
      }
      await persistLocalSnapshot();
      renderAll();
      flushSyncQueue();
      NOTIFY.showToast('Импорт завершен', `Загружено задач: ${tasks.length}`);
    } catch {
      NOTIFY.showToast('Ошибка импорта', 'Некорректный JSON-файл.');
    }
    e.target.value = '';
  });

  document.getElementById('reset-hints-btn').addEventListener('click', () => {
    STORE.resetAllHints();
    notifyModal.classList.add('hidden');
    renderWorkspace();
    NOTIFY.showToast('Подсказки восстановлены', 'Информационные карточки снова видны в разделах.');
  });

  document.getElementById('force-sync-btn').addEventListener('click', async () => {
    await flushSyncQueue();
    await loadAllData();
    NOTIFY.showToast('Синхронизация завершена', 'Данные актуальны.');
  });

  // === СПИСОК / КАНБАН, ПОМОДОРО, ПОИСК, ПРОЕКТЫ, ДЕТАЛИ ===
  async function setProjectViewMode(mode) {
    if (!state.currentView.startsWith('project:')) return;
    const pid = state.currentView.split(':')[1];
    const p = state.projects.find((x) => x.id === pid);
    if (p) p.view_mode = mode;
    await commitMutation({ table: 'projects', op: 'update', recordId: pid, payload: { view_mode: mode } });
  }
  document.getElementById('mode-list-btn').addEventListener('click', () => setProjectViewMode('list'));
  document.getElementById('mode-kanban-btn').addEventListener('click', () => setProjectViewMode('kanban'));

  document.getElementById('pomo-toggle-btn').addEventListener('click', () => {
    document.getElementById('pomo-widget').classList.toggle('hidden');
    updatePomoUI();
  });
  document.getElementById('pomo-close-btn').addEventListener('click', () => document.getElementById('pomo-widget').classList.add('hidden'));
  document.getElementById('pomo-start-btn').addEventListener('click', togglePomoRun);
  document.getElementById('pomo-reset-btn').addEventListener('click', () => setPomoMode(pomo.mode));
  document.querySelectorAll('.pomo-mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => setPomoMode(btn.dataset.pomo));
  });
  document.getElementById('detail-pomo-btn').addEventListener('click', () => {
    pomo.taskId = state.selectedTaskId;
    document.getElementById('pomo-widget').classList.remove('hidden');
    setPomoMode('work');
    togglePomoRun();
  });

  // === ОБРАБОТЧИКИ ТАЙМЕРА (Time Tracking) ===
  document.getElementById('timer-toggle-btn').addEventListener('click', () => {
    if (timerState.running) {
      // Если таймер уже запущен — показываем виджет
      openTimerWidget();
    } else {
      // Если не запущен — показываем пикер задач
      renderTimerTaskPicker();
      const picker = document.getElementById('timer-task-picker');
      if (picker) picker.classList.remove('hidden');
      openTimerWidget();
    }
  });
  document.getElementById('timer-close-btn').addEventListener('click', closeTimerWidget);
  document.getElementById('timer-start-btn').addEventListener('click', () => {
    if (timerState.running) {
      stopTimer();
    } else {
      // Если пикер скрыт и задача не выбрана — используем selectedTaskId
      if (!timerState.taskId) {
        const picker = document.getElementById('timer-task-picker');
        if (picker && !picker.classList.contains('hidden')) {
          // Пикер показан, но задача не выбрана — не запускаем
          return;
        }
      }
      startTimer();
    }
  });
  document.getElementById('timer-reset-btn').addEventListener('click', resetTimer);
  document.getElementById('detail-timer-btn').addEventListener('click', () => {
    if (!state.selectedTaskId) {
      NOTIFY.showToast('Сначала выберите задачу', 'Откройте карточку задачи для трекинга');
      return;
    }
    timerState.taskId = state.selectedTaskId;
    const picker = document.getElementById('timer-task-picker');
    if (picker) picker.classList.add('hidden');
    openTimerWidget();
    startTimer();
  });

  document.getElementById('detail-dup-btn').addEventListener('click', async () => {
    const task = state.tasks.find((t) => t.id === state.selectedTaskId);
    if (!task) return;
    const copyTask = {
      ...task,
      id: STORE.generateUUID(),
      title: task.title + ' (копия)',
      status: 'active',
      is_done: false,
      completed_at: null,
      created_at: new Date().toISOString()
    };
    state.tasks.unshift(copyTask);
    await commitMutation({ table: 'tasks', op: 'insert', recordId: copyTask.id, payload: copyTask });
    renderWorkspace(); // show duplicated task in list
    NOTIFY.showToast('Задача продублирована', copyTask.title);
  });

  function openMobileSidebar() {
    document.getElementById('sidebar').classList.remove('-translate-x-full');
    document.getElementById('sidebar-backdrop').classList.remove('hidden');
  }
  function closeMobileSidebar() {
    document.getElementById('sidebar').classList.add('-translate-x-full');
    document.getElementById('sidebar-backdrop').classList.add('hidden');
  }
  document.getElementById('mobile-menu-btn').addEventListener('click', openMobileSidebar);
  document.getElementById('mobile-projects-trigger').addEventListener('click', openMobileSidebar);
  document.getElementById('sidebar-backdrop').addEventListener('click', closeMobileSidebar);

  document.getElementById('focus-mode-btn').addEventListener('click', () => {
    state.focusMode = !state.focusMode;
    document.getElementById('sidebar').classList.toggle('lg:hidden', state.focusMode);
    document.getElementById('focus-mode-btn').classList.toggle('tf-accent-pill', state.focusMode);
  });

  const searchInput = document.getElementById('search-input');
  const clearSearchBtn = document.getElementById('clear-search-btn');
  searchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    clearSearchBtn.classList.toggle('hidden', !state.searchQuery);
    renderWorkspace();
  });
  clearSearchBtn.addEventListener('click', () => {
    searchInput.value = '';
    state.searchQuery = '';
    clearSearchBtn.classList.add('hidden');
    renderWorkspace();
  });
  document.getElementById('priority-filter').addEventListener('change', (e) => {
    state.priorityFilter = e.target.value;
    renderWorkspace();
  });

  document.getElementById('add-section-btn').addEventListener('click', async () => {
    if (!state.currentView.startsWith('project:')) return;
    const projectId = state.currentView.split(':')[1];
    const title = prompt('Название секции / колонки (например: К выполнению, В работе, Готово):');
    if (!title || !title.trim()) return;
    const newSec = {
      id: STORE.generateUUID(),
      user_id: currentUserId,
      project_id: projectId,
      title: title.trim(),
      sort_order: state.sections.length,
      created_at: new Date().toISOString()
    };
    state.sections.push(newSec);
    await commitMutation({ table: 'sections', op: 'insert', recordId: newSec.id, payload: newSec });
  });

  document.getElementById('empty-trash-btn').addEventListener('click', async () => {
    if (!confirm('Очистить корзину безвозвратно?')) return;
    state.tasks = state.tasks.filter((t) => t.status !== 'trash');
    await commitMutation({ table: 'tasks', op: 'delete_where', whereCol: 'status', whereVal: 'trash' });
  });

  const projectModal = document.getElementById('project-modal');
  document.getElementById('add-project-btn').addEventListener('click', () => {
    state.editingProjectId = null;
    document.getElementById('project-modal-title').textContent = 'Новый проект';
    document.getElementById('project-title-input').value = '';
    selectProjectIconInModal('folder');
    document.getElementById('project-color-input').value = '#10b981';
    document.getElementById('delete-project-btn').classList.add('hidden');
    projectModal.classList.remove('hidden');
    document.getElementById('project-title-input').focus();
  });

  document.getElementById('edit-project-btn').addEventListener('click', () => {
    if (!state.currentView.startsWith('project:')) return;
    const pid = state.currentView.split(':')[1];
    const proj = state.projects.find((p) => p.id === pid);
    if (!proj) return;
    state.editingProjectId = pid;
    document.getElementById('project-modal-title').textContent = 'Настройки проекта';
    document.getElementById('project-title-input').value = proj.title;
    selectProjectIconInModal(proj.icon || 'folder');
    document.getElementById('project-color-input').value = proj.color || '#10b981';
    document.getElementById('delete-project-btn').classList.remove('hidden');
    projectModal.classList.remove('hidden');
  });

  document.getElementById('cancel-project-btn').addEventListener('click', () => projectModal.classList.add('hidden'));

  document.getElementById('delete-project-btn').addEventListener('click', async () => {
    if (!state.editingProjectId || !confirm('Удалить проект? Задачи переместятся во Входящие.')) return;
    const delId = state.editingProjectId;
    state.projects = state.projects.filter((p) => p.id !== delId);
    state.tasks.forEach((t) => { if (t.project_id === delId) { t.project_id = null; t.section_id = null; } });
    projectModal.classList.add('hidden');
    state.currentView = 'inbox';
    await commitMutation({ table: 'projects', op: 'delete', recordId: delId });
  });

  document.getElementById('project-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = document.getElementById('project-title-input').value.trim();
    const icon = document.getElementById('project-icon-input').value || 'folder';
    const color = document.getElementById('project-color-input').value;
    if (!title) return;

    projectModal.classList.add('hidden');
    if (state.editingProjectId) {
      const pid = state.editingProjectId;
      const p = state.projects.find((x) => x.id === pid);
      if (p) Object.assign(p, { title, icon, color });
      await commitMutation({ table: 'projects', op: 'update', recordId: pid, payload: { title, icon, color } });
    } else {
      const newProj = {
        id: STORE.generateUUID(),
        user_id: currentUserId,
        title,
        icon,
        color,
        view_mode: 'list',
        is_archived: false,
        sort_order: state.projects.length,
        created_at: new Date().toISOString()
      };
      state.projects.push(newProj);
      state.currentView = `project:${newProj.id}`;
      await commitMutation({ table: 'projects', op: 'insert', recordId: newProj.id, payload: newProj });
    }
  });

  // События правой панели деталей
  document.getElementById('close-detail-btn').addEventListener('click', closeDetailPanel);
  document.getElementById('detail-done-cb').addEventListener('change', (e) => {
    if (state.selectedTaskId) window.tf.toggleTaskDone(state.selectedTaskId, e.target.checked);
  });
  document.getElementById('detail-pin-btn').addEventListener('click', () => {
    const task = state.tasks.find((t) => t.id === state.selectedTaskId);
    if (task) updateSelectedTask({ is_pinned: !task.is_pinned });
  });
  document.getElementById('detail-status').addEventListener('change', (e) => {
    const status = e.target.value;
    updateSelectedTask({ status, is_done: status === 'done', completed_at: status === 'done' ? new Date().toISOString() : null });
  });
  document.getElementById('detail-title').addEventListener('blur', (e) => {
    const title = e.target.value.trim();
    if (title) updateSelectedTask({ title });
  });
  document.getElementById('detail-project').addEventListener('change', (e) => updateSelectedTask({ project_id: e.target.value || null, section_id: null }));
  document.getElementById('detail-section').addEventListener('change', (e) => updateSelectedTask({ section_id: e.target.value || null }));
  document.getElementById('detail-date').addEventListener('change', (e) => updateSelectedTask({ due_date: e.target.value || null }));
  document.getElementById('detail-time').addEventListener('change', (e) => updateSelectedTask({ due_time: e.target.value || null }));
  document.getElementById('detail-deadline').addEventListener('change', (e) => updateSelectedTask({ deadline: e.target.value || null }));
  document.getElementById('detail-duration').addEventListener('change', (e) => updateSelectedTask({ duration_min: parseInt(e.target.value, 10) || 0 }));
  document.getElementById('detail-reminder').addEventListener('change', (e) => {
    updateSelectedTask({ reminder_min: e.target.value === '' ? null : parseInt(e.target.value, 10) });
  });
  document.getElementById('detail-recurrence').addEventListener('change', (e) => updateSelectedTask({ recurrence: e.target.value || '' }));
  document.getElementById('detail-priority').addEventListener('change', (e) => {
    const priority = parseInt(e.target.value, 10);
    updateSelectedTask({ priority, is_important: priority === 3 });
  });
  document.querySelectorAll('.detail-date-shortcut').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = btn.dataset.quickdate;
      updateSelectedTask({ due_date: m === 'today' ? getTodayStr() : m === 'tomorrow' ? getOffsetDateStr(1) : null });
    });
  });
  document.getElementById('detail-notes').addEventListener('input', (e) => {
    clearTimeout(notesSaveTimer);
    const notes = e.target.value;
    notesSaveTimer = setTimeout(() => updateSelectedTask({ notes }), 450);
  });
  const tagInput = document.getElementById('detail-tag-input');
  tagInput.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const raw = e.target.value.trim().replace(/^#/, '').toLowerCase();
    if (!raw) return;
    const task = state.tasks.find((t) => t.id === state.selectedTaskId);
    if (!task) return;
    e.target.value = '';
    updateSelectedTask({ tags: Array.from(new Set([...(task.tags || []), raw])) });
    renderWorkspace(); // update tag display in task list
  });
  // Blur: добавляем тег при потере фокуса (для мобильных)
  tagInput.addEventListener('blur', () => {
    const raw = tagInput.value.trim().replace(/^#/, '').toLowerCase();
    if (!raw) return;
    const task = state.tasks.find((t) => t.id === state.selectedTaskId);
    if (!task) return;
    tagInput.value = '';
    updateSelectedTask({ tags: Array.from(new Set([...(task.tags || []), raw])) });
    renderWorkspace(); // update tag display in task list
  });
  const checklistInput = document.getElementById('new-checklist-input');

  function addChecklistItem() {
    const text = checklistInput.value.trim();
    if (!text) return false;
    const task = state.tasks.find((t) => t.id === state.selectedTaskId);
    if (!task) return false;
    checklistInput.value = '';
    updateSelectedTask({ checklist: [...(task.checklist || []), { text, done: false }] });
    return true;
  }

  checklistInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (addChecklistItem()) renderWorkspace(); // update checklist progress badge in task list
    }
  });

  // Blur: добавляем пункт когда пользователь уходит с поля (нажатие "Готово" на мобильной клавиатуре)
  checklistInput.addEventListener('blur', () => {
    if (addChecklistItem()) renderWorkspace(); // update checklist progress badge in task list
  });
  document.getElementById('new-subtask-input').addEventListener('keydown', async (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const title = e.target.value.trim();
    if (!title || !state.selectedTaskId) return;
    const parent = state.tasks.find((t) => t.id === state.selectedTaskId);
    e.target.value = '';
    const newSub = {
      id: STORE.generateUUID(),
      user_id: currentUserId,
      title,
      parent_id: state.selectedTaskId,
      project_id: parent?.project_id || null,
      status: 'active',
      created_at: new Date().toISOString()
    };
    state.tasks.unshift(newSub);
    await commitMutation({ table: 'tasks', op: 'insert', recordId: newSub.id, payload: newSub });
    renderWorkspace(); // show new subtask in list
  });
  document.getElementById('detail-delete-btn').addEventListener('click', () => {
    if (!state.selectedTaskId) return;
    const task = state.tasks.find((t) => t.id === state.selectedTaskId);
    if (task?.status === 'trash') window.tf.hardDeleteTask(state.selectedTaskId);
    else window.tf.moveToTrash(state.selectedTaskId);
  });

  // Глобальные горячие клавиши
  document.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

    if (e.key === 'Escape') {
      closeCreateTaskModal();
      closeCommandPalette();
      document.getElementById('theme-modal').classList.add('hidden');
      document.getElementById('project-modal').classList.add('hidden');
      document.getElementById('notify-modal').classList.add('hidden');
      if (state.selectedTaskId) closeDetailPanel();
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (currentUserId) openCommandPalette();
      return;
    }

    if (!isTyping && currentUserId && (e.key.toLowerCase() === 'n' || e.key === '+')) {
      e.preventDefault();
      openCreateTaskModal({});
    }
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  init();
})();
