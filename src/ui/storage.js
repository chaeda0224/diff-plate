(function (root) {
  'use strict';
  const Core = (root.DiffPlateCore = root.DiffPlateCore || {});
  const DB_NAME = 'diff-plate-workbench';
  const DB_VERSION = 1;
  const DRAFT_KEY = 'diff-plate-v5-draft';
  const RECENT_KEY = 'diff-plate-recent-files';

  let dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    if (!root.indexedDB) return Promise.resolve(null);
    dbPromise = new Promise(resolve => {
      try {
        const req = root.indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('drafts')) db.createObjectStore('drafts');
          if (!db.objectStoreNames.contains('recents')) db.createObjectStore('recents');
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
    return dbPromise;
  }

  async function idbGet(storeName, key) {
    const db = await openDB();
    if (!db) return null;
    return new Promise(resolve => {
      try {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).get(key);
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  }

  async function idbPut(storeName, key, value) {
    const db = await openDB();
    if (!db) return false;
    return new Promise(resolve => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).put(value, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (_) {
        resolve(false);
      }
    });
  }

  async function saveDraft(project) {
    const ok = await idbPut('drafts', 'current', project);
    try {
      const json = JSON.stringify(project);
      if (json.length < 3.5 * 1024 * 1024) root.localStorage?.setItem(DRAFT_KEY, json);
    } catch (_) {}
    return ok;
  }

  async function loadDraft() {
    const fromIdb = await idbGet('drafts', 'current');
    if (fromIdb) return fromIdb;
    try {
      const raw = root.localStorage?.getItem(DRAFT_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  async function recordRecent(entry) {
    const list = (await listRecents()).filter(item => item.name !== entry.name);
    list.unshift({
      name: entry.name || '프로젝트.json',
      format: entry.format || 'v5',
      openedAt: new Date().toISOString().slice(0, 19) + 'Z',
      boardCount: entry.boardCount || 1
    });
    const trimmed = list.slice(0, 12);
    await idbPut('recents', 'list', trimmed);
    try { root.localStorage?.setItem(RECENT_KEY, JSON.stringify(trimmed)); } catch (_) {}
    return trimmed;
  }

  async function listRecents() {
    const fromIdb = await idbGet('recents', 'list');
    if (Array.isArray(fromIdb)) return fromIdb;
    try {
      const raw = root.localStorage?.getItem(RECENT_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  async function scanDirectoryHandle(dirHandle, maxDepth = 2) {
    const entries = [];
    async function walk(handle, prefix, depth) {
      if (depth > maxDepth || entries.length >= 60) return;
      for await (const [name, child] of handle.entries()) {
        if (entries.length >= 60) break;
        if (name.startsWith('.')) continue;
        const rel = prefix ? prefix + '/' + name : name;
        if (child.kind === 'directory') {
          await walk(child, rel, depth + 1);
        } else if (child.kind === 'file' && /\.(?:json|svg)$/i.test(name)) {
          try {
            const file = await child.getFile();
            if (file.size > 4 * 1024 * 1024) continue;
            const text = await file.text();
            const res = Core.ingestDiagramPayload(text, { filename: name, screeningMode: 'working' });
            if (res.ok && res.project?.boards?.length) {
              const firstBoard = res.project.boards[0];
              let previewSvg = '';
              try {
                const rendered = Core.renderBoardSVG(firstBoard, { asString: true, editing: false, showChecks: false });
                previewSvg = typeof rendered === 'string' ? rendered : rendered.outerHTML;
              } catch (_) {}
              entries.push({
                name, path: rel, handle: child, format: res.format,
                title: firstBoard.title || name,
                boardCount: res.project.boards.length,
                previewSvg
              });
            }
          } catch (_) {}
        }
      }
    }
    await walk(dirHandle, '', 0);
    return entries.sort((a, b) => a.path.localeCompare(b.path, 'ko'));
  }

  root.DiffPlateStorage = { saveDraft, loadDraft, recordRecent, listRecents, scanDirectoryHandle };
})(typeof globalThis !== 'undefined' ? globalThis : window);
