// Локальный движок хранения IndexedDB + Офлайн-очередь синхронизации (Local-First)
window.TFStorage = (() => {
  const DB_NAME = 'TaskFlowProLocalDB';
  const DB_VERSION = 1;
  const HINTS_KEY = 'tf_dismissed_hints_v5';
  let dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('snapshots')) {
          db.createObjectStore('snapshots', { keyPath: 'userId' });
        }
        if (!db.objectStoreNames.contains('sync_queue')) {
          const store = db.createObjectStore('sync_queue', { keyPath: 'qid', autoIncrement: true });
          store.createIndex('userId', 'userId', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  async function loadSnapshot(userId) {
    try {
      const db = await openDB();
      return await new Promise((resolve) => {
        const tx = db.transaction('snapshots', 'readonly');
        const req = tx.objectStore('snapshots').get(userId);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch { return null; }
  }

  async function saveSnapshot(userId, data) {
    try {
      const db = await openDB();
      await new Promise((resolve) => {
        const tx = db.transaction('snapshots', 'readwrite');
        tx.objectStore('snapshots').put({
          userId,
          projects: data.projects || [],
          sections: data.sections || [],
          tasks: data.tasks || [],
          habits: data.habits || [],
          habitLogs: data.habitLogs || [],
          updatedAt: Date.now()
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {}
  }

  async function enqueueMutation(userId, mutation) {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('sync_queue', 'readwrite');
      const req = tx.objectStore('sync_queue').add({
        userId,
        table: mutation.table,
        op: mutation.op,
        recordId: mutation.recordId || null,
        payload: mutation.payload || null,
        whereCol: mutation.whereCol || null,
        whereVal: mutation.whereVal || null,
        createdAt: Date.now()
      });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function getQueue(userId) {
    try {
      const db = await openDB();
      return await new Promise((resolve) => {
        const tx = db.transaction('sync_queue', 'readonly');
        const idx = tx.objectStore('sync_queue').index('userId');
        const req = idx.getAll(userId);
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      });
    } catch { return []; }
  }

  async function removeQueueItem(qid) {
    try {
      const db = await openDB();
      await new Promise((resolve) => {
        const tx = db.transaction('sync_queue', 'readwrite');
        tx.objectStore('sync_queue').delete(qid);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {}
  }

  function getDismissedHints() {
    try { return new Set(JSON.parse(localStorage.getItem(HINTS_KEY) || '[]')); }
    catch { return new Set(); }
  }

  function dismissHint(viewKey) {
    const s = getDismissedHints();
    s.add(viewKey);
    try { localStorage.setItem(HINTS_KEY, JSON.stringify(Array.from(s))); } catch {}
  }

  function resetAllHints() {
    try { localStorage.removeItem(HINTS_KEY); } catch {}
  }

  function generateUUID() {
    if (crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  return {
    loadSnapshot,
    saveSnapshot,
    enqueueMutation,
    getQueue,
    removeQueueItem,
    getDismissedHints,
    dismissHint,
    resetAllHints,
    generateUUID
  };
})();
