/*
 * Release metadata
 * Project: ChatGPT Export
 * Author: Bruno DELNOZ / @NoXoZ.be
 * Contact: bruno.delnoz@protonmail.com
 * Date / Time: 2026-12-29 03:09 +0100
 * CHANGELOG (from v7.0.5 packaging revision):
 * v7.0.8 - 2026-12-29 03:09 +0100 - Bruno DELNOZ / @NoXoZ.be
 * - Add four independent file-only export actions, exact scope and collision-safe ZIPs.
 * v7.0.7 - 2026-12-29 00:31 +0100 - Bruno DELNOZ / @NoXoZ.be
 * - Resolve project metadata and paginated chat discovery when sidebar project link is missing.
 * v7.0.6 - 2026-12-02 17:25 +0100 - Bruno DELNOZ / @NoXoZ.be
 * - Initialize a usable Generic UI split; preserve stored user ratios.
 * v7.0.5 - 2026-12-02 17:12 +0100 - Bruno DELNOZ / @NoXoZ.be
 * - Updated release identity and packaging; export logic unchanged.
 */
/*
 * ChatGPT Export - content-export.js
 * Version: v7.0.8
 * Developer: @NoXoZ.be
 * Local current-chat, project, and ALL-account-chat export.
 */
(function cgxInit() {
  'use strict';

  const VERSION = '7.0.8';
  const WIDGET_ID = 'cgx-widget';
  const LOADED_KEY = '__CGX_EXPORT_V503_LOADED__';
  const STORAGE_KEY = 'cgx.v3.state';
  const DEFAULTS_REVISION = 'v6.1.1-all-chat';
  const DEFAULTS = {
    mode: 'mini',
    dev: false,
    visible: false,
    alwaysVisible: false,
    developerSplit: 0.55,
    exportMode: 'full',
    projectFullUi: false,
    allFullUi: false,
    projectSourcesUi: false,
    exportUploadedFiles: true,
    exportDownloadedFiles: false,
    copyMarkdownToClipboard: true,
    messages: 25,
    chatsPerZip: 50,
    timeout: 600,
    askSave: true,
    defaultsRevision: DEFAULTS_REVISION,
    positions: {},
    sizes: {}
  };

  if (window[LOADED_KEY]) {
    const existing = document.getElementById(WIDGET_ID);
    if (existing) existing.remove();
  }
  window[LOADED_KEY] = true;

  let widget = null;
  let state = structuredCloneSafe(DEFAULTS);
  let runtime = { exporting: false, stop: false, status: 'Ready', logs: [], folderHandle: null, batchFolderPrepared: false, downloadTarget: '', metrics: createMetrics(), clickedExpandKeys: new Set() };
  const conversationDataCache = new Map();
  let repeatTimer = null;
  let repeatInterval = null;
  let buttonClickTimer = null;
  let suppressClickUntil = 0;
  let initPromise = null;
  const UI = window.NoXoZGenericUI;
  const UI_RESTORE_ONCE_KEY = 'cgx.ui.restoreAfterReloadOnce';
  const UI_TAB_VISIBILITY_KEY = 'cgx.ui.visibleInTab';

  function tabVisibility() {
    try { return JSON.parse(sessionStorage.getItem(UI_TAB_VISIBILITY_KEY) || 'null'); }
    catch { return null; }
  }
  function rememberTabVisibility() {
    try { sessionStorage.setItem(UI_TAB_VISIBILITY_KEY, JSON.stringify({ visible: state.visible, mode: logicalUiMode() })); }
    catch { /* browser storage unavailable */ }
  }
  function revealLiveExport() {
    if (!state.visible) {
      state.visible = true;
      render();
      applyStoredOrDefaultPosition();
    }
    rememberTabVisibility();
  }

  function logicalUiMode() {
    return UI ? UI.logicalMode(state) : (state.mode === 'maxi' ? (state.dev ? 'maxiDev' : 'maxiUser') : state.mode);
  }
  function uiStorageKey() { return UI ? UI.storageKey(logicalUiMode()) : logicalUiMode(); }
  function applyLogicalUiMode(mode) {
    if (UI) UI.applyLogicalMode(state, mode);
    else {
      if (mode === 'button') { state.mode = 'button'; state.dev = false; }
      else if (mode === 'mini') { state.mode = 'mini'; state.dev = false; }
      else if (mode === 'maxiUser') { state.mode = 'maxi'; state.dev = false; }
      else if (mode === 'maxiDev') { state.mode = 'maxi'; state.dev = true; }
    }
  }

  function structuredCloneSafe(value) { return JSON.parse(JSON.stringify(value)); }
  function now() { return Date.now(); }
  function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }
  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function norm(value) { return String(value ?? '').replace(/\s+/g, ' ').trim(); }
  function clamp(n, min, max, fallback) {
    const x = Number(n);
    if (!Number.isFinite(x)) return fallback;
    return Math.max(min, Math.min(max, Math.round(x)));
  }

  function storageGet(keys) {
    return new Promise((resolve) => {
      try { chrome.storage.local.get(keys, (data) => resolve(data || {})); } catch { resolve({}); }
    });
  }
  function storageSet(data) {
    return new Promise((resolve) => {
      try { chrome.storage.local.set(data, () => resolve()); } catch { resolve(); }
    });
  }

  async function loadState() {
    const data = await storageGet([STORAGE_KEY]);
    const saved = data && data[STORAGE_KEY] ? data[STORAGE_KEY] : null;
    const savedDefaultsRevision = saved?.defaultsRevision || 'legacy';
    if (saved) {
      state = Object.assign(structuredCloneSafe(DEFAULTS), saved);
      state.positions = state.positions && typeof state.positions === 'object' ? state.positions : {};
      state.sizes = state.sizes && typeof state.sizes === 'object' ? state.sizes : {};
    }
    state.sizes = state.sizes && typeof state.sizes === 'object' ? state.sizes : {};
    state.messages = clamp(state.messages, 1, 9999, DEFAULTS.messages);
    state.chatsPerZip = clamp(state.chatsPerZip, 1, 9999, DEFAULTS.chatsPerZip);
    state.timeout = clamp(state.timeout, 1, 9999, DEFAULTS.timeout);
    if (!['button', 'mini', 'maxi'].includes(state.mode)) state.mode = 'mini';
    if (!['full', 'start', 'end'].includes(state.exportMode)) state.exportMode = 'full';
    if (typeof state.projectFullUi !== 'boolean') state.projectFullUi = false;
    if (typeof state.allFullUi !== 'boolean') state.allFullUi = false;
    if (typeof state.projectSourcesUi !== 'boolean') state.projectSourcesUi = false;
    if (typeof state.exportUploadedFiles !== 'boolean') state.exportUploadedFiles = true;
    if (typeof state.exportDownloadedFiles !== 'boolean') state.exportDownloadedFiles = false;
    if (typeof state.copyMarkdownToClipboard !== 'boolean') state.copyMarkdownToClipboard = true;
    if (typeof state.alwaysVisible !== 'boolean') state.alwaysVisible = false;
    // Legacy null/invalid ratios let the User pane consume almost all available space.
    // Supply the host default to Generic UI; retain every valid user-selected ratio.
    if (typeof state.developerSplit !== 'number' || !Number.isFinite(state.developerSplit) || state.developerSplit < 0 || state.developerSplit > 1) {
      state.developerSplit = DEFAULTS.developerSplit;
    }

    // v5.0.18: make the old default Maxi width slightly narrower without
    // overriding a genuinely custom user-resized width.
    const oldMaxiWidth = Number(state.sizes?.maxi?.width || 0);
    if (oldMaxiWidth === 286 || oldMaxiWidth === 326) {
      state.sizes.maxi.width = 274;
    }

    // v4.0.3 default migration: Mini/Maxi default to Full Export + Save As Yes.
    // Existing browser storage from older versions could otherwise keep END/No forever.
    if (savedDefaultsRevision !== DEFAULTS_REVISION) {
      state.exportMode = 'full';
      state.projectFullUi = false;
      state.allFullUi = false;
      state.projectSourcesUi = false;
      state.askSave = true;
      state.defaultsRevision = DEFAULTS_REVISION;
    }
  }

  async function saveState() { rememberTabVisibility(); await storageSet({ [STORAGE_KEY]: state }); }

  const BATCH_FOLDER_DB = 'cgx-export-batch-folder-v1';
  const BATCH_FOLDER_STORE = 'handles';
  const BATCH_FOLDER_KEY = 'active';

  function openBatchFolderDb() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('INDEXEDDB_UNAVAILABLE')); return; }
      const request = window.indexedDB.open(BATCH_FOLDER_DB, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(BATCH_FOLDER_STORE)) db.createObjectStore(BATCH_FOLDER_STORE);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('INDEXEDDB_OPEN_FAILED'));
    });
  }

  async function storeBatchFolderHandle(handle, stamp, kind) {
    if (!handle || !stamp) return;
    const db = await openBatchFolderDb();
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(BATCH_FOLDER_STORE, 'readwrite');
        tx.objectStore(BATCH_FOLDER_STORE).put({ handle, stamp: String(stamp), kind: String(kind || ''), savedAt: Date.now() }, BATCH_FOLDER_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('BATCH_FOLDER_STORE_FAILED'));
        tx.onabort = () => reject(tx.error || new Error('BATCH_FOLDER_STORE_ABORTED'));
      });
    } finally { db.close(); }
  }

  async function loadBatchFolderHandle(stamp) {
    if (!stamp) return null;
    const db = await openBatchFolderDb();
    try {
      const record = await new Promise((resolve, reject) => {
        const tx = db.transaction(BATCH_FOLDER_STORE, 'readonly');
        const req = tx.objectStore(BATCH_FOLDER_STORE).get(BATCH_FOLDER_KEY);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error || new Error('BATCH_FOLDER_LOAD_FAILED'));
      });
      if (!record?.handle || String(record.stamp || '') !== String(stamp)) return null;
      return record.handle;
    } finally { db.close(); }
  }

  async function clearBatchFolderHandle(stamp = '') {
    try {
      const db = await openBatchFolderDb();
      try {
        if (stamp) {
          const record = await new Promise((resolve, reject) => {
            const tx = db.transaction(BATCH_FOLDER_STORE, 'readonly');
            const req = tx.objectStore(BATCH_FOLDER_STORE).get(BATCH_FOLDER_KEY);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => reject(req.error || new Error('BATCH_FOLDER_LOAD_FAILED'));
          });
          if (record && String(record.stamp || '') !== String(stamp)) return;
        }
        await new Promise((resolve, reject) => {
          const tx = db.transaction(BATCH_FOLDER_STORE, 'readwrite');
          tx.objectStore(BATCH_FOLDER_STORE).delete(BATCH_FOLDER_KEY);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error || new Error('BATCH_FOLDER_CLEAR_FAILED'));
          tx.onabort = () => reject(tx.error || new Error('BATCH_FOLDER_CLEAR_ABORTED'));
        });
      } finally { db.close(); }
    } catch { /* best effort */ }
  }

  async function prepareBatchFolderFromStartGesture(forceAskSave = false, forceChat = false) {
    // p18: Project/ALL ZIP filenames include the chat name (or first-to-last chat names for multi-chat batches).
    // Every ZIP part is autosaved through chrome.downloads under the browser's
    // default Downloads directory. Current-chat exports keep their legacy flow.
    const batchedExport = !forceChat && (state.projectFullUi || state.allFullUi);
    if (batchedExport) {
      runtime.folderHandle = null;
      runtime.batchFolderPrepared = false;
      return true;
    }
    return true;
  }

  async function chooseBatchFolder(stamp, kind, askForLocation) {
    // p14: intentionally no picker for Project/ALL. The destination is a
    // relative path below the browser default Downloads folder.
    runtime.folderHandle = null;
    runtime.batchFolderPrepared = false;
    return null;
  }

  async function restoreBatchFolder(stamp) {
    // Kept as a compatibility no-op for older persisted jobs.
    runtime.folderHandle = null;
    return null;
  }

  function underscoreToken(value, fallback = 'Export') {
    return safeFilenameBase(value || fallback)
      .trim()
      .replace(/\s+/g, '_')
      .replace(/-+/g, '_')
      .replace(/_+/g, '_');
  }

  async function detectBrowserName() {
    try {
      if (navigator.brave && typeof navigator.brave.isBrave === 'function' && await navigator.brave.isBrave()) return 'Brave';
    } catch { /* ignore */ }
    const ua = String(navigator.userAgent || '');
    if (/Edg\//.test(ua)) return 'Edge';
    if (/OPR\//.test(ua)) return 'Opera';
    if (/Firefox\//.test(ua)) return 'Firefox';
    if (/Chrome\//.test(ua) || /Chromium\//.test(ua)) return 'Chrome';
    return 'Browser';
  }

  function batchDownloadFolder(kind, projectName = '', accountName = '', browserName = '') {
    const browserPart = underscoreToken(browserName || 'Browser', 'Browser');
    const accountPart = underscoreToken(accountName || 'ChatGPT Account', 'ChatGPT_Account');
    const leaf = kind === 'project'
      ? underscoreToken(projectName || 'Project', 'Project')
      : kind === 'chat-files' ? `Chat_Files/${underscoreToken(projectName || 'Chat', 'Chat')}`
      : 'ALL_Full_Chat';
    return `ChatGPT-Export/${browserPart}/${accountPart}/${leaf}`;
  }

  function bytesToBase64Chunk(bytes) {
    let binary = '';
    const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
    const step = 0x8000;
    for (let i = 0; i < view.length; i += step) {
      binary += String.fromCharCode(...view.subarray(i, Math.min(view.length, i + step)));
    }
    return btoa(binary);
  }

  async function saveBatchZipToDownloads(filename, bytes, kind, projectName = '', accountName = '', browserName = '', options = {}) {
    const folder = batchDownloadFolder(kind, projectName, accountName, browserName);
    const askSave = options.askSave === undefined ? Boolean(state.askSave) : Boolean(options.askSave);
    const check = typeof options.check === 'function' ? options.check : () => {};
    const relativePath = askSave ? filename : `${folder}/${filename}`;
    const transferId = `cgx-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
    const chunkSize = 1024 * 1024;
    const totalChunks = Math.max(1, Math.ceil(view.length / chunkSize));
    runtime.downloadTarget = askSave ? 'Save As dialog' : `Downloads/${folder}/`;

    try {
      check();
      const prep = await runtimeMessage({ type: 'CGX_PREPARE_OFFSCREEN_DOWNLOAD' });
      if (!prep?.ok) throw new Error(prep?.error || 'OFFSCREEN_PREPARE_FAILED');

      let response = await runtimeMessage({
        target: 'offscreen',
        type: 'CGX_OFFSCREEN_ZIP_BEGIN',
        transferId,
        relativePath,
        totalBytes: view.length,
        totalChunks
      });
      if (!response?.ok) throw new Error(response?.error || 'OFFSCREEN_BEGIN_FAILED');

      for (let index = 0; index < totalChunks; index += 1) {
        check();
        const start = index * chunkSize;
        const end = Math.min(view.length, start + chunkSize);
        const base64 = bytesToBase64Chunk(view.subarray(start, end));
        response = await runtimeMessage({
          target: 'offscreen',
          type: 'CGX_OFFSCREEN_ZIP_CHUNK',
          transferId,
          index,
          base64
        });
        if (!response?.ok) throw new Error(response?.error || `OFFSCREEN_CHUNK_${index}_FAILED`);
      }

      check();
      const committed = await runtimeMessage({
        target: 'offscreen',
        type: 'CGX_OFFSCREEN_ZIP_COMMIT',
        transferId
      });
      if (!committed?.ok || !committed.url) throw new Error(committed?.error || 'OFFSCREEN_COMMIT_FAILED');

      check();
      if (options.cancelable) runtime.filesOnlyTransferId = transferId;
      const saved = await runtimeMessage({
        type: 'CGX_DOWNLOAD_BATCH_ZIP',
        url: committed.url,
        filename,
        relativePath,
        saveAs: askSave,
        transferId,
        ...(options.cancelable ? { filesOnly: true } : {})
      });
      if (!saved?.ok) throw new Error(saved?.error || 'BATCH_DOWNLOAD_FAILED');
      log(`batch save complete mode=${askSave ? 'save-as' : 'autosave'} ${relativePath}${saved.downloadId ? ` downloadId=${saved.downloadId}` : ''}`);
      return saved;
    } catch (error) {
      try {
        await runtimeMessage({ target: 'offscreen', type: 'CGX_OFFSCREEN_ZIP_ABORT', transferId });
      } catch { /* best effort */ }
      throw error;
    } finally {
      if (runtime.filesOnlyTransferId === transferId) runtime.filesOnlyTransferId = '';
    }
  }

  function setStatus(text) {
    const status = String(text || '');
    runtime.status = runtime.stop && runtime.liveBatch && !/^(Stopped|Error:|Saved:|Stopping)/.test(status)
      ? 'Stopping…' : runtime.batchContext && !/^(Project |ALL |Stopped|Stopping|Error:|Saved:)/.test(status)
      ? `${runtime.batchContext}: ${status}` : status;
    render();
  }

  function log(text) {
    runtime.logs.push(`${new Date().toLocaleTimeString()} ${text}`);
    if (runtime.logs.length > 120) runtime.logs.splice(0, runtime.logs.length - 120);
  }

  function createMetrics() {
    return {
      exportStartedAt: 'n/a',
      exportMode: 'n/a',
      scrollElement: 'n/a',
      crawlScrollElement: 'n/a',
      topLoadIterations: 0,
      crawlSteps: 0,
      expandPasses: 0,
      showMoreRounds: 0,
      showMoreClicked: 0,
      expandErrors: 0,
      collectErrors: 0,
      domArticleTurns: 0,
      domRoleNodes: 0,
      domGenericMessageNodes: 0,
      containersSeen: 0,
      messagesCollected: 0,
      messagesAfterRange: 0,
      markdownChars: 0,
      filename: 'n/a',
      loopBreakReason: 'n/a',
      projectName: 'n/a',
      projectChatsDiscovered: 0,
      projectChatsCompleted: 0,
      projectChatsFailed: 0,
      projectTotalMessages: 0,
      projectUserMessages: 0,
      projectAgentMessages: 0,
      projectAttachmentsFound: 0,
      projectAttachmentsDownloaded: 0,
      projectAttachmentsFailed: 0,
      projectDownloadsFound: 0,
      projectDownloadsDownloaded: 0,
      projectDownloadsFailed: 0,
      projectZipBytes: 0,
      projectZipFilename: 'n/a'
    };
  }

  function resetMetrics(exportMode = state.exportMode) {
    runtime.metrics = createMetrics();
    runtime.metrics.exportStartedAt = new Date().toLocaleTimeString();
    runtime.metrics.exportMode = exportMode;
  }

  function indexLogLine() {
    const m = runtime.metrics || createMetrics();
    return `index showMoreClicked=${m.showMoreClicked} showMoreRounds=${m.showMoreRounds} expandErrors=${m.expandErrors} collectErrors=${m.collectErrors} containersSeen=${m.containersSeen} messagesCollected=${m.messagesCollected} messagesAfterRange=${m.messagesAfterRange} markdownChars=${m.markdownChars} loopBreakReason=${m.loopBreakReason}`;
  }

  function alwaysVisibleButton() { return UI.visibilityButton(state, logicalUiMode()); }
  function navControls() { return UI.navControls(logicalUiMode()); }
  function displayVersion() { return chrome.runtime.getManifest?.().version || VERSION; }
  function header() { return UI.header(state, { name: 'ChatGPT Export', version: displayVersion() }); }

  function rangeButton(mode, label) {
    return `<button class="cgx-range ${!state.projectFullUi && !state.allFullUi && !state.projectSourcesUi && state.exportMode === mode ? 'selected' : ''}" data-range="${mode}">${esc(label)}</button>`;
  }

  function allFullUiButton(label, mini = false) {
    return `<button class="cgx-range ${mini ? 'cgx-mini-project ' : ''}${state.allFullUi ? 'selected' : ''}" data-all-ui="true">${esc(label)}</button>`;
  }

  function projectUiButton(label, mini = false) {
    return `<button class="cgx-range ${mini ? 'cgx-mini-project ' : ''}${state.projectFullUi ? 'selected' : ''}" data-project-ui="true">${esc(label)}</button>`;
  }

  function projectSourcesUiButton(label) {
    return `<button class="cgx-range ${state.projectSourcesUi ? 'selected' : ''}" data-project-sources-ui="true">${esc(label)}</button>`;
  }

  function fileExportToggleButton(kind, label, mini = false) {
    const enabled = kind === 'uploaded' ? state.exportUploadedFiles : state.exportDownloadedFiles;
    return `<button class="cgx-range ${mini ? 'cgx-mini-project ' : ''}${enabled ? 'selected' : ''}" data-file-export-toggle="${kind}">${esc(label)}</button>`;
  }

  function isCurrentFullChatSelected() {
    return state.exportMode === 'full' && !state.projectFullUi && !state.allFullUi && !state.projectSourcesUi;
  }

  function copyMarkdownToggle(mini = false) {
    if (!isCurrentFullChatSelected()) return '';
    return `<button type="button" class="cgx-range ${mini ? 'cgx-mini-project ' : ''}${state.copyMarkdownToClipboard ? 'selected' : ''}" data-copy-markdown="true" aria-pressed="${state.copyMarkdownToClipboard}" title="Save the ZIP and copy the current chat Markdown to the clipboard">Copy MD to Clipboard: ${state.copyMarkdownToClipboard ? 'ON' : 'OFF'}</button>`;
  }

  function standaloneFileButtons(mini = false) {
    const actions = [
      ['project', 'uploaded', 'Export All Uploaded Files — Project', 'PROJ ALL UPLOADS'],
      ['project', 'downloaded', 'Export All Downloaded Files — Project', 'PROJ ALL DOWNLOADS'],
      ['chat', 'uploaded', 'Export All Uploaded Files — Chat', 'CHAT ALL UPLOADS'],
      ['chat', 'downloaded', 'Export All Downloaded Files — Chat', 'CHAT ALL DOWNLOADS']
    ];
    // The operation resolves its scope again at click time (SPA navigation).
    return actions.map(([scope, kind, title, compact]) =>
      `<button type="button" class="cgx-range ${mini ? 'cgx-mini-project ' : ''}cgx-files-only" data-files-only-scope="${scope}" data-files-only-kind="${kind}" title="${esc(title)}" ${runtime.exporting ? 'disabled' : ''}>${esc(mini ? compact : title)}</button>`
    ).join('');
  }

  function rangeBlock() {
    return `
      <div class="cgx-section">Export Parameters</div>
      <div class="cgx-ranges">
        ${allFullUiButton('Export ALL Full Chat')}
        ${projectUiButton('Export Full Project')}
        ${fileExportToggleButton('uploaded', 'Export Uploaded Files')}
        ${fileExportToggleButton('downloaded', 'Export Downloaded Files')}
        ${rangeButton('full', 'Export Full Chat')}
        ${rangeButton('start', 'Export From Start')}
        ${rangeButton('end', 'Export From End')}
        ${currentProjectId() ? projectSourcesUiButton('Export all sources from this project') : ''}
      </div>
      <div class="cgx-section">Files only</div>
      <div class="cgx-ranges">${standaloneFileButtons()}</div>`;
  }

  function messageNumberBlock(label = 'Number of messages to export') {
    return `
      <div class="cgx-number-block">
        <div class="cgx-label full">${esc(label)}</div>
        <div class="cgx-number-controls">
          <button class="cgx-step" data-step="messages" data-delta="-1">−</button>
          <input class="cgx-input small" type="number" data-number="messages" value="${esc(state.messages)}">
          <button class="cgx-step" data-step="messages" data-delta="1">+</button>
        </div>
      </div>`;
  }

  function chatsPerZipBlock() {
    return `
      <div class="cgx-number-block">
        <div class="cgx-label full">Number of chats to export per ZIP</div>
        <div class="cgx-number-controls">
          <button class="cgx-step" data-step="chatsPerZip" data-delta="-1">−</button>
          <input class="cgx-input small" type="number" data-number="chatsPerZip" value="${esc(state.chatsPerZip)}">
          <button class="cgx-step" data-step="chatsPerZip" data-delta="1">+</button>
        </div>
      </div>`;
  }

  function timeoutBlock() {
    return `
      <div class="cgx-number-block">
        <div class="cgx-label full">Developer timeout in seconds</div>
        <div class="cgx-number-controls">
          <button class="cgx-step" data-step="timeout" data-delta="-10">−</button>
          <input class="cgx-input timeout" type="number" data-number="timeout" value="${esc(state.timeout)}">
          <span class="cgx-unit">s</span>
          <button class="cgx-step" data-step="timeout" data-delta="10">+</button>
        </div>
      </div>`;
  }

  function yesNoRow(label, key) {
    return `
      <div class="cgx-row yesno">
        <span class="cgx-label">${esc(label)}</span>
        <button class="cgx-choice ${!state[key] ? 'selected no' : ''}" data-bool="${key}" data-value="false">No</button>
        <button class="cgx-choice ${state[key] ? 'selected yes' : ''}" data-bool="${key}" data-value="true">Yes</button>
      </div>`;
  }

  function locationRow() {
    return `${yesNoRow('Set your own location', 'askSave')}`;
  }

  function statusLine() {
    return `<div class="cgx-status-line"><span>Status:</span><strong title="${esc(runtime.status)}">${esc(runtime.status)}</strong></div>`;
  }

  function devPanel() {
    if (!state.dev) return '';
    const folder = runtime.downloadTarget || (runtime.folderHandle ? runtime.folderHandle.name : 'not set');
    return `
      <div class="cgx-dev-box">
        ${UI.developerHeader()}
        ${timeoutBlock()}
        ${UI.targetFolder(folder)}
        <pre class="cgx-logs">${esc([
          `mode=${state.mode}`,
          `exportMode=${state.exportMode}`,
          `projectFullUi=${state.projectFullUi}`,
          `allFullUi=${state.allFullUi}`,
          `projectSourcesUi=${state.projectSourcesUi}`,
          `exportUploadedFiles=${state.exportUploadedFiles}`,
          `exportDownloadedFiles=${state.exportDownloadedFiles}`,
          `visible=${state.visible}`,
          `exporting=${runtime.exporting}`,
          `setOwnLocation=${state.askSave}`,
          `chatsPerZip=${state.chatsPerZip}`,
          `timeout=${state.timeout}s`,
          `folder=${folder}`,
          '',
          'EXPORT INDEX',
          `index.startedAt=${runtime.metrics.exportStartedAt}`,
          `index.exportMode=${runtime.metrics.exportMode}`,
          `index.scrollElement=${runtime.metrics.scrollElement}`,
          `index.crawlScrollElement=${runtime.metrics.crawlScrollElement}`,
          `index.topLoadIterations=${runtime.metrics.topLoadIterations}`,
          `index.crawlSteps=${runtime.metrics.crawlSteps}`,
          `index.expandPasses=${runtime.metrics.expandPasses}`,
          `index.showMoreRounds=${runtime.metrics.showMoreRounds}`,
          `index.showMoreClicked=${runtime.metrics.showMoreClicked}`,
          `index.expandErrors=${runtime.metrics.expandErrors}`,
          `index.collectErrors=${runtime.metrics.collectErrors}`,
          `index.domArticleTurns=${runtime.metrics.domArticleTurns}`,
          `index.domRoleNodes=${runtime.metrics.domRoleNodes}`,
          `index.domGenericMessageNodes=${runtime.metrics.domGenericMessageNodes}`,
          `index.containersSeen=${runtime.metrics.containersSeen}`,
          `index.messagesCollected=${runtime.metrics.messagesCollected}`,
          `index.messagesAfterRange=${runtime.metrics.messagesAfterRange}`,
          `index.markdownChars=${runtime.metrics.markdownChars}`,
          `index.loopBreakReason=${runtime.metrics.loopBreakReason}`,
          `index.filename=${runtime.metrics.filename}`,
          `project.name=${runtime.metrics.projectName}`,
          `project.chatsDiscovered=${runtime.metrics.projectChatsDiscovered}`,
          `project.chatsCompleted=${runtime.metrics.projectChatsCompleted}`,
          `project.chatsFailed=${runtime.metrics.projectChatsFailed}`,
          `project.totalMessages=${runtime.metrics.projectTotalMessages}`,
          `project.userMessages=${runtime.metrics.projectUserMessages}`,
          `project.agentMessages=${runtime.metrics.projectAgentMessages}`,
          `project.attachmentsFound=${runtime.metrics.projectAttachmentsFound}`,
          `project.attachmentsDownloaded=${runtime.metrics.projectAttachmentsDownloaded}`,
          `project.attachmentsFailed=${runtime.metrics.projectAttachmentsFailed}`,
          `project.downloadsFound=${runtime.metrics.projectDownloadsFound}`,
          `project.downloadsDownloaded=${runtime.metrics.projectDownloadsDownloaded}`,
          `project.downloadsFailed=${runtime.metrics.projectDownloadsFailed}`,
          `project.zipBytes=${runtime.metrics.projectZipBytes}`,
          `project.zipFilename=${runtime.metrics.projectZipFilename}`,
          '',
          ...runtime.logs.slice(-35)
        ].join('\n'))}</pre>
      </div>`;
  }

  function resizeHandles() { return UI.resizeHandles(); }

  function renderMaxi() {
    const userContent = `
      ${statusLine()}
      ${rangeBlock()}
      ${messageNumberBlock()}
      ${chatsPerZipBlock()}
      ${locationRow()}
      ${copyMarkdownToggle()}
      <div class="cgx-actions">
        <button class="cgx-export" data-action="export">Start Export</button>
        <button class="cgx-stop" data-action="stop" ${runtime.exporting ? '' : 'disabled'}>Stop Export</button>
      </div>
      ${UI.supportButton('maxi')}`;
    return UI.maxiLayout(header(), userContent, devPanel(), state.dev, state.developerSplit);
  }

  function renderMini() {
    return `
      <div class="cgx-mini-wrap" data-drag="true">
        <div class="cgx-mini-top">
          <span class="cgx-mini-title">Export</span>
          ${alwaysVisibleButton()}
        </div>
        <div class="noxoz-ui-mini-nav">${navControls()}
        </div>
        <button class="cgx-mini-main" data-action="export">${runtime.exporting ? 'Stop Export' : 'Start Export'}</button>
        <div class="cgx-mini-range">
          ${allFullUiButton('ALL FULL', true)}
          ${rangeButton('full', 'FULL')}
          ${rangeButton('start', 'START')}
          ${rangeButton('end', 'END')}
        </div>
        ${projectUiButton('PROJECT', true)}
        ${fileExportToggleButton('uploaded', 'UPLOAD FILES', true)}
        ${fileExportToggleButton('downloaded', 'DOWNLOAD FILES', true)}
        ${standaloneFileButtons(true)}
        ${copyMarkdownToggle(true)}
        <div class="cgx-mini-msg-row">
          <span class="cgx-mini-label">#MSG</span>
          <button class="cgx-step" data-step="messages" data-delta="-1">−</button>
          <input class="cgx-input mini-input" type="number" data-number="messages" value="${esc(state.messages)}">
          <button class="cgx-step" data-step="messages" data-delta="1">+</button>
        </div>
        <div class="cgx-mini-msg-row">
          <span class="cgx-mini-label">#inZip</span>
          <button class="cgx-step" data-step="chatsPerZip" data-delta="-1">−</button>
          <input class="cgx-input mini-input" type="number" data-number="chatsPerZip" value="${esc(state.chatsPerZip)}">
          <button class="cgx-step" data-step="chatsPerZip" data-delta="1">+</button>
        </div>
        <div class="cgx-mini-loc-row">
          <span class="cgx-mini-label">LOC</span>
          <button class="cgx-choice ${!state.askSave ? 'selected no' : ''}" data-bool="askSave" data-value="false">No</button>
          <button class="cgx-choice ${state.askSave ? 'selected yes' : ''}" data-bool="askSave" data-value="true">Yes</button>
        </div>
        <div class="cgx-status mini" title="${esc(runtime.status)}">${esc(runtime.status)}</div>
        ${UI.miniFooter(displayVersion())}
        ${UI.supportButton('mini')}
      </div>`;
  }

  function renderButton() {
    return `
      <div class="cgx-button-shell" data-drag="true">
        <button class="cgx-button-exp ${runtime.exporting ? 'running' : ''}" data-action="button-export" title="Export / Stop">EXP</button>
        <div class="noxoz-ui-nav-stack">${alwaysVisibleButton()}<button class="cgx-head-btn noxoz-ui-arrow" data-action="mode-up" title="Mini display">&gt;</button></div>
      </div>`;
  }

  function render() {
    if (!widget) return;
    const scroll = UI.captureScroll(widget);
    widget.className = `cgx-mode-${state.mode} ${state.dev ? 'cgx-dev' : ''} ${runtime.exporting ? 'cgx-exporting' : ''}`;
    widget.dataset.cgxBatchExport = (!runtime.exporting && (state.projectFullUi || state.allFullUi)) ? '1' : '0';
    widget.dataset.cgxExporting = runtime.exporting ? '1' : '0';
    widget.dataset.cgxAutosave = VERSION;
    widget.style.display = state.visible ? '' : 'none';
    if (!state.visible) return;
    applyModeSize();
    if (state.mode === 'button') widget.innerHTML = renderButton();
    else if (state.mode === 'maxi') widget.innerHTML = renderMaxi();
    else widget.innerHTML = `<div class="noxoz-ui-mini-scroll">${renderMini()}</div>${resizeHandles()}`;
    UI.restoreScroll(widget, scroll);
    bindEvents();
  }

  function bindEvents() {
    widget.querySelectorAll('button, input').forEach((el) => {
      el.addEventListener('pointerdown', (e) => e.stopPropagation());
    });

    widget.querySelectorAll('[data-mode]').forEach((el) => el.addEventListener('click', async (e) => {
      e.preventDefault(); e.stopPropagation();
      await setMode(el.dataset.mode);
    }));

    widget.querySelectorAll('[data-action]').forEach((el) => el.addEventListener('click', async (e) => {
      e.preventDefault(); e.stopPropagation();
      const action = el.dataset.action;
      if (action === 'button-export') return buttonSingleClick();
      if (action === 'toggle-av') { UI.toggleVisibilityPreference(state); await saveState(); render(); return; }
      if (action === 'toggle-dev') { await setLogicalMode(state.dev ? 'maxiUser' : 'maxiDev'); }
      if (action === 'mode-down') await modeDown();
      if (action === 'mode-up') await modeUp();
      if (action === 'export') {
        await exportOrStop(false);
      }
      if (action === 'stop') requestStop();
      if (action === 'reload') reloadExt();
      if (action === 'pick-folder') await pickFolder();
      if (action === 'clear-folder') { runtime.folderHandle = null; await clearBatchFolderHandle(); setStatus('Target cleared'); render(); }
      if (action === 'clear-log') clearDevLog();
      if (action === 'copy-log') await copyDevLog();
      if (action === 'export-log') exportDevLog();
    }));


    widget.querySelectorAll('[data-all-ui]').forEach((el) => el.addEventListener('click', async (e) => {
      e.preventDefault(); e.stopPropagation();
      state.allFullUi = !state.allFullUi;
      if (state.allFullUi) { state.projectFullUi = false; state.projectSourcesUi = false; }
      await saveState(); render();
    }));

    widget.querySelectorAll('[data-project-ui]').forEach((el) => el.addEventListener('click', async (e) => {
      e.preventDefault(); e.stopPropagation();
      state.projectFullUi = !state.projectFullUi;
      if (state.projectFullUi) { state.allFullUi = false; state.projectSourcesUi = false; }
      await saveState(); render();
    }));

    widget.querySelectorAll('[data-project-sources-ui]').forEach((el) => el.addEventListener('click', async (e) => {
      e.preventDefault(); e.stopPropagation();
      state.projectSourcesUi = !state.projectSourcesUi;
      if (state.projectSourcesUi) {
        state.projectFullUi = false;
        state.allFullUi = false;
      }
      await saveState(); render();
    }));

    widget.querySelectorAll('[data-files-only-scope]').forEach((el) => el.addEventListener('click', async (e) => {
      e.preventDefault(); e.stopPropagation();
      await startStandaloneFileExport(el.dataset.filesOnlyScope, el.dataset.filesOnlyKind);
    }));

    widget.querySelectorAll('[data-file-export-toggle]').forEach((el) => el.addEventListener('click', async (e) => {
      e.preventDefault(); e.stopPropagation();
      const kind = el.dataset.fileExportToggle;
      if (kind === 'uploaded') state.exportUploadedFiles = !state.exportUploadedFiles;
      if (kind === 'downloaded') state.exportDownloadedFiles = !state.exportDownloadedFiles;
      await saveState(); render();
    }));

    widget.querySelectorAll('[data-copy-markdown]').forEach((el) => el.addEventListener('click', async (e) => {
      e.preventDefault(); e.stopPropagation();
      if (!isCurrentFullChatSelected()) return;
      state.copyMarkdownToClipboard = !state.copyMarkdownToClipboard;
      await saveState(); render();
    }));

    widget.querySelectorAll('[data-range]').forEach((el) => el.addEventListener('click', async (e) => {
      e.preventDefault(); e.stopPropagation();
      state.projectFullUi = false;
      state.allFullUi = false;
      state.projectSourcesUi = false;
      state.exportMode = el.dataset.range;
      await saveState(); render();
    }));

    widget.querySelectorAll('[data-bool]').forEach((el) => el.addEventListener('click', async (e) => {
      e.preventDefault(); e.stopPropagation();
      state[el.dataset.bool] = el.dataset.value === 'true';
      await saveState(); render();
    }));

    widget.querySelectorAll('[data-number]').forEach((el) => el.addEventListener('change', async () => {
      commitNumber(el.dataset.number, el.value);
      await saveState(); render();
    }));

    widget.querySelectorAll('[data-step]').forEach((el) => {
      const run = async () => { stepNumber(el.dataset.step, Number(el.dataset.delta) || 0); await saveState(); render(); };
      el.addEventListener('click', run);
      el.addEventListener('pointerdown', () => {
        clearRepeat();
        repeatTimer = setTimeout(() => { repeatInterval = setInterval(run, 80); }, 350);
      });
    });
  }

  function buttonSingleClick() {
    if (buttonClickTimer) clearTimeout(buttonClickTimer);
    buttonClickTimer = setTimeout(() => {
      buttonClickTimer = null;
      exportOrStop(true, true, true);
    }, 220);
  }

  async function exportOrStop(forceFull = false, forceAskSave = false, forceChat = false) {
    if (runtime.exporting) {
      requestStop();
      return;
    }
    // p18: Project/ALL start immediately; chrome.downloads decides autosave vs Save As from state.askSave.
    const canStart = await prepareBatchFolderFromStartGesture(forceAskSave, forceChat);
    if (!canStart) return;
    await startExport(forceFull, forceAskSave, forceChat);
  }

  function clearRepeat() {
    if (repeatTimer) clearTimeout(repeatTimer);
    if (repeatInterval) clearInterval(repeatInterval);
    repeatTimer = null; repeatInterval = null;
  }
  document.addEventListener('pointerup', clearRepeat, true);
  document.addEventListener('pointercancel', clearRepeat, true);

  function commitNumber(key, value) {
    if (key === 'messages') state.messages = clamp(value, 1, 9999, 25);
    if (key === 'chatsPerZip') state.chatsPerZip = clamp(value, 1, 9999, 50);
    if (key === 'timeout') state.timeout = clamp(value, 1, 9999, 600);
  }
  function stepNumber(key, delta) { commitNumber(key, Number(state[key]) + delta); }

  async function setLogicalMode(mode) {
    const valid = ['button', 'mini', 'maxiUser', 'maxiDev'];
    if (!valid.includes(mode)) return;
    saveCurrentPosition();
    saveCurrentSize();
    applyLogicalUiMode(mode);
    state.visible = true;
    await saveState();
    render();
    applyModeSize();
    applyStoredOrDefaultPosition();
    await saveState();
  }

  async function setMode(mode) {
    if (mode === 'maxi') return setLogicalMode('maxiUser');
    if (mode === 'button' || mode === 'mini') return setLogicalMode(mode);
  }

  async function modeDown() {
    const current = logicalUiMode();
    const target = UI ? UI.previous(current) : null;
    if (target) return setLogicalMode(target);
  }
  async function modeUp() {
    const current = logicalUiMode();
    const target = UI ? UI.next(current) : null;
    if (target) return setLogicalMode(target);
  }

  function saveCurrentPosition() {
    if (!widget || !state.visible) return;
    const r = widget.getBoundingClientRect();
    state.positions[uiStorageKey()] = { left: Math.round(r.left), top: Math.round(r.top) };
  }

  function defaultPosition() {
    const w = widget?.offsetWidth || 240;
    const h = widget?.offsetHeight || 140;
    if (UI) return UI.defaultPosition(w, h, window.innerWidth, window.innerHeight);
    return { left: 8, top: Math.max(8, window.innerHeight - h - 8) };
  }

  function applyPosition(pos) {
    if (!widget || !pos) return;
    const w = widget.offsetWidth || 240;
    const h = widget.offsetHeight || 140;
    const p = UI ? UI.clampPosition(pos, w, h, window.innerWidth, window.innerHeight) : pos;
    const left = Math.round(Number(p.left) || 8);
    const top = Math.round(Number(p.top) || 8);
    widget.style.left = `${left}px`;
    widget.style.top = `${top}px`;
    widget.style.right = 'auto';
    widget.style.bottom = 'auto';
    state.positions[uiStorageKey()] = { left, top };
  }

  function applyStoredOrDefaultPosition() {
    const key = uiStorageKey();
    applyPosition(state.positions[key] || defaultPosition());
  }

  function clampWidgetSize(size) { return UI.clampSize(logicalUiMode(), size, window.innerWidth, window.innerHeight); }

  function applyModeSize() {
    if (!widget) return;
    const logical = logicalUiMode();
    if (logical === 'button') {
      widget.style.width = '';
      widget.style.height = '';
      return;
    }
    const key = uiStorageKey();
    let size = state.sizes?.[key] ? clampWidgetSize(state.sizes[key]) : null;
    if (!size && logical !== 'mini' && UI) size = UI.defaultSize(logical, window.innerWidth, window.innerHeight);
    if (size) {
      widget.style.width = `${size.width}px`;
      widget.style.height = `${size.height}px`;
    } else if (logical === 'mini') {
      // Preserve the established MINI default until the user resizes it.
      widget.style.width = '';
      widget.style.height = '';
    }
  }

  function saveCurrentSize() {
    const logical = logicalUiMode();
    if (!widget || logical === 'button' || !state.visible) return;
    const r = widget.getBoundingClientRect();
    const size = clampWidgetSize({ width: r.width, height: r.height });
    state.sizes[uiStorageKey()] = { width: size.width, height: size.height };
  }

  function applyResizeBox(left, top, width, height) {
    if (!widget) return;
    const safe = 8;
    const size = clampWidgetSize({ width, height });
    width = size.width;
    height = size.height;
    left = Math.max(safe, Math.min(Math.round(left), window.innerWidth - width - safe));
    top = Math.max(safe, Math.min(Math.round(top), window.innerHeight - height - safe));
    widget.style.left = `${left}px`;
    widget.style.top = `${top}px`;
    widget.style.right = 'auto';
    widget.style.bottom = 'auto';
    widget.style.width = `${width}px`;
    widget.style.height = `${height}px`;
    const key = uiStorageKey();
    state.positions[key] = { left: Math.round(left), top: Math.round(top) };
    state.sizes[key] = { width: Math.round(width), height: Math.round(height) };
  }

  function requestStop() {
    if (!runtime.exporting) return;
    runtime.stop = true;
    try {
      if (runtime.filesOnlyActive) {
        if (runtime.filesOnlyTransferId) chrome.runtime.sendMessage({ type: 'CGX_CANCEL_FILES_ONLY_DOWNLOAD', transferId: runtime.filesOnlyTransferId });
      } else chrome.runtime.sendMessage({ type: 'CGX_CANCEL_LIVE_PROJECT_EXPORT' });
    } catch { /* ignored */ }
    setStatus('Stopping…');
  }

  function guard(started) {
    if (runtime.stop) throw new Error('STOPPED_BY_USER');
    if (Date.now() - started > state.timeout * 1000) throw new Error('TIMEOUT');
  }

  async function startExport(forceFull = false, forceAskSave = false, forceChat = false) {
    if (runtime.exporting) return;
    if (state.projectSourcesUi && !forceChat) {
      await exportAllProjectSources();
      return;
    }
    if (state.allFullUi && !forceChat) {
      await startAllChatExport(true);
      return;
    }
    if (state.projectFullUi && !forceChat) {
      await startProjectExport(true);
      return;
    }
    runtime.exporting = true;
    runtime.stop = false;
    const effectiveExportMode = forceFull ? 'full' : state.exportMode;
    const effectiveAskSave = forceAskSave ? true : state.askSave;
    const copyMarkdown = effectiveExportMode === 'full' && state.copyMarkdownToClipboard === true;
    resetMetrics(effectiveExportMode);
    runtime.clickedExpandKeys = new Set();
    log(`index start exportMode=${effectiveExportMode}${forceAskSave ? ' savePicker=forced' : ''}`);
    await saveState();
    setStatus('Preparing…');
    const started = Date.now();
    let saveHandle = null;
    try {
      const identity = getExportIdentity();
      const title = identity.displayTitle;
      const markdownFilename = makeFilename(identity);
      const fullChatZipFilename = markdownFilenameToZipFilename(markdownFilename);
      const outputFilename = effectiveExportMode === 'full' ? fullChatZipFilename : markdownFilename;
      runtime.metrics.filename = outputFilename;
      log(`identity project=${identity.projectName || 'n/a'} chat=${identity.chatTitle || 'n/a'} inProject=${identity.inProject ? 'yes' : 'no'}`);

      if (!runtime.folderHandle && effectiveAskSave) {
        if (typeof window.showSaveFilePicker === 'function') {
          setStatus('Choose save location…');
          if (effectiveExportMode === 'full') {
            saveHandle = await window.showSaveFilePicker({
              suggestedName: fullChatZipFilename,
              types: [{ description: 'ZIP archive', accept: { 'application/zip': ['.zip'] } }]
            });
          } else {
            saveHandle = await window.showSaveFilePicker({
              suggestedName: markdownFilename,
              types: [{ description: 'Markdown', accept: { 'text/markdown': ['.md'] } }]
            });
          }
        } else {
          log('save picker unsupported; fallback to browser download');
          setStatus('Save picker unsupported; using Downloads…');
          await sleep(350);
        }
      }

      setStatus('Exporting…');
      let messages = await collectConversationForExport(started, effectiveExportMode);
      if (effectiveExportMode === 'start') messages = messages.slice(0, state.messages);
      if (effectiveExportMode === 'end') messages = messages.slice(Math.max(0, messages.length - state.messages));
      runtime.metrics.messagesAfterRange = messages.length;
      if (!messages.length) throw new Error('NO_MESSAGES');
      if (state.exportUploadedFiles) await mergeConversationApiUploadsIntoMessages(messages);
      if (state.exportDownloadedFiles) await mergeConversationApiDownloadsIntoMessages(messages);
      const markdown = buildMarkdown(title, messages);
      runtime.metrics.markdownChars = markdown.length;
      log(indexLogLine());
      log(`exported messages=${messages.length} chars=${markdown.length}`);
      guard(started);

      if (effectiveExportMode === 'full') {
        setStatus('Building chat ZIP…');
        const chatZip = await buildFullChatZip(markdownFilename, markdown, messages, started);
        runtime.metrics.filename = chatZip.zipFilename;
        await saveZip(chatZip.zipFilename, chatZip.zipBytes, saveHandle);
        setStatus(`Saved: ${chatZip.zipFilename}`);
        log(`saved ${chatZip.zipFilename}`);
        if (copyMarkdown) {
          try {
            await copyExportMarkdown(markdown);
            log('Markdown copied to clipboard');
            setStatus('Markdown copied to clipboard — ZIP saved');
          } catch (copyError) {
            log(`Markdown clipboard error ${copyError?.message || copyError}`);
            setStatus('ZIP saved — clipboard copy failed');
          }
        }
      } else {
        await saveMarkdown(markdownFilename, markdown, saveHandle);
        setStatus(`Saved: ${markdownFilename}`);
        log(`saved ${markdownFilename}`);
      }
    } catch (error) {
      if (String(error.message) === 'STOPPED_BY_USER') setStatus('Stopped');
      else if (String(error.message) === 'TIMEOUT') setStatus('Timeout');
      else if (String(error.name) === 'AbortError') setStatus('Save cancelled');
      else setStatus(`Error: ${error.message || error}`);
      log(`error ${error.message || error}`);
    } finally {
      runtime.exporting = false;
      runtime.stop = false;
      render();
    }
  }


  async function copyExportMarkdown(markdown) {
    // Export can take longer than transient user activation. clipboardWrite
    // allows the browser extension to write after the existing ZIP save step.
    let clipboardError;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(markdown);
        return;
      }
    } catch (error) {
      clipboardError = error;
    }
    // Compatibility fallback for Chromium clipboard implementations.
    const previousFocus = document.activeElement;
    const textArea = document.createElement('textarea');
    textArea.value = markdown;
    textArea.setAttribute('readonly', '');
    textArea.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;';
    document.documentElement.appendChild(textArea);
    try {
      textArea.focus({ preventScroll: true });
      textArea.select();
      if (!document.execCommand('copy')) throw clipboardError || new Error('CLIPBOARD_COPY_REJECTED');
    } finally {
      textArea.remove();
      try { previousFocus?.focus({ preventScroll: true }); } catch { /* best effort */ }
    }
  }

  // ChatGPT uses both /g/g-p-<id>-<slug>/c/<chat> and /g/g-p-<id>/project.
  // Compare the immutable project ID, without rewriting navigation URLs.
  function projectIdFromPath(path) {
    const match = String(path || '').match(/^\/g\/g-p-([a-f0-9]{32})(?=-|\/|$)/i);
    return match ? match[1].toLowerCase() : '';
  }

  function sameProjectPath(path, basePath) {
    const p = String(path || '').replace(/\/+$/, '');
    const base = String(basePath || '').replace(/\/+$/, '');
    if (!p || !base) return false;
    const id = projectIdFromPath(p);
    const baseId = projectIdFromPath(base);
    if (id || baseId) return Boolean(id && baseId && id === baseId);
    // Preserve the original matching behavior for legacy project routes.
    return p === base || p.startsWith(`${base}/`);
  }

  function projectChatMatchesBase(path, basePath) {
    const p = String(path || '').replace(/\/+$/, '');
    const base = String(basePath || '').replace(/\/+$/, '');
    return Boolean(base && p !== base && sameProjectPath(p, base) && /\/c\/[a-z0-9-]{10,}/i.test(p));
  }

  function sameProjectName(a, b) {
    const clean = (value) => norm(value)
      .replace(/^open\s+/i, '')
      .replace(/\s+project$/i, '')
      .replace(/^project\s*[-:]*\s*/i, '')
      .toLowerCase();
    const aa = clean(a);
    const bb = clean(b);
    return Boolean(aa && bb && aa === bb);
  }

  function projectScopedRoots(basePath, projectName) {
    const candidates = [];
    const projectElements = new Set();

    document.querySelectorAll('a[href], button, [role="button"], [data-testid], [aria-label], [title]').forEach((el) => {
      try {
        if (!el || el.closest?.(`#${WIDGET_ID}`)) return;
        const href = rawHref(el);
        const path = sameOriginPath(href);
        const text = candidateText(
          el.getAttribute?.('aria-label')
          || el.getAttribute?.('title')
          || el.getAttribute?.('data-title')
          || el.innerText
          || el.textContent
          || ''
        );
        const byPath = Boolean(looksLikeProjectPath(path) && sameProjectPath(path, basePath));
        const byName = Boolean(projectName && sameProjectName(text, projectName));
        if (byPath || byName) projectElements.add(el);
      } catch { /* ignored */ }
    });

    for (const el of projectElements) {
      let node = el;
      for (let depth = 0; node && depth < 7; depth += 1, node = node.parentElement) {
        try {
          if (node.closest?.(`#${WIDGET_ID}`)) continue;
          const chatLinks = Array.from(node.querySelectorAll?.('a[href*="/c/"]') || []);
          if (!chatLinks.length) continue;

          const projectLinks = Array.from(node.querySelectorAll?.('a[href*="/g/g-p-"], a[href*="/project/"], a[href*="/projects/"]') || [])
            .filter((a) => looksLikeProjectPath(sameOriginPath(rawHref(a))));

          // Prefer the smallest local group containing chats and the current project,
          // not the whole sidebar containing many different projects.
          const foreignProjects = projectLinks.filter((a) => {
            const p = sameOriginPath(rawHref(a));
            return basePath && p && !sameProjectPath(p, basePath);
          }).length;

          candidates.push({
            node,
            chatCount: chatLinks.length,
            foreignProjects,
            depth,
            score: (foreignProjects * 1000) + (chatLinks.length * 10) + depth
          });
        } catch { /* ignored */ }
      }
    }

    candidates.sort((a, b) => a.score - b.score);
    const roots = [];
    for (const item of candidates) {
      if (!roots.some((r) => r === item.node || r.contains?.(item.node) || item.node.contains?.(r))) {
        roots.push(item.node);
      }
      if (roots.length >= 4) break;
    }
    return roots;
  }

  function projectLinkBelongsToCurrentProject(a, path, basePath, projectName, scopedRoots) {
    if (projectChatMatchesBase(path, basePath)) return { ok: true, reason: 'project-path' };
    // An explicitly identified foreign project must never pass a name/scope match.
    const pathProjectId = projectIdFromPath(path);
    const baseProjectId = projectIdFromPath(basePath);
    if (pathProjectId && baseProjectId && pathProjectId !== baseProjectId) {
      return { ok: false, reason: 'outside-project' };
    }

    const rawLabel = norm([
      a.getAttribute?.('aria-label') || '',
      a.getAttribute?.('title') || '',
      a.getAttribute?.('data-title') || '',
      a.innerText || '',
      a.textContent || ''
    ].filter(Boolean).join(' '));
    const parsed = parseChatProjectLabel(rawLabel);
    if (parsed.project && sameProjectName(parsed.project, projectName)) {
      return { ok: true, reason: 'project-label', parsed };
    }

    if (scopedRoots.some((root) => root === a || root.contains?.(a))) {
      return { ok: true, reason: 'project-scope', parsed };
    }

    return { ok: false, reason: 'outside-project', parsed };
  }

  function normalizedProjectChatUrl(href, path, basePath, cid) {
    try {
      if (projectChatMatchesBase(path, basePath)) {
        return new URL(href, location.href).href.split('#')[0];
      }
      // ChatGPT may expose project chat links in the sidebar as /c/<id>.
      // Keep the project context explicitly when navigating them.
      if (basePath && cid) {
        return new URL(`${basePath}/c/${cid}`, location.origin).href;
      }
      return new URL(href, location.href).href.split('#')[0];
    } catch {
      return `${location.origin}${basePath}/c/${cid}`;
    }
  }

  function collectProjectChatLinks(basePath, projectName, out) {
    const target = out || new Map();
    const scopedRoots = projectScopedRoots(basePath, projectName);
    let anchorsSeen = 0;
    let accepted = 0;

    document.querySelectorAll('a[href*="/c/"]').forEach((a) => {
      try {
        anchorsSeen += 1;
        const href = rawHref(a);
        const path = sameOriginPath(href);
        const cid = conversationIdFromPath(path);
        if (!cid || target.has(cid)) return;

        const belongs = projectLinkBelongsToCurrentProject(
          a, path, basePath, projectName, scopedRoots
        );
        if (!belongs.ok) return;

        const rawLabel = norm([
          a.getAttribute?.('aria-label') || '',
          a.getAttribute?.('title') || '',
          a.getAttribute?.('data-title') || '',
          a.innerText || '',
          a.textContent || ''
        ].filter(Boolean).join(' '));
        const parsed = belongs.parsed || parseChatProjectLabel(rawLabel);
        const title = candidateText(parsed.chat || titleCandidateFromElement(a) || '');
        const url = normalizedProjectChatUrl(href, path, basePath, cid);
        target.set(cid, { id: cid, url, titleHint: title });
        accepted += 1;
      } catch { /* ignored */ }
    });

    const curPath = currentPath();
    const curId = conversationIdFromPath(curPath);
    if (curId && projectChatMatchesBase(curPath, basePath) && !target.has(curId)) {
      const identity = getExportIdentity();
      target.set(curId, {
        id: curId,
        url: location.href.split('#')[0],
        titleHint: identity.chatTitle || ''
      });
      accepted += 1;
    }

    log(`project discovery scan anchors=${anchorsSeen} scopedRoots=${scopedRoots.length} acceptedNow=${accepted} total=${target.size}`);
    return target;
  }

  function projectNavigationRoots(basePath, projectName) {
    const roots = new Set(projectScopedRoots(basePath, projectName));
    const selectors = ['nav', 'aside', '[data-testid*="sidebar" i]', '[class*="sidebar" i]'];
    selectors.forEach((selector) => {
      try {
        document.querySelectorAll(selector).forEach((el) => {
          if (el.closest?.(`#${WIDGET_ID}`)) return;
          const hasProject = Array.from(el.querySelectorAll?.('a[href]') || []).some((a) => {
            const path = sameOriginPath(rawHref(a));
            return (looksLikeProjectPath(path) && sameProjectPath(path, basePath)) || projectChatMatchesBase(path, basePath);
          });
          if (hasProject && roots.size === 0) roots.add(el);
        });
      } catch { /* ignored */ }
    });
    return Array.from(roots);
  }

  function sidebarScrollableNodes(roots) {
    const nodes = new Set();
    for (const root of roots) {
      [root, ...Array.from(root.querySelectorAll?.('*') || [])].forEach((el) => {
        try {
          if (!el || el.closest?.(`#${WIDGET_ID}`)) return;
          if ((el.scrollHeight || 0) <= (el.clientHeight || 0) + 40) return;
          const oy = getComputedStyle(el).overflowY || '';
          if (/auto|scroll|overlay/i.test(oy)) nodes.add(el);
        } catch { /* ignored */ }
      });
    }
    return Array.from(nodes).slice(0, 12);
  }

  async function clickProjectShowMore(roots) {
    let clicks = 0;
    const re = /^(show more|view more|load more|afficher plus|voir plus|plus de discussions|plus de chats)$/i;
    for (const root of roots) {
      const controls = Array.from(root.querySelectorAll?.('button, a[role="button"], [role="button"]') || []);
      for (const el of controls) {
        try {
          if (!isVisibleElement(el)) continue;
          const text = norm(el.innerText || el.textContent || el.getAttribute?.('aria-label') || el.getAttribute?.('title') || '');
          if (!re.test(text)) continue;
          el.click();
          clicks += 1;
          await sleep(180);
        } catch { /* ignored */ }
      }
    }
    return clicks;
  }

  async function discoverProjectChats(started, basePath, projectName) {
    const found = new Map();
    const roots = projectNavigationRoots(basePath, projectName);
    const scrollables = sidebarScrollableNodes(roots);
    const savedScroll = scrollables.map((el) => ({ el, top: el.scrollTop || 0 }));
    let stable = 0;
    let previous = -1;
    try {
      for (let pass = 0; pass < 32 && stable < 4; pass += 1) {
        if (runtime.stop) throw new Error('STOPPED_BY_USER');
        collectProjectChatLinks(basePath, projectName, found);
        await clickProjectShowMore(roots);
        for (const el of scrollables) {
          try { el.scrollTop = el.scrollHeight; } catch { /* ignored */ }
        }
        await sleep(240);
        collectProjectChatLinks(basePath, projectName, found);
        stable = found.size === previous ? stable + 1 : 0;
        previous = found.size;
        setStatus(`Discovering project… ${found.size} chats`);
      }
    } finally {
      savedScroll.forEach(({ el, top }) => { try { el.scrollTop = top; } catch { /* ignored */ } });
    }
    const list = Array.from(found.values());
    log(`project discovered chats=${list.length} base=${basePath} name=${projectName}`);
    list.forEach((chat, idx) => log(`project discovered ${idx + 1}/${list.length} ${chat.titleHint || 'untitled'} ${chat.url}`));
    return list;
  }

  function humanLocalDateTime(value = new Date()) {
    const d = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return [
      d.getFullYear(),
      pad(d.getMonth() + 1),
      pad(d.getDate())
    ].join('-') + ' ' + [
      pad(d.getHours()),
      pad(d.getMinutes()),
      pad(d.getSeconds())
    ].join(':');
  }

  function projectStamp() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}-${pad(d.getMinutes())}`;
  }

  function batchChatFilenameToken(chats = []) {
    const names = (Array.isArray(chats) ? chats : [])
      .map((c) => underscoreToken(c?.chatTitle || c?.titleHint || c?.title || '', ''))
      .filter(Boolean);
    if (!names.length) return 'Chat';
    const trim = (v) => String(v).slice(0, 60).replace(/_+$/g, '') || 'Chat';
    if (names.length === 1) return `Chat_${trim(names[0])}`;
    return `Chats_${trim(names[0])}__to__${trim(names[names.length - 1])}`;
  }

  function makeProjectZipFilename(projectName, stamp = projectStamp(), batchIndex = 1, totalBatches = 1, browserName = '', accountName = '', chats = []) {
    const browserPart = underscoreToken(browserName || 'Browser', 'Browser');
    const accountPart = underscoreToken(accountName || 'ChatGPT Account', 'ChatGPT_Account');
    const chatPart = batchChatFilenameToken(chats);
    const prefix = `Full_Project_${underscoreToken(projectName, 'Project')}__${chatPart}__${browserPart}__${accountPart}__export_${stamp}`;
    if (totalBatches > 1) return `${prefix}__part_${String(batchIndex).padStart(3, '0')}_of_${String(totalBatches).padStart(3, '0')}.zip`;
    return `${prefix}.zip`;
  }

  function buildProjectIndex(projectName, results, failures, exportedAt) {
    const total = results.reduce((n, r) => n + Number(r.totalMessages || 0), 0);
    const user = results.reduce((n, r) => n + Number(r.userMessages || 0), 0);
    const agent = results.reduce((n, r) => n + Number(r.agentMessages || 0), 0);
    const lines = [
      `# Full Project - ${projectName}`,
      '',
      `Project: ${projectName}`,
      `Export date/time: ${exportedAt}`,
      `Total chats: ${results.length}`,
      `Total messages: ${total}`,
      `User messages: ${user}`,
      `Agent messages: ${agent}`,
      '',
      '---',
      '',
      '## Chats',
      ''
    ];
    results.forEach((r, idx) => {
      lines.push(`${idx + 1}. **${r.chatTitle || r.filename}**`);
      lines.push(`   - File: \`${r.filename}\``);
      lines.push(`   - Total messages: ${r.totalMessages || 0}`);
      lines.push(`   - User messages: ${r.userMessages || 0}`);
      lines.push(`   - Agent messages: ${r.agentMessages || 0}`);
      const uploadedFiles = Array.isArray(r.attachments) ? r.attachments : [];
      lines.push(`   - Uploaded files: ${uploadedFiles.length}`);
      uploadedFiles.forEach((attachment) => {
        const uploadedName = cleanUploadedFilename(attachment?.name || '');
        if (uploadedName) lines.push(`      - ${uploadedName}`);
      });

      const filesToDownload = Array.isArray(r.downloads) ? r.downloads : [];
      lines.push(`   - Files to download: ${filesToDownload.length}`);
      filesToDownload.forEach((entry) => {
        const downloadName = cleanUploadedFilename(entry?.name || '');
        if (downloadName) lines.push(`      - ${downloadName}`);
      });
      lines.push('');
    });
    if (failures.length) {
      lines.push('---', '', '## Export errors', '');
      failures.forEach((f, idx) => lines.push(`${idx + 1}. ${f.titleHint || f.url || 'Unknown chat'} — ${f.error || 'EXPORT_FAILED'}`));
      lines.push('');
    }
    return lines.join('\n').trim() + '\n';
  }

  function crc32(bytes) {
    let crc = 0 ^ (-1);
    for (let i = 0; i < bytes.length; i += 1) {
      crc ^= bytes[i];
      for (let k = 0; k < 8; k += 1) crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1));
    }
    return (crc ^ (-1)) >>> 0;
  }

  function dosDateTime(date = new Date()) {
    const year = Math.max(1980, date.getFullYear());
    const dosTime = ((date.getHours() & 31) << 11) | ((date.getMinutes() & 63) << 5) | ((Math.floor(date.getSeconds() / 2)) & 31);
    const dosDate = (((year - 1980) & 127) << 9) | (((date.getMonth() + 1) & 15) << 5) | (date.getDate() & 31);
    return { dosTime, dosDate };
  }

  function writeU16(view, offset, value) { view.setUint16(offset, value & 0xffff, true); }
  function writeU32(view, offset, value) { view.setUint32(offset, value >>> 0, true); }

  function makeStoredZip(files) {
    const enc = new TextEncoder();
    const entries = [];
    let localOffset = 0;
    const nowDate = new Date();
    const { dosTime, dosDate } = dosDateTime(nowDate);
    for (const file of files) {
      const nameBytes = enc.encode(file.name);
      const data = typeof file.content === 'string' ? enc.encode(file.content) : file.content;
      const crc = crc32(data);
      const local = new Uint8Array(30 + nameBytes.length + data.length);
      const v = new DataView(local.buffer);
      writeU32(v, 0, 0x04034b50);
      writeU16(v, 4, 20);
      writeU16(v, 6, 0x0800);
      writeU16(v, 8, 0);
      writeU16(v, 10, dosTime);
      writeU16(v, 12, dosDate);
      writeU32(v, 14, crc);
      writeU32(v, 18, data.length);
      writeU32(v, 22, data.length);
      writeU16(v, 26, nameBytes.length);
      writeU16(v, 28, 0);
      local.set(nameBytes, 30);
      local.set(data, 30 + nameBytes.length);
      entries.push({ nameBytes, dataLength: data.length, crc, localOffset, local });
      localOffset += local.length;
    }
    const centralParts = [];
    let centralSize = 0;
    for (const e of entries) {
      const c = new Uint8Array(46 + e.nameBytes.length);
      const v = new DataView(c.buffer);
      writeU32(v, 0, 0x02014b50);
      writeU16(v, 4, 20);
      writeU16(v, 6, 20);
      writeU16(v, 8, 0x0800);
      writeU16(v, 10, 0);
      writeU16(v, 12, dosTime);
      writeU16(v, 14, dosDate);
      writeU32(v, 16, e.crc);
      writeU32(v, 20, e.dataLength);
      writeU32(v, 24, e.dataLength);
      writeU16(v, 28, e.nameBytes.length);
      writeU16(v, 30, 0);
      writeU16(v, 32, 0);
      writeU16(v, 34, 0);
      writeU16(v, 36, 0);
      writeU32(v, 38, 0);
      writeU32(v, 42, e.localOffset);
      c.set(e.nameBytes, 46);
      centralParts.push(c);
      centralSize += c.length;
    }
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    writeU32(ev, 0, 0x06054b50);
    writeU16(ev, 4, 0);
    writeU16(ev, 6, 0);
    writeU16(ev, 8, entries.length);
    writeU16(ev, 10, entries.length);
    writeU32(ev, 12, centralSize);
    writeU32(ev, 16, localOffset);
    writeU16(ev, 20, 0);
    const total = localOffset + centralSize + end.length;
    const out = new Uint8Array(total);
    let off = 0;
    entries.forEach((e) => { out.set(e.local, off); off += e.local.length; });
    centralParts.forEach((c) => { out.set(c, off); off += c.length; });
    out.set(end, off);
    return out;
  }

  async function saveZip(filename, bytes, saveHandle) {
    const blob = new Blob([bytes], { type: 'application/zip' });
    if (saveHandle) {
      const writable = await saveHandle.createWritable();
      await writable.write(blob);
      await writable.close();
      return;
    }
    if (runtime.folderHandle) {
      const file = await runtime.folderHandle.getFileHandle(filename, { create: true });
      const writable = await file.createWritable();
      await writable.write(blob);
      await writable.close();
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.style.display = 'none';
    document.documentElement.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 30000);
  }

  function uniqueZipNames(results) {
    const used = new Map();
    return results.map((r) => {
      let name = r.filename;
      const key = name.toLowerCase();
      const seen = used.get(key) || 0;
      used.set(key, seen + 1);
      if (seen > 0) {
        const m = name.match(/^(.*?)(\.md)$/i);
        name = m ? `${m[1]} (${seen + 1})${m[2]}` : `${name} (${seen + 1})`;
      }
      return Object.assign({}, r, { filename: name });
    });
  }

  function attachmentRootFromMarkdownFilename(markdownFilename) {
    return String(markdownFilename || 'chat.md').replace(/\.md$/i, '');
  }

  function safeZipAttachmentName(value) {
    const raw = cleanUploadedFilename(value) || 'uploaded-file';
    return raw
      .replace(/[\\/:*?"<>|]+/g, '_')
      .replace(/[\u0000-\u001f\u007f]+/g, '')
      .replace(/\.+$/g, '')
      .slice(0, 180)
      .trim() || 'uploaded-file';
  }

  function uniqueZipAttachmentPath(basePath, usedPaths) {
    const normalized = String(basePath || '').replace(/^\/+/, '');
    const lower = normalized.toLowerCase();
    const seen = usedPaths.get(lower) || 0;
    usedPaths.set(lower, seen + 1);
    if (!seen) return normalized;
    const slash = normalized.lastIndexOf('/');
    const dir = slash >= 0 ? normalized.slice(0, slash + 1) : '';
    const file = slash >= 0 ? normalized.slice(slash + 1) : normalized;
    const dot = file.lastIndexOf('.');
    if (dot > 0) return `${dir}${file.slice(0, dot)} (${seen + 1})${file.slice(dot)}`;
    return `${dir}${file} (${seen + 1})`;
  }

  function base64ToBytes(value) {
    const binary = atob(String(value || ''));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  async function fetchAttachmentBytes(url) {
    const response = await runtimeMessage({ type: 'CGX_FETCH_ATTACHMENT_DATA', url });
    if (!response?.ok || !response.base64) throw new Error(response?.error || 'ATTACHMENT_FETCH_FAILED');
    return {
      bytes: base64ToBytes(response.base64),
      contentType: String(response.contentType || ''),
      finalUrl: String(response.finalUrl || url),
      size: Number(response.size || 0)
    };
  }

  const authState = { token: '', accountId: '', accountName: '', loadedAt: 0 };

  function currentProjectId() {
    const path = currentPath();
    const m = path.match(/^\/g\/([^/]+)\/c\/[a-z0-9-]{10,}/i);
    return m ? m[1] : '';
  }

  function projectIdFromPathOrUrl(value = '') {
    try {
      const path = value ? new URL(String(value), location.href).pathname : currentPath();
      const m = path.match(/^\/g\/([^/]+)(?:\/|$)/i);
      return m ? m[1] : '';
    } catch {
      const m = String(value || '').match(/\/g\/([^/]+)(?:\/|$)/i);
      return m ? m[1] : '';
    }
  }

  async function ensureAuthState() {
    const now = Date.now();
    if (authState.loadedAt && now - authState.loadedAt < 60000 && authState.token) return authState;

    try {
      const m = document.cookie.match(/(?:^|;\s*)_account=([^;]+)/);
      if (m) authState.accountId = decodeURIComponent(m[1] || '').trim();
    } catch { /* cookie access can be unavailable */ }

    try {
      const response = await fetch('/api/auth/session', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store'
      });
      if (response.ok) {
        const data = await response.json().catch(() => ({}));
        const token = String(data?.accessToken || data?.access_token || '').trim();
        if (token) authState.token = token.replace(/^Bearer\s+/i, '').trim();
        const user = data?.user || data?.account || {};
        authState.accountName = candidateText(
          user?.name || user?.displayName || user?.full_name || user?.email ||
          data?.name || data?.displayName || data?.email || ''
        );
        if (!authState.accountId) {
          authState.accountId = String(
            data?.account?.id || data?.accountId || user?.account_id || user?.accountId || ''
          ).trim();
        }
        if (!authState.accountId && authState.token) {
          try {
            const payload = JSON.parse(atob(authState.token.split('.')[1] || ''));
            const claim = payload?.['https://api.openai.com/auth'] || {};
            authState.accountId = String(claim?.chatgpt_account_id || claim?.account_id || '').trim();
          } catch { /* JWT fallback unavailable */ }
        }
      }
    } catch { /* keep cookie-only auth fallback */ }

    authState.loadedAt = now;
    return authState;
  }

  async function chatGptApiHeaders(projectId = '') {
    const auth = await ensureAuthState();
    const headers = new Headers();
    if (auth.token) headers.set('authorization', `Bearer ${auth.token}`);
    if (auth.accountId) headers.set('chatgpt-account-id', auth.accountId);
    const pid = String(projectId || currentProjectId() || '').trim();
    if (pid) headers.set('chatgpt-project-id', pid);
    return headers;
  }

  function isSameOriginBackendApiUrl(value) {
    try {
      const u = new URL(String(value || ''), location.href);
      return u.origin === location.origin && /\/backend-api\//i.test(u.pathname);
    } catch {
      return false;
    }
  }

  function bytesToUtf8(bytes, maxBytes = 524288) {
    try {
      const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
      return new TextDecoder('utf-8', { fatal: false }).decode(view.slice(0, maxBytes));
    } catch {
      return '';
    }
  }

  function metaDownloadUrlFromBytes(bytes, contentType = '') {
    const ct = String(contentType || '').toLowerCase();
    const text = bytesToUtf8(bytes, 1048576).trim();
    if (!text) return '';
    if (!ct.includes('json') && !/^\s*[\[{]/.test(text)) return '';
    try {
      const data = JSON.parse(text);
      return String(data?.download_url || data?.url || data?.downloadUrl || data?.file_url || '').trim();
    } catch {
      return '';
    }
  }

  async function fetchBackendApiBytes(url, projectId = '') {
    const response = await fetch(url, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      headers: await chatGptApiHeaders(projectId)
    });
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new Error(`DOWNLOAD_BACKEND_HTTP_${response.status}${text ? `_${text.slice(0, 80).replace(/\s+/g, '_')}` : ''}`);
    }

    const bytes = new Uint8Array(await response.arrayBuffer());
    const contentType = String(response.headers.get('content-type') || '');
    const metaUrl = metaDownloadUrlFromBytes(bytes, contentType);

    if (metaUrl) {
      let resolvedMetaUrl = metaUrl;
      try { resolvedMetaUrl = new URL(metaUrl, location.origin).href; } catch { /* keep original */ }
      const finalResult = await fetchAttachmentBytes(resolvedMetaUrl);
      return {
        bytes: finalResult.bytes,
        contentType: finalResult.contentType,
        finalUrl: finalResult.finalUrl || resolvedMetaUrl,
        size: finalResult.bytes.length
      };
    }

    return {
      bytes,
      contentType,
      finalUrl: response.url || url,
      size: bytes.length
    };
  }

  function runtimeMessage(message) {
    return new Promise((resolve, reject) => {
      try {
        chrome.runtime.sendMessage(message, (response) => {
          const err = chrome.runtime.lastError;
          if (err) { reject(new Error(err.message || 'RUNTIME_MESSAGE_FAILED')); return; }
          resolve(response || {});
        });
      } catch (error) { reject(error); }
    });
  }

  function deepStringByKeys(value, wantedKeys, depth = 0) {
    if (depth > 7 || value == null) return '';
    if (typeof value !== 'object') return '';
    for (const [key, child] of Object.entries(value)) {
      if (wantedKeys.has(String(key).toLowerCase()) && typeof child === 'string' && child.trim()) {
        return child.trim();
      }
    }
    for (const child of Object.values(value)) {
      if (child && typeof child === 'object') {
        const found = deepStringByKeys(child, wantedKeys, depth + 1);
        if (found) return found;
      }
    }
    return '';
  }

  function normalizeProjectSourceFile(file) {
    if (!file || typeof file !== 'object') return null;
    const deepFileId = deepStringByKeys(file, new Set(['file_id', 'fileid', 'asset_id']));
    const rawId = typeof file.id === 'string' ? file.id : '';
    const id = String(file.file_id || file.fileId || file.asset_id || deepFileId || (/^file(?:_|-)/i.test(rawId) ? rawId : '')).trim();
    if (!id) return null;
    const libraryFileId = String(
      file.library_file_id || file.libraryFileId || file.library_download_id || file.libraryDownloadId ||
      deepStringByKeys(file, new Set(['library_file_id', 'libraryfileid', 'library_download_id', 'librarydownloadid'])) ||
      (/^libfile(?:_|-)/i.test(rawId) ? rawId : '')
    ).trim();
    const sourceProjectId = String(
      file.gizmo_id || file.gizmoId || file.project_id || file.projectId ||
      deepStringByKeys(file, new Set(['gizmo_id', 'gizmoid', 'project_id', 'projectid'])) || ''
    ).trim();
    const name = candidateText(file.name || file.file_name || file.filename || file.display_name || file.title || id) || id;
    return {
      id,
      libraryFileId,
      sourceProjectId,
      isProject: file.is_project === true || file.isProject === true,
      source: String(file.source || file.file_source || '').trim(),
      name,
      type: String(file.type || file.mime_type || file.content_type || '').trim(),
      size: Number(file.size ?? file.file_size ?? file.file_size_bytes ?? 0) || 0,
      url: String(file.download_url || file.downloadUrl || file.file_url || file.fileUrl || file.url || '').trim(),
      pointer: String(file.asset_pointer || file.pointer || '').trim(),
      raw: file
    };
  }

  function collectProjectSourceMetadataValues(file) {
    const out = [];
    const seen = new Set();
    const add = (value, key = '') => {
      if (typeof value !== 'string') return;
      const text = value.trim();
      if (!text || seen.has(text)) return;
      const k = String(key || '').toLowerCase();
      const useful = /(?:url|uri|href|download|pointer|asset|path|source|file)/i.test(k) ||
        /^(?:https?:\/\/|\/backend-api\/|file-service:\/\/|sandbox:\/)/i.test(text);
      if (!useful) return;
      seen.add(text);
      out.push(text);
    };
    const walk = (value, depth = 0, key = '') => {
      if (depth > 6 || value == null) return;
      if (typeof value === 'string') { add(value, key); return; }
      if (Array.isArray(value)) {
        value.forEach((item) => walk(item, depth + 1, key));
        return;
      }
      if (typeof value !== 'object') return;
      for (const [childKey, childValue] of Object.entries(value)) {
        walk(childValue, depth + 1, childKey);
      }
    };
    walk(file?.raw || file, 0, 'file');
    add(file?.url, 'url');
    add(file?.pointer, 'pointer');
    return out;
  }

  function projectSourceFilesFromPayload(data, projectId = '') {
    const candidates = [];
    const push = (value) => {
      if (!Array.isArray(value)) return;
      value.forEach((file) => {
        const normalized = normalizeProjectSourceFile(file);
        if (normalized) candidates.push(normalized);
      });
    };
    push(data?.files);
    push(data?.knowledge_files);
    push(data?.knowledgeFiles);
    push(data?.attachments);
    push(data?.gizmo?.files);
    push(data?.gizmo?.knowledge_files);
    push(data?.gizmo?.knowledgeFiles);
    push(data?.gizmo?.gizmo?.files);
    push(data?.gizmo?.gizmo?.knowledge_files);
    push(data?.project?.files);
    push(data?.project?.knowledge_files);
    push(data?.project?.knowledgeFiles);
    push(data?.project?.gizmo?.files);

    const items = Array.isArray(data?.items) ? data.items : [];
    for (const item of items) {
      const wrapper = item?.gizmo || item || {};
      const gizmo = wrapper?.gizmo || wrapper;
      const id = String(gizmo?.id || wrapper?.id || '').trim();
      if (projectId && id && id !== projectId) continue;
      push(wrapper?.files);
      push(gizmo?.files);
    }

    const byId = new Map();
    for (const file of candidates) if (!byId.has(file.id)) byId.set(file.id, file);
    return Array.from(byId.values());
  }

  async function fetchProjectSourcesMetadata(projectId) {
    const pid = String(projectId || '').trim();
    if (!pid) throw new Error('PROJECT_ID_NOT_FOUND');
    const errors = [];
    let files = [];
    let detail = null;

    try {
      const response = await fetch(`${location.origin}/backend-api/gizmos/${encodeURIComponent(pid)}`, {
        method: 'GET', credentials: 'include', cache: 'no-store', headers: await chatGptApiHeaders(pid)
      });
      if (!response.ok) throw new Error(`PROJECT_DETAIL_HTTP_${response.status}`);
      detail = await response.json();
      files = projectSourceFilesFromPayload(detail, pid);
      log(`project sources detail project=${pid} files=${files.length}`);
    } catch (error) {
      errors.push(`detail:${error?.message || error}`);
      log(`project sources detail failed project=${pid} ${error?.message || error}`);
    }

    if (!files.length) {
      for (const ownedOnly of [true, false]) {
        try {
          const url = `${location.origin}/backend-api/gizmos/snorlax/sidebar?conversations_per_gizmo=0&owned_only=${ownedOnly ? 'true' : 'false'}`;
          const response = await fetch(url, {
            method: 'GET', credentials: 'include', cache: 'no-store', headers: await chatGptApiHeaders(pid)
          });
          if (!response.ok) throw new Error(`PROJECT_SIDEBAR_HTTP_${response.status}`);
          const data = await response.json();
          const sidebarFiles = projectSourceFilesFromPayload(data, pid);
          if (sidebarFiles.length) {
            files = sidebarFiles;
            log(`project sources sidebar project=${pid} files=${files.length} ownedOnly=${ownedOnly}`);
            break;
          }
        } catch (error) {
          errors.push(`sidebar:${error?.message || error}`);
          log(`project sources sidebar failed project=${pid} ${error?.message || error}`);
        }
      }
    }

    if (!files.length && errors.length) throw new Error(errors.join(' | '));
    return { files, detail };
  }

  async function projectFileApiHeaders() {
    const auth = await ensureAuthState();
    const headers = new Headers();
    if (auth.token) headers.set('authorization', `Bearer ${auth.token}`);
    if (auth.accountId) headers.set('chatgpt-account-id', auth.accountId);
    headers.set('accept', 'application/json, application/octet-stream, */*');
    return headers;
  }

  async function fetchProjectFileApiBytes(url) {
    const response = await fetch(url, {
      method: 'GET',
      credentials: 'include',
      redirect: 'follow',
      cache: 'no-store',
      headers: await projectFileApiHeaders()
    });
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new Error(`PROJECT_FILE_HTTP_${response.status}${text ? `_${text.slice(0, 100).replace(/\s+/g, '_')}` : ''}`);
    }

    const contentType = String(response.headers.get('content-type') || '');
    const bytes = new Uint8Array(await response.arrayBuffer());
    const metaUrl = metaDownloadUrlFromBytes(bytes, contentType);
    if (metaUrl) {
      let resolved = metaUrl;
      try { resolved = new URL(metaUrl, location.origin).href; } catch { /* keep raw URL */ }
      const downloaded = await fetchAttachmentBytes(resolved);
      if (!downloaded?.bytes?.length) throw new Error('PROJECT_FILE_EMPTY_SIGNED_DOWNLOAD');
      return downloaded;
    }
    if (!bytes.length) throw new Error('PROJECT_FILE_EMPTY_RESPONSE');
    return { bytes, contentType, finalUrl: response.url || url, size: bytes.length };
  }

  function validateProjectSourcePayload(result) {
    const bytes = result?.bytes instanceof Uint8Array ? result.bytes : new Uint8Array(result?.bytes || []);
    if (!bytes.length) throw new Error('PROJECT_SOURCE_EMPTY_FILE');
    const contentType = String(result?.contentType || '').toLowerCase();
    if (contentType.includes('text/html')) throw new Error('PROJECT_SOURCE_HTML_INSTEAD_OF_FILE');
    return result;
  }

  function projectSourceResponseUrl(data) {
    if (!data || typeof data !== 'object') return '';
    return String(data.download_url || data.downloadUrl || data.url || data.file_url || '').trim();
  }

  function projectSourceLibraryId(data) {
    if (!data || typeof data !== 'object') return '';
    return String(
      data.library_file_id || data.libraryFileId || data.library_download_id || data.libraryDownloadId ||
      deepStringByKeys(data, new Set(['library_file_id', 'libraryfileid', 'library_download_id', 'librarydownloadid'])) || ''
    ).trim();
  }

  function projectSourceGizmoId(data) {
    if (!data || typeof data !== 'object') return '';
    return String(
      data.gizmo_id || data.gizmoId || data.project_id || data.projectId ||
      deepStringByKeys(data, new Set(['gizmo_id', 'gizmoid', 'project_id', 'projectid'])) || ''
    ).trim();
  }

  async function fetchProjectSourceJson(url) {
    const response = await fetch(url, {
      method: 'GET',
      credentials: 'include',
      redirect: 'error',
      cache: 'no-store',
      headers: await projectFileApiHeaders()
    });
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new Error(`PROJECT_SOURCE_JSON_HTTP_${response.status}${text ? `_${text.slice(0, 120).replace(/\s+/g, '_')}` : ''}`);
    }
    const contentType = String(response.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('json')) {
      const text = await response.text().catch(() => '');
      throw new Error(`PROJECT_SOURCE_JSON_BAD_TYPE_${contentType || 'unknown'}_${text.slice(0, 80).replace(/\s+/g, '_')}`);
    }
    return response.json();
  }

  function describeProjectContentRoute(url) {
    try {
      const u = new URL(String(url || ''), location.origin);
      if (u.origin === location.origin && /^\/api\/library\/files\/[^/]+\/project-content$/i.test(u.pathname)) return 'project-content';
      if (u.origin === location.origin && /\/backend-api\/estuary\/content$/i.test(u.pathname)) return 'estuary-content';
      if (u.hostname.toLowerCase().endsWith('.oaiusercontent.com')) return 'oaiusercontent';
      if (u.hostname.toLowerCase().endsWith('.blob.core.windows.net')) return 'blob-storage';
      return `${u.origin}${u.pathname}`;
    } catch {
      return 'unparsed';
    }
  }

  async function fetchAuthorizedProjectSourceContent(downloadUrl, expectedLibraryId = '', expectedFileId = '') {
    let resolved;
    try { resolved = new URL(String(downloadUrl || ''), location.origin); }
    catch { throw new Error('PROJECT_SOURCE_BAD_DOWNLOAD_URL'); }

    if (resolved.origin === location.origin) {
      const path = resolved.pathname;
      const projectContent = /^\/api\/library\/files\/([^/]+)\/project-content$/i.exec(path);
      if (projectContent) {
        const routeLibraryId = decodeURIComponent(projectContent[1] || '');
        const routeFileIds = resolved.searchParams.getAll('file_id');
        if (expectedLibraryId && routeLibraryId !== expectedLibraryId) throw new Error('PROJECT_SOURCE_LIBRARY_ID_MISMATCH');
        if (expectedFileId && (!routeFileIds.length || !routeFileIds.includes(expectedFileId))) throw new Error('PROJECT_SOURCE_FILE_ID_MISMATCH');
      } else if (!/\/backend-api\/estuary\/content$/i.test(path)) {
        throw new Error('PROJECT_SOURCE_UNEXPECTED_SAME_ORIGIN_ROUTE');
      }

      try {
        const response = await fetch(resolved.href, {
          method: 'GET',
          credentials: 'include',
          redirect: 'follow',
          cache: 'no-store'
        });
        if (!response.ok) {
          const text = await response.text().catch(() => '');
          throw new Error(`PROJECT_SOURCE_CONTENT_HTTP_${response.status}${text ? `_${text.slice(0, 100).replace(/\s+/g, '_')}` : ''}`);
        }
        const bytes = new Uint8Array(await response.arrayBuffer());
        const result = {
          bytes,
          contentType: String(response.headers.get('content-type') || ''),
          finalUrl: response.url || resolved.href,
          size: bytes.length
        };
        validateProjectSourcePayload(result);
        return result;
      } catch (error) {
        // p24 fallback through the extension service worker for the exact same
        // server-authorized URL. No guessed endpoint or scope is introduced.
        try {
          const viaBackground = await fetchAttachmentBytes(resolved.href);
          validateProjectSourcePayload(viaBackground);
          return viaBackground;
        } catch (backgroundError) {
          throw new Error(`${error?.message || error} | BACKGROUND_${backgroundError?.message || backgroundError}`);
        }
      }
    }

    const result = await fetchAttachmentBytes(resolved.href);
    validateProjectSourcePayload(result);
    return result;
  }

  async function fetchProjectSourceBytes(file, projectId) {
    const fileId = String(file?.id || '').trim();
    const fileName = safeZipAttachmentName(file?.name || fileId || 'source');
    const pid = String(projectId || currentProjectId() || '').trim();
    if (!fileId) throw new Error('PROJECT_SOURCE_FILE_ID_MISSING');
    if (!pid) throw new Error('PROJECT_SOURCE_PROJECT_ID_MISSING');

    // p24: use ChatGPT's actual project-file flow.
    // 1) authoritative project metadata: /files/{file_id}/simple?gizmo_id=...
    // 2) download authorization: /files/download/{file_id}?gizmo_id=...&download_intent=true
    // 3) fetch the exact server-returned content URL (often project-content or estuary).
    // This deliberately does NOT use the current chat as the source scope.
    const encodedFileId = encodeURIComponent(fileId);
    const metadataUrl = `${location.origin}/backend-api/files/${encodedFileId}/simple?gizmo_id=${encodeURIComponent(pid)}`;
    log(`project source metadata request ${fileName} fileId=${fileId} gizmo=${pid}`);
    const metadata = await fetchProjectSourceJson(metadataUrl);

    const metadataFileId = String(metadata?.file_id || metadata?.fileId || fileId).trim();
    if (metadataFileId && metadataFileId !== fileId) throw new Error('PROJECT_SOURCE_METADATA_FILE_ID_MISMATCH');

    const sourceLibraryId = String(file?.libraryFileId || '').trim();
    const metadataLibraryId = projectSourceLibraryId(metadata);
    if (sourceLibraryId && metadataLibraryId && sourceLibraryId !== metadataLibraryId) {
      throw new Error('PROJECT_SOURCE_METADATA_LIBRARY_ID_MISMATCH');
    }
    const effectiveLibraryId = metadataLibraryId || sourceLibraryId;

    const metadataProjectId = projectSourceGizmoId(metadata);
    if (metadataProjectId && metadataProjectId !== pid) throw new Error('PROJECT_SOURCE_METADATA_PROJECT_ID_MISMATCH');
    if (metadata?.is_project === false || metadata?.isProject === false) throw new Error('PROJECT_SOURCE_METADATA_NOT_PROJECT_FILE');

    log(`project source metadata ok ${fileName} library=${effectiveLibraryId || 'n/a'} gizmo=${metadataProjectId || pid}`);

    const authorizeUrl = `${location.origin}/backend-api/files/download/${encodedFileId}?gizmo_id=${encodeURIComponent(metadataProjectId || pid)}&download_intent=true`;
    const authorization = await fetchProjectSourceJson(authorizeUrl);
    const status = String(authorization?.status || '').toLowerCase();
    if (status && !['success', 'ok', 'complete', 'completed'].includes(status)) {
      throw new Error(`PROJECT_SOURCE_AUTH_STATUS_${status}`);
    }
    const downloadUrl = projectSourceResponseUrl(authorization);
    if (!downloadUrl) throw new Error('PROJECT_SOURCE_AUTH_NO_DOWNLOAD_URL');

    log(`project source authorization ok ${fileName} route=${describeProjectContentRoute(downloadUrl)}`);
    const result = await fetchAuthorizedProjectSourceContent(downloadUrl, effectiveLibraryId, fileId);
    validateUploadedFilePayload(fileName, result);
    log(`project source candidate ok ${fileName} official-project-flow bytes=${result.bytes.length} route=${describeProjectContentRoute(result.finalUrl || downloadUrl)}`);
    return result;
  }

  async function exportAllProjectSources() {
    if (runtime.exporting) {
      setStatus('An export is already running');
      return;
    }
    const projectId = currentProjectId();
    const identity = getExportIdentity();
    if (!projectId || !identity.inProject) {
      setStatus('This chat is not inside a project');
      log('project sources export refused NOT_IN_PROJECT');
      return;
    }

    runtime.exporting = true;
    runtime.stop = false;
    resetMetrics('project-sources');
    const stamp = projectStamp();
    const projectName = identity.projectName || 'Project';
    runtime.metrics.projectName = projectName;
    try {
      setStatus('Discovering project sources…');
      const auth = await ensureAuthState();
      const accountName = auth.accountName || auth.accountId || 'ChatGPT Account';
      const browserName = await detectBrowserName();
      const { files: sourceFiles } = await fetchProjectSourcesMetadata(projectId);
      runtime.metrics.projectAttachmentsFound = sourceFiles.length;
      log(`project sources export start project=${projectName} id=${projectId} files=${sourceFiles.length}`);
      if (!sourceFiles.length) throw new Error('NO_PROJECT_SOURCES_FOUND');

      const zipFiles = [];
      const manifest = [];
      const usedPaths = new Map();
      const started = Date.now();
      for (let i = 0; i < sourceFiles.length; i += 1) {
        guard(started);
        const file = sourceFiles[i];
        const safeName = safeZipAttachmentName(file.name || file.id);
        const zipPath = uniqueZipAttachmentPath(`Sources/${safeName}`, usedPaths);
        setStatus(`Project source ${i + 1}/${sourceFiles.length}: ${safeName}`);
        try {
          const result = await fetchProjectSourceBytes(file, projectId);
          zipFiles.push({ name: zipPath, content: result.bytes });
          manifest.push({ id: file.id, name: file.name, zipPath, type: file.type || '', size: result.bytes.length, status: 'downloaded' });
          runtime.metrics.projectAttachmentsDownloaded += 1;
          log(`project source added ${zipPath} bytes=${result.bytes.length}`);
        } catch (error) {
          runtime.metrics.projectAttachmentsFailed += 1;
          manifest.push({ id: file.id, name: file.name, type: file.type || '', size: file.size || 0, status: 'failed', error: String(error?.message || error) });
          log(`project source error ${safeName} ${error?.message || error}`);
        }
      }

      if (sourceFiles.length && runtime.metrics.projectAttachmentsDownloaded === 0) {
        const firstErrors = manifest.filter((item) => item.status === 'failed').slice(0, 3)
          .map((item) => `${item.name}: ${item.error || 'download failed'}`)
          .join(' || ');
        throw new Error(`NO_PROJECT_SOURCE_FILES_DOWNLOADED${firstErrors ? ` :: ${firstErrors}` : ''}`);
      }

      const indexLines = [
        `# Project Sources - ${projectName}`,
        '',
        `Project: ${projectName}`,
        `Project ID: ${projectId}`,
        `Export date/time: ${humanLocalDateTime()}`,
        `Sources detected: ${sourceFiles.length}`,
        `Sources downloaded: ${runtime.metrics.projectAttachmentsDownloaded}`,
        `Sources failed: ${runtime.metrics.projectAttachmentsFailed}`,
        '',
        '## Sources',
        ''
      ];
      manifest.forEach((item, idx) => indexLines.push(`${idx + 1}. ${item.name} — ${item.status}${item.zipPath ? ` — ${item.zipPath}` : ''}`));
      zipFiles.unshift({ name: 'SOURCES_INDEX.md', content: indexLines.join('\n') + '\n' });
      zipFiles.unshift({ name: 'sources_manifest.json', content: JSON.stringify({ projectName, projectId, exportedAt: new Date().toISOString(), files: manifest }, null, 2) });

      const zipBytes = makeStoredZip(zipFiles);
      runtime.metrics.projectZipBytes = zipBytes.length;
      const filename = `Project_Sources_${underscoreToken(projectName, 'Project')}__${underscoreToken(browserName || 'Browser', 'Browser')}__${underscoreToken(accountName || 'ChatGPT Account', 'ChatGPT_Account')}__export_${stamp}.zip`;
      runtime.metrics.projectZipFilename = filename;
      runtime.metrics.filename = filename;
      await saveBatchZipToDownloads(filename, zipBytes, 'project', projectName, accountName, browserName);
      setStatus(`Saved: ${filename}`);
      log(`project sources saved ${filename} files=${runtime.metrics.projectAttachmentsDownloaded}/${sourceFiles.length} bytes=${zipBytes.length}`);
    } catch (error) {
      if (String(error?.message || error) === 'STOPPED_BY_USER') setStatus('Stopped');
      else setStatus(`Error: ${error?.message || error}`);
      log(`project sources export error ${error?.message || error}`);
    } finally {
      runtime.exporting = false;
      runtime.stop = false;
      render();
    }
  }

  async function discoverAllAccountChats(started) {
    const found = new Map();
    const limit = 100;
    let offset = 0;
    let total = null;
    let safety = 0;
    while (safety++ < 1000) {
      guard(started);
      setStatus(`Discovering all chats… ${found.size}`);
      const url = `${location.origin}/backend-api/conversations?offset=${offset}&limit=${limit}&order=updated`;
      const response = await fetch(url, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: await chatGptApiHeaders('')
      });
      if (!response.ok) throw new Error(`CONVERSATIONS_HTTP_${response.status}`);
      const data = await response.json();
      const items = Array.isArray(data?.items) ? data.items : (Array.isArray(data) ? data : []);
      if (Number.isFinite(Number(data?.total))) total = Number(data.total);
      if (!items.length) break;
      for (const item of items) {
        const id = String(item?.id || item?.conversation_id || '').trim();
        if (!id || found.has(id)) continue;
        const title = candidateText(item?.title || item?.name || 'Untitled chat') || 'Untitled chat';
        found.set(id, {
          id,
          url: `${location.origin}/c/${encodeURIComponent(id)}`,
          titleHint: title
        });
      }
      offset += items.length;
      if (items.length < limit) break;
      if (total !== null && found.size >= total) break;
      await sleep(120);
    }
    const list = Array.from(found.values());
    log(`all-chat discovery total=${list.length}${total !== null ? ` apiTotal=${total}` : ''}`);
    list.forEach((chat, idx) => log(`all-chat discovered ${idx + 1}/${list.length} ${chat.titleHint} ${chat.url}`));
    return list;
  }

  // Independent file-only operations: exact scope, fresh metadata, no Markdown
  // or clipboard action, no mutation of the normal export toggles.
  function standaloneFileScope(scope) {
    const cid = conversationIdFromPath(currentPath());
    const basePath = projectBasePath() || (cid ? fullProjectBasePath() : '');
    const projectId = projectIdFromPath(basePath);
    if (scope === 'project' && !projectId) throw new Error('NOT_IN_PROJECT');
    if (scope === 'chat' && !cid) throw new Error('NO_CURRENT_CHAT');
    return { cid, basePath, projectId: projectId ? `g-p-${projectId}` : '', path: currentPath() };
  }

  function standaloneFileRefs(data, cid, projectId, kind) {
    // Do not interpret an unknown or explicitly truncated API response as an
    // empty conversation. Preserve message and file IDs for exact retrieval.
    if (!data || !(Array.isArray(data.messages) || (data.mapping && typeof data.mapping === 'object'))) {
      throw new Error('CONVERSATION_FILE_METADATA_UNAVAILABLE');
    }
    const returned = String(data.conversation_id || data.id || '');
    if (returned && returned !== cid) throw new Error('CONVERSATION_ID_MISMATCH');
    const membership = String(data.gizmo_id || data.project_id || '');
    if (projectId && membership && membership !== projectId) throw new Error('CONVERSATION_PROJECT_MISMATCH');
    if (data.has_more === true || data.hasMore === true) throw new Error('CONVERSATION_FILE_METADATA_INCOMPLETE');
    const entries = kind === 'uploaded'
      ? collectConversationApiUploadEntries(data, cid, projectId, true)
      : collectConversationApiDownloadEntries(data, cid, projectId, true);
    const seen = new Set();
    const withId = new Set(entries.filter(entry => entry.fileId && entry.sandboxPath && entry.messageId)
      .map(entry => `${entry.messageId}|${entry.sandboxPath}`));
    return entries.filter(entry => {
      if (!entry.fileId && entry.sandboxPath && entry.messageId && withId.has(`${entry.messageId}|${entry.sandboxPath}`)) return false;
      // Same real ID or same message/path is one asset. Homonyms with
      // different IDs or message/path pairs remain separate.
      const key = entry.fileId ? `id:${entry.fileId}`
        : entry.sandboxPath && entry.messageId ? `sandbox:${entry.messageId}:${entry.sandboxPath}`
        : `url:${entry.url}:${entry.messageId || ''}:${entry.name}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function standaloneZipPath(root, filename, used) {
    const safe = safeZipAttachmentName(filename);
    const dot = safe.lastIndexOf('.');
    const stem = dot > 0 ? safe.slice(0, dot) : safe;
    const extension = dot > 0 ? safe.slice(dot) : '';
    let name = `${root}/${safe}`;
    for (let i = 2; used.has(name.toLowerCase()); i += 1) name = `${root}/${stem} (${i})${extension}`;
    used.add(name.toLowerCase());
    return name;
  }

  async function startStandaloneFileExport(scope, kind) {
    if (runtime.exporting) return;
    if (!['chat', 'project'].includes(scope) || !['uploaded', 'downloaded'].includes(kind)) return;
    const started = Date.now();
    const stamp = new Date(started).toISOString().replace(/[:T]/g, '-').replace(/\.\d+Z$/, '');
    const askSave = Boolean(state.askSave);
    const timeout = state.timeout * 1000;
    const initialPath = currentPath();
    const check = () => {
      if (runtime.stop) throw new Error('STOPPED_BY_USER');
      if (currentPath() !== initialPath) throw new Error('EXPORT_CONTEXT_CHANGED');
      if (Date.now() - started > timeout) throw new Error('TIMEOUT');
    };
    const label = kind === 'uploaded' ? 'Uploaded' : 'Downloaded';
    const category = kind === 'uploaded' ? 'Upload' : 'Download';
    const metric = kind === 'uploaded' ? 'projectAttachments' : 'projectDownloads';
    runtime.exporting = true;
    runtime.stop = false;
    runtime.filesOnlyActive = true;
    resetMetrics(`${scope}-${kind}-files-only`);
    runtime.downloadTarget = '';
    let completed = 0;
    let failedChats = 0;
    let estimatedZipBytes = 22;
    const files = [];
    const paths = new Set();
    try {
      const target = standaloneFileScope(scope);
      const initialIdentity = getExportIdentity();
      setStatus(`Preparing ${scope} ${label.toLowerCase()} files…`);
      log(`files-only start scope=${scope} kind=${kind} project=${target.projectId || 'n/a'} conversation=${target.cid || 'n/a'}`);
      let chats;
      let scopeName;
      if (scope === 'project') {
        // Use the explicit project route and metadata, not recent/pinned DOM
        // candidates, and enumerate every API page before starting downloads.
        const metadata = await fullProjectJson(`/backend-api/gizmos/${encodeURIComponent(target.projectId)}`, target.projectId, started);
        check();
        scopeName = projectMetadataName(metadata, target.projectId);
        if (!scopeName) throw new Error('PROJECT_NAME_NOT_FOUND');
        chats = await discoverDetachedProjectChats(started, target.basePath);
        if (!chats.length) throw new Error('NO_PROJECT_CHATS_FOUND');
      } else {
        scopeName = initialIdentity.chatTitle || 'Chat';
        chats = [{id: target.cid, titleHint: scopeName}];
      }
      runtime.metrics.projectName = scope === 'project' ? scopeName : initialIdentity.projectName || 'n/a';
      runtime.metrics.projectChatsDiscovered = chats.length;
      const auth = await ensureAuthState();
      const accountName = auth.accountName || auth.accountId || 'ChatGPT Account';
      const browserName = await detectBrowserName();
      for (let index = 0; index < chats.length; index += 1) {
        check();
        const chat = chats[index];
        const cacheKey = `${chat.id}|${target.projectId || currentProjectId() || ''}`;
        conversationDataCache.delete(cacheKey);
        try {
          setStatus(`${scope === 'project' ? 'Project' : 'Chat'} ${index + 1}/${chats.length}: discovering ${label.toLowerCase()} files…`);
          const data = await fetchConversationJson(chat.id, target.projectId);
          check();
          const refs = standaloneFileRefs(data, chat.id, target.projectId, kind);
          runtime.metrics[metric + 'Found'] += refs.length;
          const title = String(data.title || chat.titleHint || 'Chat');
          if (scope === 'chat') scopeName = title;
          const root = scope === 'project'
            ? `${safeFilenameBase(title) || 'Chat'}__${chat.id}/${category}`
            : category;
          log(`files-only chat ${index + 1}/${chats.length} id=${chat.id} refs=${refs.length}`);
          for (let j = 0; j < refs.length; j += 1) {
            check();
            const entry = {...refs[j], filesOnly: true, check};
            const zipPath = standaloneZipPath(root, entry.name, paths);
            setStatus(`${index + 1}/${chats.length} · ${label} ${j + 1}/${refs.length}: ${entry.name}`);
            try {
              const result = kind === 'uploaded'
                ? await fetchUploadedFileBytes(entry.url, entry)
                : await fetchDownloadFileBytes(entry.url, entry);
              check();
              // The existing ZIP writer is ZIP32. Never silently wrap its
              // entry/offset fields if an archive exceeds that format.
              const nextSize = estimatedZipBytes + result.bytes.length + 76 + 2 * new TextEncoder().encode(zipPath).length;
              if (files.length >= 65535 || nextSize > 0xffffffff) throw new Error('FILES_ZIP32_LIMIT');
              estimatedZipBytes = nextSize;
              files.push({name: zipPath, content: result.bytes});
              runtime.metrics[metric + 'Downloaded'] += 1;
              log(`files-only added ${zipPath} bytes=${result.bytes.length}`);
            } catch (error) {
              check();
              if (error?.message === 'FILES_ZIP32_LIMIT') throw error;
              runtime.metrics[metric + 'Failed'] += 1;
              log(`files-only failed chat=${chat.id} file=${entry.name}: ${error?.message || error}`);
            }
          }
          completed += 1;
        } catch (error) {
          check();
          if (error?.message === 'FILES_ZIP32_LIMIT') throw error;
          failedChats += 1;
          log(`files-only conversation failed id=${chat.id}: ${error?.message || error}`);
        } finally {
          conversationDataCache.delete(cacheKey);
          runtime.metrics.projectChatsCompleted = completed;
          runtime.metrics.projectChatsFailed = failedChats;
        }
      }
      check();
      const failedFiles = runtime.metrics[metric + 'Failed'];
      const found = runtime.metrics[metric + 'Found'];
      if (!files.length) {
        if (failedChats || failedFiles) throw new Error(`NO_FILES_RETRIEVED (${failedChats} failed chats, ${failedFiles}/${found} failed files)`);
        setStatus(`No ${label.toLowerCase()} files found in this ${scope}`);
        log(`files-only no files scope=${scope} chats=${completed}`);
        return;
      }
      const partial = Boolean(failedChats || failedFiles);
      const filename = `All_${label}_Files_${scope === 'project' ? 'Project' : 'Chat'}__${safeFilenameBase(scopeName)}__${stamp}${partial ? '__PARTIAL' : ''}.zip`;
      runtime.metrics.filename = filename;
      runtime.metrics.projectZipFilename = filename;
      setStatus(`Building ZIP: ${files.length} files…`);
      const zipBytes = makeStoredZip(files);
      runtime.metrics.projectZipBytes = zipBytes.length;
      check();
      setStatus(`Saving ${files.length} files…`);
      await saveBatchZipToDownloads(filename, zipBytes, scope === 'project' ? 'project' : 'chat-files', scopeName, accountName, browserName, {askSave, check, cancelable: true});
      log(`files-only saved ${filename} files=${files.length}/${found} failedFiles=${failedFiles} chats=${completed}/${chats.length} failedChats=${failedChats}`);
      setStatus(partial ? `Partial ZIP saved: ${files.length}/${found} files; ${failedFiles} failed files, ${failedChats} failed chats` : `Saved: ${filename} (${files.length} files)`);
    } catch (error) {
      const message = String(error?.message || error);
      setStatus(runtime.stop || message === 'STOPPED_BY_USER' ? 'Stopped' : `Error: ${message}`);
      log(`files-only error ${message}`);
    } finally {
      runtime.exporting = false;
      runtime.filesOnlyActive = false;
      runtime.filesOnlyTransferId = '';
      runtime.stop = false;
      render();
    }
  }

  function makeAllChatZipFilename(stamp = projectStamp(), batchIndex = 1, totalBatches = 1, accountName = '', browserName = '', chats = []) {
    const browserPart = underscoreToken(browserName || 'Browser', 'Browser');
    const accountPart = underscoreToken(accountName || 'ChatGPT Account', 'ChatGPT_Account');
    const chatPart = batchChatFilenameToken(chats);
    const prefix = `Export_ALL_Full_Chat__${chatPart}__${browserPart}__${accountPart}__export_${stamp}`;
    if (totalBatches > 1) return `${prefix}__part_${String(batchIndex).padStart(3, '0')}_of_${String(totalBatches).padStart(3, '0')}.zip`;
    return `${prefix}.zip`;
  }

  async function startAllChatExport(effectiveAskSave) {
    if (runtime.exporting) return;
    runtime.exporting = true;
    runtime.stop = false;
    resetMetrics('all-full-chat');
    runtime.clickedExpandKeys = new Set();
    const stamp = projectStamp();
    let handedOff = false;
    try {
      runtime.folderHandle = null;
      await clearBatchFolderHandle();
      await chooseBatchFolder(stamp, 'all-chat', false);
      log(`all-chat save mode=${state.askSave ? 'save-as' : 'autosave'} setOwnLocation=${state.askSave ? 'yes' : 'no'} chatsPerZip=${state.chatsPerZip}`);
      await saveState();
      setStatus('Preparing ALL chat export…');
      const auth = await ensureAuthState();
      const accountName = auth.accountName || auth.accountId || 'ChatGPT Account';
      const browserName = await detectBrowserName();
      runtime.downloadTarget = `Downloads/${batchDownloadFolder('all-chat', '', accountName, browserName)}/`;
      const zipFilename = makeAllChatZipFilename(stamp, 1, 1, accountName, browserName);
      runtime.metrics.projectName = 'ALL Chats';
      runtime.metrics.projectZipFilename = zipFilename;
      runtime.metrics.filename = zipFilename;
      const chats = await discoverAllAccountChats(Date.now());
      runtime.metrics.projectChatsDiscovered = chats.length;
      if (!chats.length) throw new Error('NO_ACCOUNT_CHATS_FOUND');
      log(`all-chat live export autosave target=${runtime.downloadTarget} browser=${browserName} account=${accountName}`);
      if (runtime.stop) throw new Error('STOPPED_BY_USER');
      const response = await runtimeMessage({
        type: 'CGX_START_LIVE_ALL_CHAT_EXPORT',
        chats,
        timeoutSeconds: state.timeout,
        chatsPerZip: state.chatsPerZip,
        returnUrl: location.href,
        stamp,
        zipFilename,
        accountName,
        browserName
      });
      if (!response?.ok) throw new Error(response?.error || 'ALL_CHAT_EXPORT_START_FAILED');
      handedOff = true;
      runtime.liveBatch = true;
      setStatus(`ALL ${chats.length}: opening chats…`);
      log(`all-chat live worker accepted chats=${chats.length}`);
    } catch (error) {
      runtime.exporting = false;
      runtime.stop = false;
      setStatus(String(error.message) === 'STOPPED_BY_USER' ? 'Stopped' : `Error: ${error.message || error}`);
      log(`all-chat error ${error.message || error}`);
      render();
    } finally {
      if (!handedOff) { runtime.exporting = false; runtime.stop = false; }
    }
  }


  // Resolve the current project from its route, never from a different pinned
  // project or a highlighted recent-chat group. A bare /c/ route is accepted
  // only when the same conversation has an unambiguous project-scoped link.
  function fullProjectBasePath() {
    const base = projectBasePath();
    if (base) return base;
    const cid = conversationIdFromPath(currentPath());
    if (!cid) return findProjectBaseFromActiveLinks();
    const matches = new Map();
    for (const a of document.querySelectorAll('a[href*="/c/"]')) {
      const path = sameOriginPath(rawHref(a));
      if (conversationIdFromPath(path) !== cid) continue;
      const id = projectIdFromPath(path);
      if (!id) continue;
      matches.set(id, path.split('/c/')[0]);
    }
    return matches.size === 1 ? matches.values().next().value : '';
  }

  // A canonical project ID is sufficient to query its own metadata even if
  // ChatGPT has hidden the project entry in Pinned/Recent or collapsed Projects.
  async function fullProjectJson(path, projectId, started) {
    guard(started);
    const headers = await chatGptApiHeaders(projectId);
    guard(started);
    const remaining = Math.max(1, state.timeout * 1000 - (Date.now() - started));
    const response = await fetch(`${location.origin}${path}`, {
      method: 'GET', credentials: 'include', cache: 'no-store', headers,
      signal: AbortSignal.timeout(Math.min(30000, remaining))
    });
    guard(started);
    if (!response.ok) throw new Error(`PROJECT_API_HTTP_${response.status}`);
    const data = await response.json();
    guard(started);
    return data;
  }

  function projectMetadataName(data, projectId) {
    // Metadata shapes already used by the project-source flow.
    const candidates = [data?.gizmo?.gizmo, data?.project?.gizmo, data?.gizmo, data?.project, data];
    for (const item of candidates) {
      if (!item || typeof item !== 'object') continue;
      const id = String(item.id || item.gizmo_id || item.project_id || '');
      if (id !== projectId) continue;
      const name = String(item.display?.name || item.name || item.title || '').trim();
      if (name) return name;
    }
    return '';
  }

  async function resolveFullProjectIdentity(started) {
    const identity = getExportIdentity();
    const basePath = fullProjectBasePath();
    if (!basePath) throw new Error('NOT_IN_PROJECT');
    const immutableId = projectIdFromPath(basePath);
    const linkedName = findProjectNameFromLinks(basePath);
    if (linkedName || !immutableId) {
      const projectName = linkedName || identity.projectName;
      if (!projectName) throw new Error('PROJECT_NAME_NOT_FOUND');
      return { basePath, projectName, detached: false };
    }
    const projectId = `g-p-${immutableId}`;
    log(`project identity fallback id=${projectId} source=metadata (project link absent)`);
    const data = await fullProjectJson(`/backend-api/gizmos/${encodeURIComponent(projectId)}`, projectId, started);
    const projectName = projectMetadataName(data, projectId);
    if (!projectName) throw new Error('PROJECT_NAME_NOT_FOUND');
    log(`project identity metadata name=${projectName} id=${projectId}`);
    return { basePath, projectName, detached: true };
  }

  // The sidebar is not a complete project listing when its entry is absent.
  // Use the ID-scoped conversation listing and consume its pagination fully.
  // Never accept an ambiguous/partial response as a successful Full Project.
  async function discoverDetachedProjectChats(started, basePath) {
    const id = projectIdFromPath(basePath);
    if (!id) throw new Error('PROJECT_ID_NOT_FOUND');
    const projectId = `g-p-${id}`;
    const found = new Map();
    const seenCursors = new Set();
    let cursor = '0';
    let expected = null;
    for (let page = 0; page < 1000; page += 1) {
      guard(started);
      if (seenCursors.has(cursor)) throw new Error('PROJECT_PAGINATION_LOOP');
      seenCursors.add(cursor);
      const query = `/backend-api/gizmos/${encodeURIComponent(projectId)}/conversations?cursor=${encodeURIComponent(cursor)}`;
      const data = await fullProjectJson(query, projectId, started);
      const items = Array.isArray(data?.items) ? data.items : data?.conversations;
      if (!Array.isArray(items)) throw new Error('PROJECT_CHAT_LIST_INVALID');
      const returnedProject = String(data?.gizmo_id || data?.project_id || '');
      if (returnedProject && returnedProject !== projectId) throw new Error('PROJECT_CHAT_LIST_ID_MISMATCH');
      if (data?.total != null && Number.isSafeInteger(Number(data.total)) && Number(data.total) >= 0) expected = Number(data.total);
      for (const item of items) {
        const membership = String(item?.gizmo_id || item?.project_id || '');
        if (membership && membership !== projectId) throw new Error('PROJECT_CHAT_MEMBERSHIP_MISMATCH');
        const cid = String(item?.id || item?.conversation_id || '').trim();
        if (!/^[a-z0-9-]{10,}$/i.test(cid)) throw new Error('PROJECT_CHAT_ID_INVALID');
        if (!found.has(cid)) found.set(cid, {
          id: cid,
          url: new URL(`${basePath}/c/${cid}`, location.origin).href,
          titleHint: candidateText(item?.title || item?.name || '')
        });
      }
      const next = data?.next_cursor ?? data?.cursor ?? null;
      const more = data?.has_more === true || data?.hasMore === true;
      log(`project API discovery page=${page + 1} items=${items.length} total=${found.size}`);
      setStatus(`Discovering project… ${found.size} chats`);
      if (next === null || next === '') {
        if (more || (expected !== null && found.size !== expected)) throw new Error('PROJECT_CHAT_LIST_INCOMPLETE');
        return Array.from(found.values());
      }
      if (typeof next !== 'string' && typeof next !== 'number') throw new Error('PROJECT_CURSOR_INVALID');
      cursor = String(next);
    }
    throw new Error('PROJECT_PAGINATION_LIMIT');
  }

  async function startProjectExport(effectiveAskSave) {
    if (runtime.exporting) return;
    runtime.exporting = true;
    runtime.stop = false;
    resetMetrics('project-full');
    runtime.clickedExpandKeys = new Set();
    const stamp = projectStamp();
    let handedOff = false;
    try {
      runtime.folderHandle = null;
      await clearBatchFolderHandle();
      await chooseBatchFolder(stamp, 'project', false);
      log(`project save mode=${state.askSave ? 'save-as' : 'autosave'} setOwnLocation=${state.askSave ? 'yes' : 'no'} chatsPerZip=${state.chatsPerZip}`);
      await saveState();
      setStatus('Preparing project…');
      const started = Date.now();
      const { basePath, projectName, detached } = await resolveFullProjectIdentity(started);
      const auth = await ensureAuthState();
      const accountName = auth.accountName || auth.accountId || 'ChatGPT Account';
      const browserName = await detectBrowserName();
      runtime.metrics.projectName = projectName;
      const zipFilename = makeProjectZipFilename(projectName, stamp, 1, 1, browserName, accountName);
      runtime.metrics.projectZipFilename = zipFilename;
      runtime.metrics.filename = zipFilename;
      log(`project live export start name=${projectName} base=${basePath}`);

      runtime.downloadTarget = `Downloads/${batchDownloadFolder('project', projectName, accountName, browserName)}/`;
      log(`project live export autosave target=${runtime.downloadTarget} browser=${browserName} account=${accountName}`);

      const chats = detached
        ? await discoverDetachedProjectChats(started, basePath)
        : await discoverProjectChats(started, basePath, projectName);
      runtime.metrics.projectChatsDiscovered = chats.length;
      if (!chats.length) throw new Error('NO_PROJECT_CHATS_FOUND');

      if (runtime.stop) throw new Error('STOPPED_BY_USER');
      const response = await runtimeMessage({
        type: 'CGX_START_LIVE_PROJECT_EXPORT',
        chats,
        projectName,
        basePath,
        timeoutSeconds: state.timeout,
        chatsPerZip: state.chatsPerZip,
        returnUrl: location.href,
        stamp,
        zipFilename,
        accountName,
        browserName
      });
      if (!response?.ok) throw new Error(response?.error || 'PROJECT_LIVE_START_FAILED');
      handedOff = true;
      runtime.liveBatch = true;
      setStatus(`Project 1/${chats.length}: opening chat…`);
      log(`project live worker accepted chats=${chats.length}`);
      // The background worker now navigates THIS tab through each chat. This page
      // will be replaced; final ZIP creation happens after the worker returns here.
    } catch (error) {
      runtime.exporting = false;
      runtime.stop = false;
      if (String(error.message) === 'STOPPED_BY_USER') setStatus('Stopped');
      else setStatus(`Error: ${error.message || error}`);
      log(`project error ${error.message || error}`);
      render();
    } finally {
      if (!handedOff) {
        runtime.exporting = false;
        runtime.stop = false;
      }
    }
  }

  function applyLiveProjectProgress(message = {}) {
    runtime.exporting = true;
    runtime.liveBatch = true;
    revealLiveExport();
    if (runtime.stop) { setStatus('Stopping…'); return { ok: true, version: VERSION }; }
    runtime.metrics.projectName = message.projectName || runtime.metrics.projectName;
    runtime.metrics.projectChatsDiscovered = Number(message.total || runtime.metrics.projectChatsDiscovered || 0);
    runtime.metrics.projectChatsCompleted = Number(message.completed || 0);
    runtime.metrics.projectChatsFailed = Number(message.failed || 0);
    runtime.metrics.projectTotalMessages = Number(message.totalMessages || 0);
    runtime.metrics.projectUserMessages = Number(message.userMessages || 0);
    runtime.metrics.projectAgentMessages = Number(message.agentMessages || 0);
    const idx = Number(message.index || 0);
    const total = Number(message.total || 0);
    const title = message.titleHint || message.chatTitle || 'chat';
    runtime.batchContext = `Project ${idx}/${total}`;
    if (message.phase === 'done') setStatus(`Project ${idx}/${total}: ${title} exported`);
    else if (message.phase === 'error') setStatus(`Project ${idx}/${total}: ${title} failed`);
    else setStatus(`Project ${idx}/${total}: exporting ${title}…`);
    log(`project live ${message.phase || 'progress'} ${idx}/${total} ${message.url || ''}`);
    render();
    return { ok: true, version: VERSION };
  }

  async function finalizeLiveProjectExport(message = {}) {
    runtime.exporting = true;
    runtime.liveBatch = true;
    revealLiveExport();
    runtime.batchContext = '';
    resetMetrics('project-full');
    const batchIndex = Math.max(1, Number(message.batchIndex || 1));
    const totalBatches = Math.max(1, Number(message.totalBatches || 1));
    let batchSaved = false;
    let continueExport = false;
    const projectName = String(message.projectName || 'Project');
    const rawResults = Array.isArray(message.results) ? message.results : [];
    const failures = Array.isArray(message.failures) ? message.failures : [];
    const results = uniqueZipNames(rawResults);
    runtime.metrics.projectName = projectName;
    runtime.metrics.projectChatsDiscovered = Number(message.total || (rawResults.length + failures.length));
    runtime.metrics.projectChatsCompleted = results.length;
    runtime.metrics.projectChatsFailed = failures.length;
    runtime.metrics.projectTotalMessages = results.reduce((n, r) => n + Number(r.totalMessages || 0), 0);
    runtime.metrics.projectUserMessages = results.reduce((n, r) => n + Number(r.userMessages || 0), 0);
    runtime.metrics.projectAgentMessages = results.reduce((n, r) => n + Number(r.agentMessages || 0), 0);
    const zipFilename = message.zipFilename || makeProjectZipFilename(projectName, message.stamp || projectStamp(), batchIndex, totalBatches, message.browserName || '', message.accountName || '');
    runtime.metrics.projectZipFilename = zipFilename;
    runtime.metrics.filename = zipFilename;
    (Array.isArray(message.logLines) ? message.logLines : []).forEach((line) => log(`worker ${line}`));

    try {
      if (message.cancelled || runtime.stop) throw new Error('STOPPED_BY_USER');
      if (message.error && !results.length) throw new Error(message.error);
      if (!results.length) throw new Error('NO_PROJECT_CHATS_EXPORTED');
      setStatus('Building project ZIP…');
      const exportedAt = message.exportedAt || new Date().toISOString();
      const index = buildProjectIndex(projectName, results, failures, exportedAt);
      const files = [{ name: 'INDEX.md', content: index }];
      results.forEach((r) => {
        const chatRoot = attachmentRootFromMarkdownFilename(r.filename);
        files.push({ name: `${chatRoot}/${r.filename}`, content: r.markdown });
      });

      const attachmentRefs = [];
      results.forEach((result) => {
        (Array.isArray(result.attachments) ? result.attachments : []).forEach((attachment) => {
          if (!attachment?.name) return;
          attachmentRefs.push({
            chatTitle: result.chatTitle || 'chat',
            markdownFilename: result.filename || '',
            name: attachment.name,
            url: attachment.url || '',
            fileId: String(attachment.fileId || ''),
            conversationId: String(attachment.conversationId || ''),
            projectId: String(attachment.projectId || ''),
            messageId: String(attachment.messageId || ''),
            messageIndex: Number(attachment.messageIndex || 0)
          });
        });
      });

      const downloadRefs = [];
      results.forEach((result) => {
        (Array.isArray(result.downloads) ? result.downloads : []).forEach((entry) => {
          if (!entry?.name) return;
          downloadRefs.push({
            chatTitle: result.chatTitle || 'chat',
            markdownFilename: result.filename || '',
            name: entry.name,
            url: String(entry.url || ''),
            sandboxPath: String(entry.sandboxPath || ''),
            fileId: String(entry.fileId || ''),
            conversationId: String(entry.conversationId || ''),
            projectId: String(entry.projectId || ''),
            messageId: String(entry.messageId || ''),
            messageIndex: Number(entry.messageIndex || 0)
          });
        });
      });

      runtime.metrics.projectAttachmentsFound = attachmentRefs.length;
      runtime.metrics.projectDownloadsFound = downloadRefs.length;
      const usedAttachmentPaths = new Map();
      const usedDownloadPaths = new Map();

      log(`project file export options uploaded=${state.exportUploadedFiles} downloaded=${state.exportDownloadedFiles} uploadsFound=${attachmentRefs.length} downloadsFound=${downloadRefs.length}`);
      if (!state.exportUploadedFiles && attachmentRefs.length) log('project uploaded-file copy disabled by user');
      if (!state.exportDownloadedFiles && downloadRefs.length) log('project downloaded-file copy disabled by user');

      // Create one deterministic Upload/Download folder pair per exported chat,
      // based on the exact Markdown filename.
      results.forEach((result) => {
        const root = attachmentRootFromMarkdownFilename(result.filename || `${result.chatTitle || 'chat'}.md`);
        files.push({ name: `${root}/Upload/`, content: new Uint8Array(0) });
        files.push({ name: `${root}/Download/`, content: new Uint8Array(0) });
      });

      for (let i = 0; state.exportUploadedFiles && i < attachmentRefs.length; i += 1) {
        if (runtime.stop) throw new Error('STOPPED_BY_USER');
        const attachment = attachmentRefs[i];
        const attachmentRoot = attachmentRootFromMarkdownFilename(
          attachment.markdownFilename || `${attachment.chatTitle || 'chat'}.md`
        );
        const fileName = safeZipAttachmentName(attachment.name);
        const zipPath = uniqueZipAttachmentPath(`${attachmentRoot}/Upload/${fileName}`, usedAttachmentPaths);

        if (!attachment.url && !attachment.fileId) {
          runtime.metrics.projectAttachmentsFailed += 1;
          log(`attachment skip ${i + 1}/${attachmentRefs.length} no-download-reference ${attachment.name}`);
          continue;
        }

        try {
          setStatus(`Attachment ${i + 1}/${attachmentRefs.length}: ${attachment.name}`);
          log(`attachment fetch ${i + 1}/${attachmentRefs.length} ${attachment.name} ${attachment.url}`);
          const downloaded = await fetchUploadedFileBytes(attachment.url, attachment);
          files.push({ name: zipPath, content: downloaded.bytes });
          runtime.metrics.projectAttachmentsDownloaded += 1;
          log(`attachment added ${zipPath} bytes=${downloaded.bytes.length}`);
        } catch (error) {
          runtime.metrics.projectAttachmentsFailed += 1;
          log(`attachment error ${attachment.name} ${error?.message || error}`);
        }
      }

      for (let i = 0; state.exportDownloadedFiles && i < downloadRefs.length; i += 1) {
        if (runtime.stop) throw new Error('STOPPED_BY_USER');
        const entry = downloadRefs[i];
        const root = attachmentRootFromMarkdownFilename(
          entry.markdownFilename || `${entry.chatTitle || 'chat'}.md`
        );
        const fileName = safeZipAttachmentName(entry.name);
        const zipPath = uniqueZipAttachmentPath(`${root}/Download/${fileName}`, usedDownloadPaths);

        if (!entry.url) {
          runtime.metrics.projectDownloadsFailed += 1;
          log(`project download skip ${i + 1}/${downloadRefs.length} no-download-url ${entry.name}`);
          continue;
        }

        try {
          setStatus(`Download ${i + 1}/${downloadRefs.length}: ${entry.name}`);
          log(`project download fetch ${i + 1}/${downloadRefs.length} ${entry.name} ${entry.url}`);
          const result = validateDownloadedFilePayload(
            entry.name,
            await fetchDownloadFileBytes(entry.url, entry)
          );
          files.push({ name: zipPath, content: result.bytes });
          runtime.metrics.projectDownloadsDownloaded += 1;
          log(`project download added ${zipPath} bytes=${result.bytes.length}`);
        } catch (error) {
          runtime.metrics.projectDownloadsFailed += 1;
          log(`project download error ${entry.name} ${error?.message || error}`);
        }
      }

      if (runtime.stop) throw new Error('STOPPED_BY_USER');
      const zipBytes = makeStoredZip(files);
      runtime.metrics.projectZipBytes = zipBytes.length;
      log(`project zip files=${files.length} uploads=${runtime.metrics.projectAttachmentsDownloaded}/${runtime.metrics.projectAttachmentsFound} uploadFailed=${runtime.metrics.projectAttachmentsFailed} downloads=${runtime.metrics.projectDownloadsDownloaded}/${runtime.metrics.projectDownloadsFound} downloadFailed=${runtime.metrics.projectDownloadsFailed} bytes=${zipBytes.length} failedChats=${failures.length}`);
      await saveBatchZipToDownloads(zipFilename, zipBytes, 'project', message.projectName || runtime.metrics.projectName || 'Project', message.accountName || '', message.browserName || '');
      log(`project saved ${zipFilename} target=${runtime.downloadTarget || 'Downloads/ChatGPT-Export/'}`);

      // Acknowledge every saved part. The MV3 background worker persists the
      // project cursor and resumes the next batch only after this ACK, so a long
      // ZIP/file phase cannot make the remaining parts disappear.
      const ack = await runtimeMessage({
        type: 'CGX_PROJECT_BATCH_SAVED',
        batchIndex,
        totalBatches,
        zipFilename
      });
      if (!ack?.ok) throw new Error(ack?.error || 'PROJECT_BATCH_ACK_FAILED');
      batchSaved = true;
      continueExport = !ack.done;
      if (continueExport) {
        const next = Number(ack.nextBatchIndex || (batchIndex + 1));
        setStatus(`Saved part ${batchIndex}/${totalBatches}; continuing with part ${next}/${totalBatches}…`);
        log(`project batch continue ${batchIndex}/${totalBatches} next=${next}`);
      } else {
        setStatus(failures.length ? `Saved: ${zipFilename} (${failures.length} error)` : `Saved: ${zipFilename}`);
        log(`project all batches saved ${totalBatches}/${totalBatches}`);
        await clearBatchFolderHandle(message.stamp || '');
      }
      return { ok: true, filename: zipFilename, batchIndex, totalBatches, continueExport, version: VERSION };
    } catch (error) {
      if (String(error.message) === 'STOPPED_BY_USER') setStatus('Stopped');
      else setStatus(`Error: ${error.message || error}`);
      log(`project final error ${error.message || error}`);
      await clearBatchFolderHandle(message.stamp || '');
      try { await runtimeMessage({ type: 'CGX_CANCEL_LIVE_PROJECT_EXPORT' }); } catch { /* best effort */ }
      return { ok: false, error: String(error.message || error), version: VERSION };
    } finally {
      runtime.exporting = Boolean(batchSaved && continueExport);
      runtime.liveBatch = runtime.exporting;
      runtime.batchContext = '';
      runtime.stop = false;
      render();
    }
  }

  function applyLiveAllChatProgress(message = {}) {
    runtime.exporting = true;
    runtime.liveBatch = true;
    revealLiveExport();
    if (runtime.stop) { setStatus('Stopping…'); return { ok: true, version: VERSION }; }
    runtime.metrics.projectName = 'ALL Chats';
    runtime.metrics.projectChatsDiscovered = Number(message.total || runtime.metrics.projectChatsDiscovered || 0);
    runtime.metrics.projectChatsCompleted = Number(message.completed || 0);
    runtime.metrics.projectChatsFailed = Number(message.failed || 0);
    runtime.metrics.projectTotalMessages = Number(message.totalMessages || 0);
    runtime.metrics.projectUserMessages = Number(message.userMessages || 0);
    runtime.metrics.projectAgentMessages = Number(message.agentMessages || 0);
    const idx = Number(message.index || 0), total = Number(message.total || 0);
    const title = message.titleHint || message.chatTitle || 'chat';
    runtime.batchContext = `ALL ${idx}/${total}`;
    if (message.phase === 'done') setStatus(`ALL ${idx}/${total}: ${title} exported`);
    else if (message.phase === 'error') setStatus(`ALL ${idx}/${total}: ${title} failed`);
    else setStatus(`ALL ${idx}/${total}: exporting ${title}…`);
    log(`all-chat live ${message.phase || 'progress'} ${idx}/${total} ${message.url || ''}`);
    render();
    return { ok: true, version: VERSION };
  }

  async function finalizeLiveAllChatExport(message = {}) {
    runtime.exporting = true;
    runtime.liveBatch = true;
    revealLiveExport();
    runtime.batchContext = '';
    resetMetrics('all-full-chat');
    let batchSaved = false;
    let continueExport = false;
    const rawResults = Array.isArray(message.results) ? message.results : [];
    const failures = Array.isArray(message.failures) ? message.failures : [];
    const results = uniqueZipNames(rawResults);
    runtime.metrics.projectName = 'ALL Chats';
    runtime.metrics.projectChatsDiscovered = Number(message.total || (rawResults.length + failures.length));
    runtime.metrics.projectChatsCompleted = results.length;
    runtime.metrics.projectChatsFailed = failures.length;
    runtime.metrics.projectTotalMessages = results.reduce((n, r) => n + Number(r.totalMessages || 0), 0);
    runtime.metrics.projectUserMessages = results.reduce((n, r) => n + Number(r.userMessages || 0), 0);
    runtime.metrics.projectAgentMessages = results.reduce((n, r) => n + Number(r.agentMessages || 0), 0);
    const zipFilename = message.zipFilename || makeAllChatZipFilename(message.stamp || projectStamp(), Number(message.batchIndex || 1), Number(message.totalBatches || 1), message.accountName || authState.accountName || authState.accountId || 'ChatGPT Account', message.browserName || '');
    runtime.metrics.projectZipFilename = zipFilename;
    runtime.metrics.filename = zipFilename;
    (Array.isArray(message.logLines) ? message.logLines : []).forEach((line) => log(`worker ${line}`));
    try {
      if (message.cancelled || runtime.stop) throw new Error('STOPPED_BY_USER');
      if (message.error && !results.length) throw new Error(message.error);
      if (!results.length) throw new Error('NO_ACCOUNT_CHATS_EXPORTED');
      setStatus('Building ALL chat ZIP…');
      const exportedAt = message.exportedAt || new Date().toISOString();
      const index = buildProjectIndex('ALL Chats', results, failures, exportedAt).replace(/^# Full Project - ALL Chats/m, '# Export ALL Full Chat');
      const files = [{ name: 'INDEX.md', content: index }];
      results.forEach((r) => {
        const root = attachmentRootFromMarkdownFilename(r.filename);
        files.push({ name: `${root}/${r.filename}`, content: r.markdown });
        files.push({ name: `${root}/Upload/`, content: new Uint8Array(0) });
        files.push({ name: `${root}/Download/`, content: new Uint8Array(0) });
      });
      const attachmentRefs = [];
      results.forEach((result) => (Array.isArray(result.attachments) ? result.attachments : []).forEach((a) => {
        if (a?.name) attachmentRefs.push({
          markdownFilename: result.filename || '',
          name: a.name,
          url: a.url || '',
          fileId: String(a.fileId || ''),
          conversationId: String(a.conversationId || ''),
          projectId: String(a.projectId || ''),
          messageId: String(a.messageId || '')
        });
      }));
      const downloadRefs = [];
      results.forEach((result) => (Array.isArray(result.downloads) ? result.downloads : []).forEach((e) => {
        if (e?.name) downloadRefs.push({ markdownFilename: result.filename || '', name: e.name, url: String(e.url || ''), sandboxPath: String(e.sandboxPath || ''), fileId: String(e.fileId || ''), conversationId: String(e.conversationId || ''), projectId: String(e.projectId || ''), messageId: String(e.messageId || '') });
      }));
      runtime.metrics.projectAttachmentsFound = attachmentRefs.length;
      runtime.metrics.projectDownloadsFound = downloadRefs.length;
      const usedAttachmentPaths = new Map(), usedDownloadPaths = new Map();
      for (let i = 0; state.exportUploadedFiles && i < attachmentRefs.length; i++) {
        if (runtime.stop) throw new Error('STOPPED_BY_USER');
        const a = attachmentRefs[i], root = attachmentRootFromMarkdownFilename(a.markdownFilename), fileName = safeZipAttachmentName(a.name);
        const zipPath = uniqueZipAttachmentPath(`${root}/Upload/${fileName}`, usedAttachmentPaths);
        if (!a.url && !a.fileId) { runtime.metrics.projectAttachmentsFailed++; log(`all-chat upload skip ${a.name} no-download-reference`); continue; }
        try { setStatus(`Upload ${i + 1}/${attachmentRefs.length}: ${a.name}`); const d = await fetchUploadedFileBytes(a.url, a); files.push({name:zipPath,content:d.bytes}); runtime.metrics.projectAttachmentsDownloaded++; }
        catch (e) { runtime.metrics.projectAttachmentsFailed++; log(`all-chat upload error ${a.name} ${e?.message || e}`); }
      }
      for (let i = 0; state.exportDownloadedFiles && i < downloadRefs.length; i++) {
        if (runtime.stop) throw new Error('STOPPED_BY_USER');
        const e = downloadRefs[i], root = attachmentRootFromMarkdownFilename(e.markdownFilename), fileName = safeZipAttachmentName(e.name);
        const zipPath = uniqueZipAttachmentPath(`${root}/Download/${fileName}`, usedDownloadPaths);
        if (!e.url) { runtime.metrics.projectDownloadsFailed++; continue; }
        try { setStatus(`Download ${i + 1}/${downloadRefs.length}: ${e.name}`); const d = validateDownloadedFilePayload(e.name, await fetchDownloadFileBytes(e.url, e)); files.push({name:zipPath,content:d.bytes}); runtime.metrics.projectDownloadsDownloaded++; }
        catch (err) { runtime.metrics.projectDownloadsFailed++; log(`all-chat download error ${e.name} ${err?.message || err}`); }
      }
      if (runtime.stop) throw new Error('STOPPED_BY_USER');
      const zipBytes = makeStoredZip(files);
      runtime.metrics.projectZipBytes = zipBytes.length;
      await saveBatchZipToDownloads(zipFilename, zipBytes, 'all-chat', '', message.accountName || '', message.browserName || '');
      log(`all-chat saved ${zipFilename} target=${runtime.downloadTarget || 'Downloads/ChatGPT-Export/'}`);

      // p18: identical save/batch behaviour to Full Project. The next batch starts
      // only after chrome.downloads reports this part as physically complete.
      const batchIndex = Number(message.batchIndex || 1);
      const totalBatches = Number(message.totalBatches || 1);
      const ack = await runtimeMessage({
        type: 'CGX_ALL_CHAT_BATCH_SAVED',
        batchIndex,
        totalBatches,
        zipFilename
      });
      if (!ack?.ok) throw new Error(ack?.error || 'ALL_CHAT_BATCH_ACK_FAILED');
      batchSaved = true;
      continueExport = !ack.done;
      if (continueExport) {
        const next = Number(ack.nextBatchIndex || (batchIndex + 1));
        setStatus(`Saved part ${batchIndex}/${totalBatches}; continuing with part ${next}/${totalBatches}…`);
        log(`all-chat batch continue ${batchIndex}/${totalBatches} next=${next}`);
      } else {
        setStatus(failures.length ? `Saved: ${zipFilename} (${failures.length} error)` : `Saved: ${zipFilename}`);
        log(`all-chat all batches saved ${totalBatches}/${totalBatches}`);
        await clearBatchFolderHandle(message.stamp || '');
      }
      return { ok: true, filename: zipFilename, batchIndex, totalBatches, continueExport, version: VERSION };
    } catch (error) {
      setStatus(String(error.message) === 'STOPPED_BY_USER' ? 'Stopped' : `Error: ${error.message || error}`);
      log(`all-chat final error ${error.message || error}`);
      await clearBatchFolderHandle(message.stamp || '');
      try { await runtimeMessage({ type: 'CGX_CANCEL_LIVE_PROJECT_EXPORT' }); } catch { /* best effort */ }
      return { ok: false, error: String(error.message || error), version: VERSION };
    } finally {
      runtime.exporting = Boolean(batchSaved && continueExport);
      runtime.liveBatch = runtime.exporting;
      runtime.batchContext = '';
      runtime.stop = false;
      render();
    }
  }

  async function exportChatDataForProject(message = {}) {
    if (message.liveProject) {
      runtime.exporting = true;
      runtime.liveBatch = true;
      revealLiveExport();
      if (runtime.stop) throw new Error('STOPPED_BY_USER');
      runtime.batchContext = `${message.projectName === 'ALL Chats' ? 'ALL' : 'Project'} ${message.index || 1}/${message.total || '?'}`;
    } else runtime.stop = false;
    runtime.clickedExpandKeys = new Set();
    resetMetrics('project-chat');
    const started = Date.now();
    const deadline = Date.now() + Math.max(4000, Math.min(30000, Number(message.readyTimeoutMs) || 15000));
    while (Date.now() < deadline) {
      if (runtime.stop) throw new Error('STOPPED_BY_USER');
      if (getContainers().length > 0) break;
      await sleep(250);
    }
    let identity = getExportIdentity();

    const requestedProjectName = candidateText(message.projectName || identity.projectName || '');
    const discoveredTitleHint = stripProjectPrefixFromChatTitle(
      candidateText(message.titleHint || ''),
      requestedProjectName
    );

    if (requestedProjectName || discoveredTitleHint) {
      const finalProjectName = requestedProjectName || identity.projectName || '';
      const finalChatTitle = discoveredTitleHint
        || stripProjectPrefixFromChatTitle(identity.chatTitle, finalProjectName)
        || identity.chatTitle;

      identity = Object.assign({}, identity, {
        inProject: Boolean(finalProjectName || identity.inProject),
        projectName: finalProjectName,
        chatTitle: finalChatTitle,
        displayTitle: finalProjectName
          ? `Project - ${finalProjectName} - ${finalChatTitle}`
          : finalChatTitle
      });
    }
    const messages = await collectConversationForExport(started, 'full');
    if (!messages.length) throw new Error('NO_MESSAGES');
    if (state.exportUploadedFiles) await mergeConversationApiUploadsIntoMessages(messages);
    if (state.exportDownloadedFiles) await mergeConversationApiDownloadsIntoMessages(messages);
    const stats = countExportMessages(messages);
    const markdown = buildMarkdown(identity.displayTitle, messages);
    const attachmentMap = new Map();
    messages.forEach((m, messageIndex) => {
      (Array.isArray(m.uploads) ? m.uploads : []).forEach((entry) => {
        const name = cleanUploadedFilename(entry?.name || '');
        if (!name) return;
        const url = normalizeAttachmentUrl(entry?.url || '');
        const fileId = String(entry?.fileId || pointerToFileId(entry?.url || entry?.pointer || '') || '').trim();
        const conversationId = String(entry?.conversationId || currentConversationId() || '').trim();
        const projectId = String(entry?.projectId || currentProjectId() || '').trim();
        const messageId = String(entry?.messageId || '').trim();
        const key = `${name.toLowerCase()}|${url}|${fileId}|${conversationId}`;
        if (!attachmentMap.has(key)) {
          attachmentMap.set(key, {
            name,
            url,
            fileId,
            conversationId,
            projectId,
            messageId,
            messageIndex: messageIndex + 1
          });
        }
      });
    });
    const attachments = Array.from(attachmentMap.values());
    const downloads = downloadRefsFromMessages(messages);
    if (attachments.length) log(`project chat attachments=${attachments.length} downloadable=${attachments.filter((a) => a.url).length}`);
    if (downloads.length) log(`project chat files-to-download=${downloads.length} ${downloads.map((entry) => entry.name).join(' | ')}`);
    return {
      ok: true,
      chatTitle: identity.chatTitle,
      projectName: identity.projectName || message.projectName || '',
      filename: makeFilename(identity),
      markdown,
      totalMessages: messages.length,
      userMessages: stats.user,
      agentMessages: stats.agent,
      attachments,
      downloads,
      source: location.href
    };
  }

  async function saveMarkdown(filename, markdown, saveHandle) {
    if (saveHandle) {
      const writable = await saveHandle.createWritable();
      await writable.write(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }));
      await writable.close();
      return;
    }
    if (runtime.folderHandle) {
      const file = await runtime.folderHandle.getFileHandle(filename, { create: true });
      const writable = await file.createWritable();
      await writable.write(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }));
      await writable.close();
      return;
    }
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.style.display = 'none';
    document.documentElement.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 30000);
  }

  function buildDevLogSnapshot() {
    const folder = runtime.folderHandle ? runtime.folderHandle.name : 'not set';
    return [
      `ChatGPT Export @NoXoZ.be - v${VERSION}`,
      'DEVELOPER LOG EXPORT',
      `exportedAt=${new Date().toISOString()}`,
      `url=${location.href}`,
      `documentTitle=${document.title || 'n/a'}`,
      '',
      `mode=${state.mode}`,
      `exportMode=${state.exportMode}`,
      `projectFullUi=${state.projectFullUi}`,
      `allFullUi=${state.allFullUi}`,
      `projectSourcesUi=${state.projectSourcesUi}`,
      `exportUploadedFiles=${state.exportUploadedFiles}`,
      `exportDownloadedFiles=${state.exportDownloadedFiles}`,
      `visible=${state.visible}`,
      `exporting=${runtime.exporting}`,
      `setOwnLocation=${state.askSave}`,
      `timeout=${state.timeout}s`,
      `folder=${folder}`,
      '',
      'EXPORT INDEX',
      `index.startedAt=${runtime.metrics.exportStartedAt}`,
      `index.exportMode=${runtime.metrics.exportMode}`,
      `index.scrollElement=${runtime.metrics.scrollElement}`,
      `index.crawlScrollElement=${runtime.metrics.crawlScrollElement}`,
      `index.topLoadIterations=${runtime.metrics.topLoadIterations}`,
      `index.crawlSteps=${runtime.metrics.crawlSteps}`,
      `index.expandPasses=${runtime.metrics.expandPasses}`,
      `index.showMoreRounds=${runtime.metrics.showMoreRounds}`,
      `index.showMoreClicked=${runtime.metrics.showMoreClicked}`,
      `index.expandErrors=${runtime.metrics.expandErrors}`,
      `index.collectErrors=${runtime.metrics.collectErrors}`,
      `index.domArticleTurns=${runtime.metrics.domArticleTurns}`,
      `index.domRoleNodes=${runtime.metrics.domRoleNodes}`,
      `index.domGenericMessageNodes=${runtime.metrics.domGenericMessageNodes}`,
      `index.containersSeen=${runtime.metrics.containersSeen}`,
      `index.messagesCollected=${runtime.metrics.messagesCollected}`,
      `index.messagesAfterRange=${runtime.metrics.messagesAfterRange}`,
      `index.markdownChars=${runtime.metrics.markdownChars}`,
      `index.loopBreakReason=${runtime.metrics.loopBreakReason}`,
      `index.filename=${runtime.metrics.filename}`,
      `project.name=${runtime.metrics.projectName}`,
      `project.chatsDiscovered=${runtime.metrics.projectChatsDiscovered}`,
      `project.chatsCompleted=${runtime.metrics.projectChatsCompleted}`,
      `project.chatsFailed=${runtime.metrics.projectChatsFailed}`,
      `project.totalMessages=${runtime.metrics.projectTotalMessages}`,
      `project.userMessages=${runtime.metrics.projectUserMessages}`,
      `project.agentMessages=${runtime.metrics.projectAgentMessages}`,
      `project.attachmentsFound=${runtime.metrics.projectAttachmentsFound}`,
      `project.attachmentsDownloaded=${runtime.metrics.projectAttachmentsDownloaded}`,
      `project.attachmentsFailed=${runtime.metrics.projectAttachmentsFailed}`,
      `project.downloadsFound=${runtime.metrics.projectDownloadsFound}`,
      `project.downloadsDownloaded=${runtime.metrics.projectDownloadsDownloaded}`,
      `project.downloadsFailed=${runtime.metrics.projectDownloadsFailed}`,
      `project.zipBytes=${runtime.metrics.projectZipBytes}`,
      `project.zipFilename=${runtime.metrics.projectZipFilename}`,
      '',
      'RUNTIME LOG',
      ...runtime.logs
    ].join('\n');
  }

  function clearDevLog() {
    runtime.logs.length = 0;
    setStatus('Developer log cleared');
    render();
  }

  async function copyDevLog() {
    const content = buildDevLogSnapshot();
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(content);
      } else {
        const textArea = document.createElement('textarea');
        textArea.value = content;
        textArea.setAttribute('readonly', '');
        textArea.style.position = 'fixed';
        textArea.style.opacity = '0';
        document.documentElement.appendChild(textArea);
        textArea.select();
        const copied = document.execCommand('copy');
        textArea.remove();
        if (!copied) throw new Error('copy command rejected');
      }
      log('developer log copied to clipboard');
      setStatus('Developer log copied');
      render();
    } catch (error) {
      log(`developer log copy error ${error?.message || error}`);
      setStatus(`Log copy error: ${error?.message || error}`);
      render();
    }
  }

  function exportDevLog() {
    try {
      const stamp = new Date().toISOString().replace(/[:T]/g, '-').replace(/\.\d+Z$/, '');
      const filename = `ChatGPT-Export_v${VERSION}_DEV_LOG__${stamp}.log`;
      const blob = new Blob([buildDevLogSnapshot()], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.style.display = 'none';
      document.documentElement.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 30000);
      log(`developer log exported ${filename}`);
      setStatus(`Log saved: ${filename}`);
    } catch (error) {
      log(`developer log export error ${error?.message || error}`);
      setStatus(`Log export error: ${error?.message || error}`);
    }
  }

  async function pickFolder() {
    if (typeof window.showDirectoryPicker !== 'function') { setStatus('Folder picker unsupported'); return; }
    try {
      runtime.folderHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
      await clearBatchFolderHandle();
      setStatus(`Target: ${runtime.folderHandle.name}`);
      render();
    } catch (error) {
      if (error.name !== 'AbortError') setStatus(`Folder error: ${error.message}`);
    }
  }

  function isDocumentScroller(el) {
    return !el || el === document.scrollingElement || el === document.documentElement || el === document.body;
  }

  function scrollMetrics(el) {
    if (isDocumentScroller(el)) {
      const root = document.scrollingElement || document.documentElement;
      return {
        top: Math.round(window.scrollY || root.scrollTop || document.documentElement.scrollTop || document.body.scrollTop || 0),
        clientHeight: Math.round(window.innerHeight || root.clientHeight || 0),
        scrollHeight: Math.round(Math.max(root.scrollHeight || 0, document.documentElement.scrollHeight || 0, document.body.scrollHeight || 0))
      };
    }
    return {
      top: Math.round(el.scrollTop || 0),
      clientHeight: Math.round(el.clientHeight || 0),
      scrollHeight: Math.round(el.scrollHeight || 0)
    };
  }

  function scrollToPosition(el, top) {
    const value = Math.max(0, Math.round(Number(top) || 0));
    if (isDocumentScroller(el)) {
      const root = document.scrollingElement || document.documentElement;
      try { root.scrollTop = value; } catch { /* ignored */ }
      try { document.documentElement.scrollTop = value; } catch { /* ignored */ }
      try { document.body.scrollTop = value; } catch { /* ignored */ }
      try { window.scrollTo(0, value); } catch { /* ignored */ }
      return;
    }
    try { el.scrollTop = value; } catch { /* ignored */ }
    try { el.scrollTo({ top: value, behavior: 'auto' }); } catch { /* ignored */ }
  }

  function visibleRect(el) {
    try { return el.getBoundingClientRect(); } catch { return { width: 0, height: 0, top: 0, bottom: 0 }; }
  }

  function isVisibleElement(el) {
    if (!el || el.closest?.(`#${WIDGET_ID}`)) return false;
    const r = visibleRect(el);
    if (r.width <= 0 || r.height <= 0) return false;
    if (r.bottom < -100 || r.top > window.innerHeight + 100) return false;
    return true;
  }

  function countContainersInside(el, containers) {
    if (!containers.length) return 0;
    if (isDocumentScroller(el)) return containers.length;
    let count = 0;
    for (const c of containers) {
      try { if (el.contains(c)) count += 1; } catch { /* ignored */ }
    }
    return count;
  }

  function describeScrollElement(el) {
    if (isDocumentScroller(el)) return 'document';
    const id = el.id ? `#${el.id}` : '';
    const cls = String(el.className || '').split(/\s+/).filter(Boolean).slice(0, 4).join('.');
    return `${el.tagName.toLowerCase()}${id}${cls ? `.${cls}` : ''}`;
  }

  function findChatScrollElement() {
    const containers = getContainers();
    const candidates = new Set();
    const root = document.scrollingElement || document.documentElement;
    candidates.add(root);
    candidates.add(document.documentElement);
    candidates.add(document.body);

    const sample = [containers[0], containers[Math.floor(containers.length / 2)], containers[containers.length - 1]].filter(Boolean);
    for (const node of sample) {
      let el = node?.parentElement;
      while (el && el !== document.documentElement) {
        if (!widget || (el !== widget && !widget.contains(el))) candidates.add(el);
        el = el.parentElement;
      }
    }

    document.querySelectorAll('main, [role="main"], div[class*="overflow"], div[class*="scroll"], section').forEach((el) => {
      if (!widget || (el !== widget && !widget.contains(el))) candidates.add(el);
    });

    let best = root;
    let bestScore = -1;
    for (const el of candidates) {
      if (!el || (widget && (el === widget || widget.contains(el)))) continue;
      const m = scrollMetrics(el);
      const overflow = Math.max(0, m.scrollHeight - m.clientHeight);
      if (overflow < 80) continue;
      const inside = countContainersInside(el, containers);
      if (containers.length && inside <= 0) continue;
      let overflowBoost = 0;
      try {
        const oy = getComputedStyle(el).overflowY || '';
        if (/auto|scroll|overlay/i.test(oy)) overflowBoost = 50000;
      } catch { /* ignored */ }
      const tagBoost = el.tagName === 'MAIN' ? 20000 : 0;
      const score = inside * 1000000 + overflowBoost + tagBoost + overflow;
      if (score > bestScore) {
        best = el;
        bestScore = score;
      }
    }
    return best;
  }

  async function loadFromTop(started) {
    const scrollEl = findChatScrollElement();
    runtime.metrics.scrollElement = describeScrollElement(scrollEl);
    log(`scroll-element=${runtime.metrics.scrollElement}`);
    let stable = 0, lastHeight = -1, lastCount = -1, lastTop = -1;
    for (let i = 0; i < 90 && stable < 6; i += 1) {
      guard(started);
      scrollToPosition(scrollEl, 0);
      await sleep(360);
      await expandVisible(started);
      const m = scrollMetrics(scrollEl);
      const c = getContainers().length;
      stable = (m.top <= 2 && m.scrollHeight === lastHeight && c === lastCount && m.top === lastTop) ? stable + 1 : 0;
      lastHeight = m.scrollHeight; lastCount = c; lastTop = m.top;
      runtime.metrics.topLoadIterations = i + 1;
      runtime.metrics.containersSeen = Math.max(runtime.metrics.containersSeen, c);
      setStatus(`Loading top… ${c}`);
    }
    scrollToPosition(scrollEl, 0);
    await sleep(300);
    await expandVisible(started);
  }

  function apiMessageRole(message) {
    const raw = String(message?.author?.role || message?.role || '').toLowerCase();
    if (raw === 'user') return 'User';
    if (raw === 'assistant' || raw === 'agent') return 'Assistant';
    return '';
  }

  function apiMessageIsUserVisible(message, role) {
    if (!message || !role) return false;
    if (message?.metadata?.is_visually_hidden_from_conversation === true) return false;

    // p26: API conversation trees also contain internal reasoning/tool traffic.
    // Export only what belongs to the visible user/assistant conversation.
    if (role === 'Assistant') {
      const recipient = String(message?.recipient || message?.metadata?.recipient || '').trim().toLowerCase();
      if (recipient && !['all', 'final'].includes(recipient)) return false;

      const channel = String(message?.channel || message?.metadata?.channel || '').trim().toLowerCase();
      if (channel && !['final', 'commentary'].includes(channel)) return false;

      const contentType = String(message?.content?.content_type || message?.content?.type || '').trim().toLowerCase();
      const internalTypes = new Set([
        'thoughts', 'reasoning', 'reasoning_recap', 'analysis',
        'tool_call', 'tool_calls', 'tool_result', 'tool_results',
        'computer_initialize_state', 'computer_output',
        'tether_browsing_display', 'execution_output'
      ]);
      if (internalTypes.has(contentType)) return false;

      const authorName = String(message?.author?.name || '').trim().toLowerCase();
      if (authorName && /(?:tool|python|container|browser|web|computer|code)/.test(authorName)) return false;
    }

    return true;
  }

  function firstMetadataString(value, keys) {
    if (!value || typeof value !== 'object') return '';
    const wanted = new Set((Array.isArray(keys) ? keys : []).map((key) => String(key).toLowerCase()));
    return deepStringByKeys(value, wanted).trim();
  }

  function normalizeModelDisplayName(rawValue) {
    let raw = String(rawValue || '').trim();
    if (!raw) return '';

    raw = raw.replace(/^model[:\s_-]*/i, '').trim();
    const lower = raw.toLowerCase();

    // Keep model families human-readable without hard-coding a closed list.
    // This supports current and future GPT/Work model slugs while preserving
    // meaningful suffixes such as Sol, Astra, Luna, Pro, Mini, etc.
    if (/^gpt[-_. ]/i.test(raw)) {
      let remainder = raw.replace(/^gpt[-_. ]*/i, '');
      remainder = remainder.replace(/^(\d+)[-_](\d+)(?=$|[-_\s])/, '$1.$2');
      const parts = remainder.split(/[-_\s]+/).filter(Boolean);
      if (!parts.length) return 'GPT';
      const version = parts.shift();
      const suffix = parts.map((part) => {
        const p = String(part).toLowerCase();
        if (/^\d+$/.test(p)) return p;
        if (p === 'xhigh') return 'Extra High';
        if (p === 'xh') return 'Extra High';
        return p.charAt(0).toUpperCase() + p.slice(1);
      }).join(' ');
      return `GPT-${version}${suffix ? ` ${suffix}` : ''}`;
    }

    if (/^o\d/i.test(raw)) {
      return raw.replace(/_/g, '-');
    }

    return raw.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function normalizeModelEffort(rawValue) {
    const raw = String(rawValue || '').trim();
    if (!raw) return '';
    const key = raw.toLowerCase().replace(/[\s-]+/g, '_');
    const map = {
      instant: 'Instant',
      none: 'Instant',
      minimal: 'Minimal',
      low: 'Low',
      medium: 'Medium',
      high: 'High',
      xhigh: 'Extra High',
      extra_high: 'Extra High',
      extra_high_reasoning: 'Extra High',
      max: 'Extra High'
    };
    return map[key] || raw.replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());
  }

  function apiMessageModelInfo(message) {
    if (!message || typeof message !== 'object') return null;
    const metadata = message.metadata && typeof message.metadata === 'object' ? message.metadata : {};

    const rawModel = firstMetadataString(metadata, [
      'model_slug', 'requested_model_slug', 'default_model_slug',
      'model_name', 'model_id', 'requested_model', 'model'
    ]) || firstMetadataString(message, [
      'model_slug', 'requested_model_slug', 'model_name', 'model_id'
    ]);
    if (!rawModel) return null;

    const rawEffort = firstMetadataString(metadata, [
      'reasoning_effort', 'thinking_effort', 'reasoning_level',
      'thinking_level', 'effort'
    ]);
    const rawMode = firstMetadataString(metadata, [
      'model_mode', 'product_mode', 'chat_mode'
    ]);

    const model = normalizeModelDisplayName(rawModel);
    const effort = normalizeModelEffort(rawEffort);
    const mode = String(rawMode || '').trim();

    const extras = [];
    if (mode && !model.toLowerCase().includes(mode.toLowerCase())) extras.push(normalizeModelDisplayName(mode));
    if (effort && !model.toLowerCase().includes(effort.toLowerCase())) extras.push(effort);

    const label = [model, ...extras].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    if (!label) return null;
    return { rawModel, rawEffort, rawMode, label };
  }

  function modelUsageTransitions(messages) {
    const transitions = [];
    let lastKey = '';
    let lastUserMessageNumber = 1;

    (Array.isArray(messages) ? messages : []).forEach((message, index) => {
      const messageNumber = index + 1;
      if (message?.role === 'User') lastUserMessageNumber = messageNumber;

      const info = message?.modelInfo;
      const label = String(info?.label || '').trim();
      if (!label) return;

      const key = label.toLowerCase();
      if (key === lastKey) return;
      lastKey = key;

      transitions.push({
        label,
        messageNumber: message?.role === 'User' ? messageNumber : lastUserMessageNumber
      });
    });

    return transitions;
  }

  function apiContentPartToMarkdown(part) {
    if (part == null) return '';
    if (typeof part === 'string') return part;
    if (typeof part !== 'object') return String(part);

    // Current ChatGPT text/message payloads normally expose strings in parts[].
    // Keep a few structured-text fallbacks for multimodal/current variants, but
    // deliberately ignore file/image pointer objects here: those are handled by
    // the dedicated Upload/Download collectors and must not become fake prose.
    for (const value of [part.text, part.content, part.caption, part.transcript]) {
      if (typeof value === 'string' && value.trim()) return value;
      if (value && typeof value === 'object' && typeof value.value === 'string' && value.value.trim()) return value.value;
    }
    if (Array.isArray(part.parts)) {
      return part.parts.map(apiContentPartToMarkdown).filter(Boolean).join('\n\n');
    }
    return '';
  }

  function apiMessageText(message) {
    const content = message?.content;
    if (!content) return '';

    if (typeof content === 'string') return content.trim();
    const contentType = String(content?.content_type || content?.type || '').toLowerCase();
    const parts = Array.isArray(content?.parts) ? content.parts : [];
    let text = parts.map(apiContentPartToMarkdown).filter(Boolean).join('\n\n').trim();

    if (!text) {
      for (const value of [content.text, content.result, content.output_text]) {
        if (typeof value === 'string' && value.trim()) { text = value.trim(); break; }
      }
    }

    // Code payloads can arrive as plain text without fences.
    if (text && /^(?:code|python|json|javascript|typescript|shell|bash)$/i.test(contentType)) {
      return `\`\`\`\n${text}\n\`\`\``;
    }
    return text;
  }

  function apiConversationMessageObjects(data) {
    if (Array.isArray(data?.messages) && data.messages.length) return data.messages;

    const mapping = data?.mapping || {};
    const current = String(data?.current_node || data?.currentNode || '').trim();
    if (current && mapping[current]) {
      const chain = [];
      const seen = new Set();
      let id = current;
      while (id && mapping[id] && !seen.has(id)) {
        seen.add(id);
        const node = mapping[id];
        if (node?.message) chain.push(node.message);
        id = String(node?.parent || '').trim();
      }
      chain.reverse();
      if (chain.length) return chain;
    }

    return Object.values(mapping)
      .map((node) => node?.message || null)
      .filter(Boolean)
      .sort((a, b) => {
        const at = Number(a?.create_time || a?.createTime || 0);
        const bt = Number(b?.create_time || b?.createTime || 0);
        return at - bt;
      });
  }

  function apiConversationToExportMessages(data) {
    const objects = apiConversationMessageObjects(data);
    const out = [];
    const seen = new Set();

    objects.forEach((message, index) => {
      if (!message || typeof message !== 'object') return;
      const role = apiMessageRole(message);
      if (!role) return; // only User / Assistant are exportable
      if (!apiMessageIsUserVisible(message, role)) return;

      const text = apiMessageText(message);
      if (!text) return;
      const id = String(message?.id || '').trim();
      const key = id || `${index}:${role}:${text.slice(0, 200)}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({
        role,
        text,
        index: out.length + 1,
        order: index,
        modelInfo: apiMessageModelInfo(message),
        uploads: [],
        downloads: []
      });
    });

    return out;
  }

  async function collectConversationFromApi() {
    const cid = currentConversationId();
    if (!cid) throw new Error('CONVERSATION_ID_MISSING');
    const data = await fetchConversationJson(cid, currentProjectId());
    const messages = apiConversationToExportMessages(data);
    if (!messages.length) throw new Error('API_NO_MESSAGES');
    return messages;
  }

  function bestEffortVisualTop() {
    const candidates = new Set();
    const root = document.scrollingElement || document.documentElement;
    candidates.add(root);
    candidates.add(document.documentElement);
    candidates.add(document.body);

    const containers = getContainers();
    const sample = [containers[0], containers[containers.length - 1]].filter(Boolean);
    sample.forEach((node) => {
      let el = node?.parentElement;
      for (let depth = 0; el && depth < 12; depth += 1, el = el.parentElement) {
        if (!widget || (el !== widget && !widget.contains(el))) candidates.add(el);
      }
    });

    for (const el of candidates) {
      if (!el) continue;
      try {
        const m = scrollMetrics(el);
        if (isDocumentScroller(el) || m.scrollHeight > m.clientHeight + 80) scrollToPosition(el, 0);
      } catch { /* best effort only */ }
    }
    try { window.scrollTo(0, 0); } catch { /* ignored */ }
  }

  async function collectConversationForExport(started, exportMode = state.exportMode) {
    // FULL/START/END must be based on the complete conversation, not on the
    // virtualized ChatGPT DOM. The DOM often contains only ~20 visible turns.
    // API-first makes single-chat and per-chat project export independent of
    // scrolling. Keep the existing scroll collector as a compatibility fallback.
    try {
      guard(started);
      // Preserve the traditional visible "go to top" behaviour as a best effort,
      // but do not rely on it for completeness anymore.
      bestEffortVisualTop();
      runtime.metrics.topLoadIterations = Math.max(runtime.metrics.topLoadIterations, 1);
      await sleep(80);
      setStatus('Loading complete conversation…');
      const apiMessages = await collectConversationFromApi();
      runtime.metrics.messagesCollected = apiMessages.length;
      runtime.metrics.loopBreakReason = 'api-complete-conversation';
      log(`conversation collector=api messages=${apiMessages.length}`);
      setStatus(`Collected ${apiMessages.length} messages`);
      return apiMessages;
    } catch (error) {
      log(`conversation api collector failed ${error?.message || error}; falling back to DOM scroll`);
    }

    const all = new Map();
    if (exportMode === 'full' || exportMode === 'start') await loadFromTop(started);
    await expandVisible(started);
    collectVisibleMessages(all);

    if (exportMode === 'full' || exportMode === 'end') {
      await crawlDownAndCollect(started, all);
    }

    const messages = Array.from(all.values()).sort((a, b) => a.order - b.order);
    runtime.metrics.messagesCollected = messages.length;
    runtime.metrics.containersSeen = Math.max(runtime.metrics.containersSeen, getContainers().length);
    log(`conversation collector=dom messages=${messages.length} containersSeen=${runtime.metrics.containersSeen}`);
    setStatus(`Collected ${messages.length} messages`);
    return messages;
  }

  async function crawlDownAndCollect(started, all) {
    const scrollEl = findChatScrollElement();
    runtime.metrics.crawlScrollElement = describeScrollElement(scrollEl);
    log(`crawl-scroll-element=${runtime.metrics.crawlScrollElement}`);
    let metrics = scrollMetrics(scrollEl);
    const step = Math.max(420, Math.floor((metrics.clientHeight || window.innerHeight || 720) * 0.62));
    let lastTop = metrics.top;
    let lastHeight = metrics.scrollHeight;
    let lastSize = all.size;
    let noProgress = 0;
    let repeatedState = 0;
    let previousSignature = '';

    for (let i = 0; i < 420; i += 1) {
      guard(started);
      await expandVisible(started);
      collectVisibleMessages(all);
      metrics = scrollMetrics(scrollEl);
      runtime.metrics.crawlSteps = i + 1;
      runtime.metrics.messagesCollected = Math.max(runtime.metrics.messagesCollected, all.size);
      setStatus(`Collecting… ${all.size} @${metrics.top}`);

      const maxTop = Math.max(0, metrics.scrollHeight - metrics.clientHeight);
      const atBottom = maxTop > 0 && metrics.top >= maxTop - 8;
      if (atBottom) {
        runtime.metrics.loopBreakReason = 'bottom';
        break;
      }

      const signature = `${metrics.top}:${metrics.scrollHeight}:${all.size}`;
      repeatedState = signature === previousSignature ? repeatedState + 1 : 0;
      previousSignature = signature;
      if (repeatedState >= 8) {
        runtime.metrics.loopBreakReason = 'repeated-scroll-state';
        log(`crawl loop-guard repeated-state top=${metrics.top} height=${metrics.scrollHeight} size=${all.size}`);
        break;
      }

      const beforeTop = metrics.top;
      const beforeSize = all.size;
      const beforeHeight = metrics.scrollHeight;
      const nextTop = Math.min(beforeTop + step, maxTop || beforeTop + step);
      scrollToPosition(scrollEl, nextTop);
      await sleep(320);

      const after = scrollMetrics(scrollEl);
      const advanced = after.top > beforeTop + 4;
      const gotNewMessages = all.size > beforeSize;
      const heightChanged = Math.abs(after.scrollHeight - beforeHeight) > 8;
      if (!advanced && !gotNewMessages && !heightChanged) noProgress += 1;
      else noProgress = 0;

      lastTop = after.top;
      lastHeight = after.scrollHeight;
      lastSize = all.size;

      if (noProgress >= 10) {
        runtime.metrics.loopBreakReason = 'no-scroll-progress';
        log(`crawl loop-guard no-progress top=${after.top} size=${all.size}`);
        break;
      }
    }

    if (runtime.metrics.loopBreakReason === 'n/a') {
      runtime.metrics.loopBreakReason = 'max-steps';
      log(`crawl stopped max-steps size=${all.size}`);
    }

    await expandVisible(started);
    collectVisibleMessages(all);
  }

  function messageContainerFor(node) {
    if (!node || node.closest?.(`#${WIDGET_ID}`)) return null;
    const selector = [
      'article[data-testid^="conversation-turn-"]',
      'article[data-testid*="conversation"]',
      'article[data-testid*="message"]',
      '[data-testid^="conversation-turn-"]',
      '[data-message-author-role]',
      '[data-author-role]',
      '[data-testid*="user-message"]',
      '[data-testid*="assistant-message"]',
      '[data-testid*="message"]'
    ].join(',');
    const container = node.closest?.(selector) || null;
    if (container && (!widget || (container !== widget && !widget.contains(container)))) return container;
    return null;
  }

  function expandButtonKey(button) {
    try {
      const container = messageContainerFor(button);
      const containerId = container
        ? (container.getAttribute?.('data-testid') || container.id || `order-${containerOrder(container, 0)}`)
        : 'global';
      const raw = [
        button?.innerText,
        button?.textContent,
        button?.getAttribute?.('aria-label'),
        button?.getAttribute?.('title'),
        button?.getAttribute?.('data-testid')
      ].filter(Boolean).join(' ');
      const rect = button?.getBoundingClientRect?.();
      const pos = rect ? `${Math.round(rect.left)}x${Math.round(rect.top)}` : 'nopos';
      return `${containerId}:${pos}:${norm(raw).slice(0, 120)}`;
    } catch (error) {
      runtime.metrics.expandErrors += 1;
      log(`expand key error ${error?.message || error}`);
      return `expand-error:${Date.now()}:${Math.random()}`;
    }
  }

  function isExpandableButton(button) {
    try {
      if (!button || button.closest?.(`#${WIDGET_ID}`) || !isVisibleElement(button)) return false;
      const container = messageContainerFor(button);
      if (!container) return false;
      const raw = [
        button.innerText,
        button.textContent,
        button.getAttribute?.('aria-label'),
        button.getAttribute?.('title'),
        button.getAttribute?.('data-testid')
      ].filter(Boolean).join(' ');
      const t = norm(raw);
      if (!t) return false;
      if (/show\s*more|read\s*more|expand|show\s*full|voir\s*plus|afficher\s*plus|afficher\s*la\s*suite|développer|click\s*to\s*expand/i.test(t)) return true;
      if (/^(…|\.\.\.|more)$/i.test(t)) return true;
      return false;
    } catch (error) {
      runtime.metrics.expandErrors += 1;
      log(`expand filter error ${error?.message || error}`);
      return false;
    }
  }

  async function expandVisible(started) {
    for (let round = 0; round < 4; round += 1) {
      let buttons = [];
      try {
        buttons = Array.from(document.querySelectorAll('button, [role="button"]')).filter(isExpandableButton);
      } catch (error) {
        runtime.metrics.expandErrors += 1;
        log(`expand scan error ${error?.message || error}`);
        break;
      }
      let clicked = 0;
      for (const b of buttons) {
        guard(started);
        try {
          const key = expandButtonKey(b);
          if (runtime.clickedExpandKeys?.has(key)) continue;
          b.scrollIntoView?.({ block: 'center', inline: 'nearest', behavior: 'auto' });
          await sleep(40);
          b.click?.();
          runtime.clickedExpandKeys?.add(key);
          clicked += 1;
          await sleep(140);
        } catch (error) {
          runtime.metrics.expandErrors += 1;
          log(`expand click error ${error?.message || error}`);
        }
        if (clicked > 80) break;
      }
      runtime.metrics.expandPasses += 1;
      if (!clicked) break;
      runtime.metrics.showMoreRounds += 1;
      runtime.metrics.showMoreClicked += clicked;
      log(`showMore clicked=${clicked} total=${runtime.metrics.showMoreClicked}`);
      await sleep(180);
    }
  }

  function containerOrder(container, fallback) {
    if (!container) return fallback + 100000;
    const testid = container.getAttribute?.('data-testid') || '';
    const m = testid.match(/conversation-turn-(\d+)/i);
    if (m) return Number(m[1]);
    const id = container.id || '';
    const im = id.match(/(\d+)/);
    if (im) return Number(im[1]);
    return fallback + 100000;
  }

  function messageKey(container, role, text, order) {
    const testid = container?.getAttribute?.('data-testid');
    if (testid) return testid;
    return `${order}:${role}:${text.slice(0, 160)}`;
  }

  function dedupeElements(nodes) {
    const out = [];
    const seen = new Set();
    for (const n of nodes || []) {
      if (!n || seen.has(n)) continue;
      if (widget && (n === widget || widget.contains(n))) continue;
      seen.add(n);
      out.push(n);
    }
    return out;
  }

  function updateDomMetrics() {
    try { runtime.metrics.domArticleTurns = document.querySelectorAll('article[data-testid^="conversation-turn-"], [data-testid^="conversation-turn-"]').length; } catch { runtime.metrics.domArticleTurns = -1; }
    try { runtime.metrics.domRoleNodes = document.querySelectorAll('[data-message-author-role], [data-author-role]').length; } catch { runtime.metrics.domRoleNodes = -1; }
    try { runtime.metrics.domGenericMessageNodes = document.querySelectorAll('[data-testid*="message"], [data-testid*="conversation"]').length; } catch { runtime.metrics.domGenericMessageNodes = -1; }
  }

  const ATTACHMENT_EXPLICIT_SELECTOR = [
    '[data-filename]',
    '[data-file-name]',
    '[data-testid*="attachment" i]',
    '[data-testid*="file-upload" i]',
    '[data-testid*="uploaded-file" i]',
    '[data-testid*="file-preview" i]',
    '[aria-label*="attachment" i]',
    '[aria-label*="attached file" i]',
    '[aria-label*="uploaded file" i]',
    'a[download]',
    'a[href*="files.oaiusercontent.com" i]',
    'a[href*="/backend-api/files/" i]',
    'a[href*="/files/" i]',
    'a[href*="/file/" i]'
  ].join(',');

  function cleanUploadedFilename(value) {
    let s = String(value || '').replace(/\u00a0/g, ' ').trim();
    if (!s) return '';

    // Remove common UI verbs/labels without touching the real filename.
    s = s.replace(/^(?:file\s+uploaded|uploaded\s+file|attached\s+file|attachment|file|download|open|remove|delete|preview|télécharger|ouvrir|supprimer|fichier\s+téléversé|fichier\s+joint|pièce\s+jointe)\s*[:\-–—]*\s*/i, '');
    s = s.replace(/\s+(?:download|open|remove|delete|preview|télécharger|ouvrir|supprimer)\s*$/i, '');
    s = s.replace(/\s+\d+(?:[.,]\d+)?\s*(?:bytes?|b|kb|mb|gb|kib|mib|gib)\s*$/i, '');
    s = s.replace(/\s+/g, ' ').trim();

    if (!s || s.length > 255) return '';
    if (/^(?:https?:|blob:|data:|javascript:)/i.test(s)) return '';
    return s;
  }

  const SUPPORTED_FILE_EXTENSIONS_PATTERN = '(?:zip|pdf|md|markdown|txt|csv|json|xml|ya?ml|docx?|xlsx?|pptx?|odt|ods|odp|png|jpe?g|gif|webp|svg|bmp|tiff?|mp3|wav|flac|ogg|m4a|mp4|mov|avi|mkv|webm|tar|gz|tgz|bz2|xz|7z|rar|sql|sqlite|db|py|js|mjs|cjs|ts|tsx|jsx|css|scss|sh|bash|zsh|ps1|bat|cmd|log|kdbx|pem|crt|cer|key)';
  const SUPPORTED_FILE_EXTENSIONS_RE = new RegExp(`\.${SUPPORTED_FILE_EXTENSIONS_PATTERN}$`, 'i');

  function canonicalDownloadFilename(value) {
    let s = cleanUploadedFilename(value);
    if (!s) return '';

    const fileExt = SUPPORTED_FILE_EXTENSIONS_PATTERN;
    const suffix = '(?:(?:Document|File|Artifact)?(?:Open|Download|Preview|View|Télécharger|Telecharger|Ouvrir))+';
    const re = new RegExp(`^(.+\.${fileExt})${suffix}$`, 'i');
    const m = s.match(re);
    if (m) s = m[1];

    return cleanUploadedFilename(s);
  }

  function looksLikeUploadedFilename(value) {
    const s = cleanUploadedFilename(value);
    if (!s || s.includes('\n')) return false;
    // Do not accept CSS utility classes or decimal fragments such as "px-2.5"
    // as filenames. Generated/downloadable artifacts must end with a known file
    // extension, while uncommon explicit filenames are still accepted through
    // data-filename/download attributes before canonicalization.
    return SUPPORTED_FILE_EXTENSIONS_RE.test(s);
  }

  function filenameCandidatesFromText(value) {
    const raw = String(value || '').replace(/\r/g, '\n');
    const out = [];
    const seen = new Set();

    const add = (candidate, explicit = false) => {
      const cleaned = cleanUploadedFilename(candidate);
      if (!cleaned) return;
      if (!explicit && !looksLikeUploadedFilename(cleaned)) return;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      out.push(cleaned);
    };

    for (const lineRaw of raw.split(/\n+/)) {
      let line = lineRaw.trim();
      if (!line) continue;

      // A file card often renders "name.ext  123 KB" on one visual line.
      line = line.replace(/\s+\d+(?:[.,]\d+)?\s*(?:bytes?|b|kb|mb|gb|kib|mib|gib)\s*$/i, '').trim();

      if (looksLikeUploadedFilename(line)) {
        const wordCount = line.split(/\s+/).filter(Boolean).length;
        const sentenceLike = wordCount > 9 || /^(?:tu\s+peux|peux[- ]?tu|pouvez[- ]?vous|je\s+veux|fais(?:-moi)?|faites|cr[ée]e?|create|make|g[eé]n[eè]re|nomm[ée]|appelle)/i.test(line);
        if (!sentenceLike) add(line);
        continue;
      }

      // Pull one filename-looking span out of labels such as
      // "Download report final.pdf".
      const m = line.match(/(?:^|\s)([^<>"|?*\n]{1,240}\.[a-z0-9][a-z0-9._+-]{0,15})(?=\s|$)/i);
      if (m) add(m[1]);
    }
    return out;
  }

  function uploadedFilenameFromHref(href) {
    try {
      const u = new URL(String(href || ''), location.href);

      for (const key of ['filename', 'file_name', 'name', 'download']) {
        const value = decodeURIComponent(String(u.searchParams.get(key) || '').trim());
        if (looksLikeUploadedFilename(value)) return cleanUploadedFilename(value);
      }

      const last = decodeURIComponent((u.pathname.split('/').pop() || '').trim());
      return looksLikeUploadedFilename(last) ? cleanUploadedFilename(last) : '';
    } catch {
      return '';
    }
  }

  function normalizeAttachmentUrl(value) {
    const raw = String(value || '').trim();
    if (!raw || /^(?:blob:|data:|javascript:|mailto:)/i.test(raw)) return '';
    try {
      const u = new URL(raw, location.href);
      if (!/^https?:$/i.test(u.protocol)) return '';
      return u.href;
    } catch {
      return '';
    }
  }

  function attachmentUrlFromElement(el) {
    if (!el) return '';

    const preferredAttrs = [
      'href',
      'data-url',
      'data-download-url',
      'data-file-url',
      'data-attachment-url',
      'data-src',
      'src'
    ];

    for (const attr of preferredAttrs) {
      const normalized = normalizeAttachmentUrl(el.getAttribute?.(attr));
      if (normalized && isLikelyAttachmentUrl(normalized)) return normalized;
    }

    // ChatGPT changes attachment card markup regularly. Inspect every attribute
    // for a real attachment-looking URL, including unknown data-* attributes.
    try {
      for (const attr of Array.from(el.attributes || [])) {
        const normalized = normalizeAttachmentUrl(attr?.value);
        if (normalized && isLikelyAttachmentUrl(normalized)) return normalized;
      }
    } catch { /* ignored */ }

    try {
      const links = Array.from(el.querySelectorAll?.('a[href]') || []);
      for (const a of links) {
        const normalized = normalizeAttachmentUrl(a.getAttribute?.('href') || a.href);
        if (normalized && isLikelyAttachmentUrl(normalized)) return normalized;
      }
    } catch { /* ignored */ }

    return '';
  }

  function isLikelyAttachmentUrl(value) {
    const url = normalizeAttachmentUrl(value);
    if (!url) return false;
    try {
      const u = new URL(url);
      const host = u.hostname.toLowerCase();
      const path = u.pathname.toLowerCase();
      return host.endsWith('.oaiusercontent.com')
        || host === 'chatgpt.com'
        || host === 'chat.openai.com'
        || host.endsWith('.openai.com')
        || /(?:\/backend-api\/files\/|\/files\/|\/file\/|\/download(?:\/|$)|\/attachment(?:s)?\/)/i.test(path);
    } catch {
      return false;
    }
  }

  function elementLooksLikeAttachmentCard(el) {
    if (!el || el.closest?.(`#${WIDGET_ID}`)) return false;

    const signal = [
      el.getAttribute?.('data-testid') || '',
      el.getAttribute?.('aria-label') || '',
      el.getAttribute?.('title') || '',
      el.getAttribute?.('role') || '',
      el.className || ''
    ].join(' ').toLowerCase();

    if (/(attach|attachment|upload|uploaded|file|download|document)/i.test(signal)) return true;

    try {
      if (el.querySelector?.(
        '[data-filename], [data-file-name], a[download], ' +
        'a[href*="oaiusercontent" i], a[href*="/backend-api/files/" i], ' +
        'a[href*="/backend-api/estuary/" i]'
      )) return true;
    } catch { /* ignored */ }

    return false;
  }

  function filenameTextOutsideMessageBody(container, contentBody) {
    const candidates = [];
    const seen = new Set();

    const add = (value) => {
      for (const name of filenameCandidatesFromText(value)) {
        const key = name.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          candidates.push(name);
        }
      }
    };

    try {
      for (const el of Array.from(container.querySelectorAll?.('*') || [])) {
        if (!el || el.closest?.(`#${WIDGET_ID}`)) continue;

        // Ordinary prose/code can contain filenames that were merely typed by the
        // user. Do not treat those as uploads unless the element has file-card signals.
        const insideBody = Boolean(contentBody && (el === contentBody || contentBody.contains?.(el)));
        const structural = elementLooksLikeAttachmentCard(el);
        if (insideBody && !structural) continue;

        const text = String(el.innerText || el.textContent || '').trim();
        if (text && text.length <= 320) add(text);

        for (const attrName of ['aria-label', 'title', 'data-filename', 'data-file-name', 'download']) {
          const value = el.getAttribute?.(attrName);
          if (value) add(value);
        }
      }
    } catch { /* ignored */ }

    return candidates;
  }

  function downloadFilenameFromHref(href) {
    const raw = String(href || '').trim();
    if (!raw) return '';

    try {
      if (/^sandbox:/i.test(raw)) {
        const path = raw.replace(/^sandbox:/i, '').split(/[?#]/, 1)[0];
        const last = decodeURIComponent((path.split('/').pop() || '').trim());
        const canonical = canonicalDownloadFilename(last);
        return looksLikeUploadedFilename(canonical) ? canonical : '';
      }

      const u = new URL(raw, location.href);
      for (const key of ['filename', 'file_name', 'name', 'download']) {
        const value = decodeURIComponent(String(u.searchParams.get(key) || '').trim());
        const canonical = canonicalDownloadFilename(value);
        if (looksLikeUploadedFilename(canonical)) return canonical;
      }

      const last = decodeURIComponent((u.pathname.split('/').pop() || '').trim());
      const canonical = canonicalDownloadFilename(last);
      return looksLikeUploadedFilename(canonical) ? canonical : '';
    } catch {
      return '';
    }
  }

  function isStrongDownloadHref(href) {
    const raw = String(href || '').trim();
    if (!raw) return false;
    if (/^sandbox:\/{0,2}mnt\/data\//i.test(raw)) return true;
    if (/^\/mnt\/data\//i.test(raw)) return true;

    try {
      const u = new URL(raw, location.href);
      const host = u.hostname.toLowerCase();
      const lowerPath = u.pathname.toLowerCase();

      if (host.endsWith('.oaiusercontent.com')) return true;

      if (
        host === 'chatgpt.com'
        || host === 'chat.openai.com'
        || host.endsWith('.openai.com')
      ) {
        // Strong only means a real backend/file/download endpoint. A normal
        // ChatGPT conversation route like /g/.../c/name.pdf is an HTML viewer
        // and must not be treated as file bytes.
        if (/(?:\/backend-api\/conversation\/[^/]+\/interpreter\/download|\/backend-api\/files\/download\/|\/backend-api\/files\/[^/]+\/download|\/backend-api\/files\/|\/backend-api\/estuary\/|\/download(?:\/|$)|\/attachment(?:s)?\/)/i.test(lowerPath)) {
          return true;
        }
        return false;
      }

      return false;
    } catch {
      return false;
    }
  }

  function isRealDownloadUrlCandidate(value) {
    const raw = String(value || '').trim();
    if (!raw) return false;
    if (/^(?:javascript:|mailto:)/i.test(raw)) return false;
    if (/^sandbox:\/{0,2}mnt\/data\//i.test(raw)) return true;
    if (/^\/mnt\/data\//i.test(raw)) return true;
    if (/^(?:https?:|blob:|data:)/i.test(raw)) return true;
    if (/^\/backend-api\//i.test(raw)) return true;
    if (/^(?:\.\/|\.\.\/)?(?:download|downloads|file|files|attachment|attachments)\//i.test(raw)) return true;

    // Relative filename-only values are names, not URLs. Class attributes such
    // as "cursor-pointer ... px-1.5" must never become fake ChatGPT URLs.
    if (/\s/.test(raw)) return false;
    if (/^[A-Za-z0-9_. -]+$/i.test(raw) && looksLikeUploadedFilename(raw)) return false;
    return /[/?#]/.test(raw);
  }

  function downloadUrlCandidatesFromElement(el) {
    const found = [];
    const seen = new Set();

    const add = (value) => {
      const raw = String(value || '').trim();
      if (!isRealDownloadUrlCandidate(raw)) return;

      let candidate = raw;
      try {
        if (/^\/mnt\/data\//i.test(raw)) candidate = `sandbox:${raw}`;
        else if (!/^(?:sandbox:|blob:|data:)/i.test(raw)) candidate = new URL(raw, location.href).href;
      } catch { return; }

      if (seen.has(candidate)) return;
      seen.add(candidate);
      found.push(candidate);
    };

    const inspectOne = (node) => {
      if (!node) return;

      for (const attrName of [
        'href',
        'data-url',
        'data-download-url',
        'data-file-url',
        'data-attachment-url',
        'data-src',
        'src'
      ]) {
        add(node.getAttribute?.(attrName));
      }

      // DOM property can expose a resolved URL even when getAttribute() is relative.
      try { add(node.href); } catch { /* ignored */ }
      try { add(node.src); } catch { /* ignored */ }

      // Unknown attributes are inspected only when they look like actual URLs.
      // Plain classes/titles/aria labels must not be converted into fake paths.
      try {
        for (const attr of Array.from(node.attributes || [])) add(attr?.value);
      } catch { /* ignored */ }

      try {
        node.querySelectorAll?.('a[href], [data-download-url], [data-file-url], [data-url]').forEach((child) => {
          add(child.getAttribute?.('href'));
          add(child.href);
          add(child.getAttribute?.('data-download-url'));
          add(child.getAttribute?.('data-file-url'));
          add(child.getAttribute?.('data-url'));
        });
      } catch { /* ignored */ }
    };

    inspectOne(el);

    // ChatGPT frequently wraps the visible filename button in a larger file card.
    let parent = el?.parentElement || null;
    for (let depth = 0; parent && depth < 5; depth += 1, parent = parent.parentElement) {
      inspectOne(parent);
      if (elementLooksLikeAttachmentCard(parent)) break;
    }

    return found;
  }

  function bestDownloadUrlFromElement(el) {
    const candidates = downloadUrlCandidatesFromElement(el);

    // Prefer URLs already accepted by the background fetch bridge.
    const strongHttps = candidates.find((url) => /^https:/i.test(url) && isStrongDownloadHref(url));
    if (strongHttps) return strongHttps;

    // Never fall back to an arbitrary HTTPS page: a normal ChatGPT
    // conversation/viewer URL is HTML, not the generated file.

    // Keep special schemes for logging/fallback attempts. They may be useful
    // when ChatGPT changes rendering, even though background fetch cannot
    // always read them.
    return candidates.find((url) => /^(?:blob:|data:|sandbox:)/i.test(url)) || '';
  }

  function bytesLookLikeHtml(bytes) {
    try {
      const head = bytes instanceof Uint8Array
        ? bytes.slice(0, 1024)
        : new Uint8Array(bytes || []).slice(0, 1024);
      const text = new TextDecoder('utf-8', { fatal: false }).decode(head).trim().toLowerCase();
      return text.startsWith('<!doctype html')
        || text.startsWith('<html')
        || /<html[\s>]/i.test(text.slice(0, 300));
    } catch {
      return false;
    }
  }

  function currentConversationId() {
    return conversationIdFromPath(currentPath()) || currentConversationIdFromActiveLinks();
  }

  function normalizeSandboxPath(value, fallbackName = '') {
    const rawInput = String(value || '').trim();
    const fallback = cleanUploadedFilename(fallbackName || '');
    let raw = rawInput;

    if (/^sandbox:\/\//i.test(raw)) raw = raw.replace(/^sandbox:\/\//i, '/');
    else if (/^sandbox:\//i.test(raw)) raw = raw.replace(/^sandbox:\//i, '/');
    else if (/^sandbox:/i.test(raw)) raw = raw.replace(/^sandbox:/i, '');

    try { raw = decodeURIComponent(raw); } catch { /* keep raw */ }

    const marker = raw.match(/\/mnt\/data\/[^\n\r"'<>`\]]+/i);
    if (marker) raw = marker[0];
    else if (!raw && fallback) raw = `/mnt/data/${fallback}`;
    else if (fallback && looksLikeUploadedFilename(raw)) raw = `/mnt/data/${raw}`;

    raw = raw.replace(/\\+/g, '/').replace(/[?#].*$/g, '').trim();
    raw = raw.replace(/[),.;:]+$/g, '');
    if (!raw.startsWith('/mnt/data/')) return '';
    if (raw.includes('\0') || raw.includes('..')) return '';
    return raw;
  }

  function sandboxPathsFromText(value, fallbackName = '') {
    const raw = String(value || '');
    const out = [];
    const seen = new Set();
    const add = (candidate) => {
      const path = normalizeSandboxPath(candidate, fallbackName);
      if (!path || seen.has(path)) return;
      seen.add(path);
      out.push(path);
    };

    (raw.match(/sandbox:\/{0,2}mnt\/data\/[^\n\r"'<>`\]]+/ig) || []).forEach(add);
    (raw.match(/\/mnt\/data\/[^\n\r"'<>`\]]+/ig) || []).forEach(add);
    // Never synthesize /mnt/data/<filename> from prose alone. That used to
    // associate unrelated message/file IDs with a visible filename and could
    // silently save the wrong payload under the requested name.
    return out;
  }

  function messageIdFromElement(el) {
    if (!el) return '';
    const attrs = [
      'data-message-id',
      'data-messageid',
      'data-testid',
      'id',
      'aria-describedby'
    ];

    let node = el;
    for (let depth = 0; node && depth < 8; depth += 1, node = node.parentElement) {
      for (const attrName of attrs) {
        const value = String(node.getAttribute?.(attrName) || '');
        const explicit = value.match(/(?:msg|message)[-_]([a-z0-9-]{10,})/i);
        if (explicit) return explicit[1];
        const uuid = value.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
        if (uuid) return uuid[0];
      }
    }

    try {
      const child = el.querySelector?.('[data-message-id], [data-messageid], [id*="message" i], [data-testid*="message" i]');
      if (child) return messageIdFromElement(child);
    } catch { /* ignored */ }

    return '';
  }

  function fileIdsFromText(value) {
    const raw = String(value || '');
    const ids = raw.match(/file[-_][A-Za-z0-9_-]{20,}/gi) || [];
    return Array.from(new Set(ids));
  }

  function downloadUrlsFromText(value) {
    const raw = String(value || '');
    const urls = raw.match(/https:\/\/[^\s"'<>`\\]+/g) || [];
    return Array.from(new Set(urls)).filter(isStrongDownloadHref);
  }

  function collectStringsDeep(value, maxDepth = 6, out = []) {
    if (out.length > 4000 || maxDepth < 0 || value == null) return out;
    if (typeof value === 'string') {
      if (value) out.push(value);
      return out;
    }
    if (typeof value !== 'object') return out;
    if (Array.isArray(value)) {
      value.forEach((item) => collectStringsDeep(item, maxDepth - 1, out));
      return out;
    }
    Object.keys(value).forEach((key) => {
      if (typeof key === 'string') out.push(key);
      collectStringsDeep(value[key], maxDepth - 1, out);
    });
    return out;
  }

  function localMessageIdFromObject(obj, current = '') {
    if (!obj || typeof obj !== 'object') return current;
    const role = String(obj?.author?.role || obj?.message?.author?.role || obj?.role || '').toLowerCase();
    const id = String(obj?.message?.id || obj?.id || obj?.message_id || obj?.messageId || '').trim();
    if (id && (role === 'assistant' || /^msg[_-]/i.test(id) || /[0-9a-f-]{20,}/i.test(id))) return id;
    return current;
  }

  async function fetchConversationJson(conversationId, projectId = '') {
    const cid = String(conversationId || '').trim();
    const pid = String(projectId || currentProjectId() || '').trim();
    if (!cid) throw new Error('DOWNLOAD_CONVERSATION_ID_MISSING');
    const cacheKey = `${cid}|${pid}`;
    if (conversationDataCache.has(cacheKey)) return conversationDataCache.get(cacheKey);

    const headers = await chatGptApiHeaders(pid);
    const urls = [
      // Prefer the full conversation endpoint. ChatGPT's virtualized UI may keep
      // only a small window of turns in the DOM, so FULL exports must not depend
      // on what happens to be rendered on screen.
      `${location.origin}/backend-api/conversation/${encodeURIComponent(cid)}`,
      // Current flat-message endpoint. Ask for a deliberately large turn window
      // instead of the old 100-turn cap; the server may clamp it, but this avoids
      // silently truncating long conversations when this endpoint is used.
      `${location.origin}/backend-api/conversations/${encodeURIComponent(cid)}?include_has_versions=true&num_turns=9999`
    ];
    let lastError = null;

    for (const url of urls) {
      try {
        const response = await fetch(url, {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
          headers
        });
        if (!response.ok) {
          const text = await response.text().catch(() => '');
          throw new Error(`CONVERSATION_HTTP_${response.status}${text ? `_${text.slice(0, 80).replace(/\s+/g, '_')}` : ''}`);
        }

        const data = await response.json();
        // Since August 2026 ChatGPT serves /conversations/{id} with a flat
        // messages[] array instead of the former mapping tree. The file
        // collectors below intentionally keep their mapping-based traversal,
        // so create a compatibility mapping without changing their logic.
        if (!data?.mapping && Array.isArray(data?.messages)) {
          const mapping = {};
          data.messages.forEach((message, index) => {
            const id = String(message?.id || `cgx-message-${index + 1}`);
            mapping[id] = { id, message };
          });
          data.mapping = mapping;
        }

        conversationDataCache.set(cacheKey, data);
        return data;
      } catch (error) {
        lastError = error;
      }
    }

    throw lastError || new Error('CONVERSATION_FETCH_FAILED');
  }

  function conversationDownloadEndpointCandidates(conversationId, messageId, sandboxPath) {
    const cid = String(conversationId || '').trim();
    const mid = String(messageId || '').trim();
    const path = normalizeSandboxPath(sandboxPath || '');
    if (!cid || !path) return [];

    const base = `${location.origin}/backend-api/conversation/${encodeURIComponent(cid)}/interpreter/download`;
    const out = [];
    const add = (messageIdValue) => {
      const params = new URLSearchParams();
      if (messageIdValue) params.set('message_id', messageIdValue);
      params.set('sandbox_path', path);
      out.push(`${base}?${params.toString()}`);
    };

    // ChatGPT's current sandbox download flow requires message_id.
    // Do not issue the no-message fallback: it deterministically returns 422
    // and makes large project exports look stalled while useless retries run.
    if (mid) add(mid);
    return out;
  }

  function fileDownloadEndpointCandidates(fileId, conversationId = '') {
    const fid = String(fileId || '').trim();
    if (!/^file[-_][A-Za-z0-9_-]{20,}$/i.test(fid)) return [];
    const out = [];
    const cid = String(conversationId || '').trim();
    const encoded = encodeURIComponent(fid);
    const add = (value) => { if (value) out.push(value); };

    // Current ChatGPT file endpoint. Some historical assets reject or 404 when
    // conversation_id is supplied even though the same file ID is still valid,
    // so always try both scoped and unscoped forms.
    if (cid) {
      add(`${location.origin}/backend-api/files/download/${encoded}?conversation_id=${encodeURIComponent(cid)}&inline=false`);
      add(`${location.origin}/backend-api/files/download/${encoded}?conversation_id=${encodeURIComponent(cid)}&post_id=&inline=false`);
    }
    add(`${location.origin}/backend-api/files/download/${encoded}?inline=false`);
    add(`${location.origin}/backend-api/files/download/${encoded}?post_id=&inline=false`);

    // Older/current variants can return JSON metadata containing download_url.
    add(`${location.origin}/backend-api/files/${encoded}/download`);
    add(`${location.origin}/backend-api/files/${encoded}`);

    // Estuary is the final content route for many file-service assets. A bare
    // authenticated ID works for some historical assets; keep it last.
    add(`${location.origin}/backend-api/estuary/content?id=${encoded}`);
    return Array.from(new Set(out));
  }


  function findConversationDownloadCandidates(data, fileName, conversationId) {
    const target = canonicalDownloadFilename(fileName || '');
    const targetLow = target.toLowerCase();
    if (!targetLow) return [];

    const out = [];
    const seen = new Set();
    const basenameMatches = (value) => {
      const candidate = canonicalDownloadFilename(downloadFilenameFromHref(value || '') || String(value || '').split('/').pop() || '');
      return Boolean(candidate && candidate.toLowerCase() === targetLow);
    };
    const add = (candidate) => {
      const item = Object.assign({ conversationId }, candidate || {});
      const key = [item.url || '', item.sandboxPath || '', item.fileId || '', item.messageId || ''].join('|');
      if (!key.replace(/\|/g, '') || seen.has(key)) return;
      seen.add(key);
      out.push(item);
    };

    const walk = (node, ctx = {}, depth = 0) => {
      if (!node || depth > 32) return;
      if (typeof node === 'string') {
        if (!node.toLowerCase().includes(targetLow)) return;
        downloadUrlsFromText(node)
          .filter(basenameMatches)
          .forEach((url) => add({ url, messageId: ctx.messageId || '' }));
        sandboxPathsFromText(node, target)
          .filter(basenameMatches)
          .forEach((sandboxPath) => add({ sandboxPath, messageId: ctx.messageId || '' }));
        // Do not harvest arbitrary file IDs from a larger object merely because
        // the target filename appears somewhere else in that object. Structured
        // metadata extraction already pairs real file IDs with their filenames.
        return;
      }
      if (typeof node !== 'object') return;

      const nextCtx = Object.assign({}, ctx, { messageId: localMessageIdFromObject(node, ctx.messageId || '') });
      if (Array.isArray(node)) node.forEach((item) => walk(item, nextCtx, depth + 1));
      else Object.keys(node).forEach((key) => walk(node[key], nextCtx, depth + 1));
    };

    walk(data, {}, 0);
    return out;
  }

  function pointerToFileId(value) {
    const raw = String(value || '').trim();
    const m = raw.match(/file[-_][A-Za-z0-9_-]{8,}/i);
    return m ? m[0] : '';
  }

  function trustedExplicitFilename(name) {
    return Boolean(name && name !== '.' && name !== '..' && !/[\/\\\x00-\x1f]/.test(name));
  }

  function filenameFromMetaObject(obj, explicit = false) {
    if (!obj || typeof obj !== 'object') return '';
    const values = [
      obj.name,
      obj.file_name,
      obj.filename,
      obj.title,
      obj.display_name,
      obj?.metadata?.name,
      obj?.metadata?.file_name,
      obj?.metadata?.filename
    ];
    for (const value of values) {
      const cleaned = canonicalDownloadFilename(value || '');
      if (cleaned && looksLikeUploadedFilename(cleaned)) return cleaned;
    }
    if (explicit) {
      for (const value of values) {
        const cleaned = canonicalDownloadFilename(value || '');
        if (trustedExplicitFilename(cleaned)) return cleaned;
      }
    }
    return '';
  }

  function addApiDownloadCandidate(out, seen, candidate) {
    const name = canonicalDownloadFilename(candidate?.name || downloadFilenameFromHref(candidate?.pointer || candidate?.url || candidate?.sandboxPath || ''));
    const sandboxPath = candidate?.filesOnly
      ? normalizeSandboxPath(candidate?.sandboxPath || candidate?.pointer || '')
      : normalizeSandboxPath(candidate?.sandboxPath || candidate?.pointer || '', name);
    const fileId = pointerToFileId(candidate?.fileId || candidate?.file_id || candidate?.pointer || candidate?.url || '');
    const url = String(candidate?.url || (sandboxPath ? `sandbox:${sandboxPath}` : '') || '').trim();
    if (!name || !(looksLikeUploadedFilename(name) || (candidate?.filesOnly && trustedExplicitFilename(name) && (sandboxPath || fileId || isStrongDownloadHref(url))))) return;
    const key = [name.toLowerCase(), sandboxPath, fileId, candidate?.messageId || '', candidate?.conversationId || ''].join('|');
    if (seen.has(key)) return;
    seen.add(key);
    out.push({
      name,
      url: url || (fileId ? `${location.origin}/backend-api/files/download/${encodeURIComponent(fileId)}?conversation_id=${encodeURIComponent(String(candidate?.conversationId || ''))}&inline=false` : ''),
      sandboxPath,
      fileId,
      conversationId: String(candidate?.conversationId || ''),
      projectId: String(candidate?.projectId || ''),
      messageId: String(candidate?.messageId || '')
    });
  }

  function filenameFromUploadMetaObject(obj, explicit = false) {
    if (!obj || typeof obj !== 'object') return '';
    const values = [
      obj.name,
      obj.file_name,
      obj.filename,
      obj.title,
      obj.display_name,
      obj?.metadata?.name,
      obj?.metadata?.file_name,
      obj?.metadata?.filename,
      obj?.metadata?.title
    ];
    for (const value of values) {
      const cleaned = cleanUploadedFilename(value || '');
      if (cleaned && looksLikeUploadedFilename(cleaned)) return cleaned;
    }
    if (explicit) {
      for (const value of values) {
        const cleaned = cleanUploadedFilename(value || '');
        if (trustedExplicitFilename(cleaned)) return cleaned;
      }
    }
    return '';
  }

  function addApiUploadCandidate(out, seen, candidate) {
    const name = cleanUploadedFilename(
      candidate?.name
      || filenameFromUploadMetaObject(candidate?.raw)
      || uploadedFilenameFromHref(candidate?.url || candidate?.pointer || '')
      || downloadFilenameFromHref(candidate?.url || candidate?.pointer || '')
      || ''
    );
    const fileId = pointerToFileId(candidate?.fileId || candidate?.file_id || candidate?.pointer || candidate?.url || '');
    let url = String(candidate?.url || '').trim();

    if (!url && fileId) {
      url = `${location.origin}/backend-api/files/download/${encodeURIComponent(fileId)}?conversation_id=${encodeURIComponent(String(candidate?.conversationId || ''))}&inline=false`;
    }

    if (!name || !(looksLikeUploadedFilename(name) || (candidate?.filesOnly && trustedExplicitFilename(name) && (fileId || isStrongDownloadHref(url))))) return;
    if (!url || !/^https:/i.test(url)) return;

    const key = [name.toLowerCase(), url, fileId, candidate?.messageId || '', candidate?.conversationId || ''].join('|');
    if (seen.has(key)) return;
    seen.add(key);
    out.push({
      name,
      url,
      fileId,
      conversationId: String(candidate?.conversationId || ''),
      projectId: String(candidate?.projectId || ''),
      messageId: String(candidate?.messageId || '')
    });
  }

  function collectConversationApiUploadEntries(data, conversationId = '', projectId = '', filesOnly = false) {
    const mapping = data?.mapping || {};
    const out = [];
    const seen = new Set();
    const cid = String(conversationId || data?.conversation_id || '').trim();
    const pid = String(projectId || data?.gizmo_id || data?.conversation_template_id || '').trim();

    const inspectUploadRef = (ref, ctx = {}) => {
      if (!ref || typeof ref !== 'object') return;
      const refName = filenameFromUploadMetaObject(ref, filesOnly);
      const refFileId = String(
        ref.file_id
        || ref.fileId
        || ref.id
        || pointerToFileId(ref.asset_pointer || ref.pointer || ref.url || ref.download_url || '')
        || ''
      ).trim();
      const refUrl = String(ref.url || ref.download_url || ref.downloadUrl || ref.file_url || ref.fileUrl || '').trim();
      const refPointer = String(ref.asset_pointer || ref.pointer || '').trim();

      addApiUploadCandidate(out, seen, {
        name: refName,
        url: isRealDownloadUrlCandidate(refUrl) && /^https:/i.test(refUrl) ? refUrl : '',
        pointer: refPointer,
        fileId: refFileId,
        raw: ref,
        filesOnly,
        conversationId: cid,
        projectId: String(ctx.projectId || pid || ''),
        messageId: String(ctx.messageId || '')
      });

      // Some upload references are nested one level below the visible metadata.
      for (const key of [
        'file',
        'attachment',
        'asset',
        'metadata',
        'uploaded_file',
        'uploadedFile',
        'source',
        'source_file',
        'sourceFile'
      ]) {
        const child = ref[key];
        if (child && typeof child === 'object' && child !== ref) inspectUploadRef(child, ctx);
      }
    };

    Object.keys(mapping).forEach((key) => {
      const node = mapping[key];
      const msg = node?.message || node;
      if (!msg || typeof msg !== 'object') return;

      const role = String(msg?.author?.role || msg?.role || '').toLowerCase();
      if (role !== 'user') return;

      const messageId = String(msg?.id || key || '').trim();
      const msgProjectId = String(pid || msg?.metadata?.gizmo_id || msg?.metadata?.conversation_template_id || '').trim();
      const ctx = { messageId, projectId: msgProjectId };
      const meta = msg.metadata || {};

      (Array.isArray(meta.attachments) ? meta.attachments : []).forEach((ref) => inspectUploadRef(ref, ctx));
      (Array.isArray(meta.files) ? meta.files : []).forEach((ref) => inspectUploadRef(ref, ctx));
      (Array.isArray(meta.uploaded_files) ? meta.uploaded_files : []).forEach((ref) => inspectUploadRef(ref, ctx));
      (Array.isArray(meta.uploadedFiles) ? meta.uploadedFiles : []).forEach((ref) => inspectUploadRef(ref, ctx));

      const refsByFile = meta.content_references_by_file || meta.content_references || {};
      if (Array.isArray(refsByFile)) refsByFile.forEach((ref) => inspectUploadRef(ref, ctx));
      else Object.values(refsByFile).flat().forEach((ref) => inspectUploadRef(ref, ctx));

      const parts = Array.isArray(msg?.content?.parts) ? msg.content.parts : [];
      parts.forEach((part) => {
        if (part && typeof part === 'object') inspectUploadRef(part, ctx);
      });
    });

    return out;
  }

  async function mergeConversationApiUploadsIntoMessages(messages) {
    const cid = currentConversationId();
    if (!cid || !Array.isArray(messages) || !messages.length) return messages;
    const pid = currentProjectId();

    try {
      const data = await fetchConversationJson(cid, pid);
      const apiEntries = collectConversationApiUploadEntries(data, cid, pid);
      if (!apiEntries.length) {
        log(`upload api entries conversation=${cid} count=0`);
        return messages;
      }

      const target = [...messages].reverse().find((m) => String(m?.role || '').toLowerCase() === 'user') || messages[0];
      const merged = new Map();
      (Array.isArray(target.uploads) ? target.uploads : []).forEach((entry) => {
        const key = `${String(entry?.name || '').toLowerCase()}|${String(entry?.url || '')}|${String(entry?.fileId || '')}`;
        if (entry?.name && !merged.has(key)) merged.set(key, entry);
      });
      apiEntries.forEach((entry) => {
        const key = `${String(entry?.name || '').toLowerCase()}|${String(entry?.url || '')}|${String(entry?.fileId || '')}`;
        if (entry?.name && !merged.has(key)) merged.set(key, entry);
      });
      target.uploads = Array.from(merged.values());
      log(`upload api entries conversation=${cid} count=${apiEntries.length} ${apiEntries.map((entry) => entry.name).join(' | ')}`);
    } catch (error) {
      log(`upload api entries failed conversation=${cid} ${error?.message || error}`);
    }

    return messages;
  }

  // Only explicit Markdown download links from visible assistant prose qualify.
  // Do not turn terminal output, code examples or bare paths into file requests.
  function explicitSandboxDownloadLinks(text, filesOnly = false) {
    const links = [];
    let fence = null;
    const visibleLines = [];
    for (const line of String(text || '').split(/\r?\n/)) {
      const marker = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
      if (fence) {
        if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = null;
        visibleLines.push('');
        continue;
      }
      if (marker) { fence = marker[1]; visibleLines.push(''); continue; }
      if (/^(?: {4}|\t)/.test(line)) { visibleLines.push(''); continue; }
      visibleLines.push(line);
    }
    const prose = visibleLines.join('\n').replace(/(`+)([\s\S]*?)\1(?!`)/g, '');
    const pattern = /(?<![!\\])\[(?:\\.|[^\]\\\n])+\]\(\s*(?:<(sandbox:\/mnt\/data\/[^<>\n]+)>|(sandbox:\/mnt\/data\/(?:[^()\s<>]|\([^()\n]*\))+))(?:\s+(?:"[^"\n]*"|'[^'\n]*'))?\s*\)/gi;
    for (const match of prose.matchAll(pattern)) {
      const raw = match[1] || match[2];
      const path = normalizeSandboxPath(raw);
      const name = downloadFilenameFromHref(raw) || (filesOnly && path ? cleanUploadedFilename(path.split('/').pop()) : '');
      if (path && name && (/\.[a-z0-9]{1,12}$/i.test(name) || (filesOnly && trustedExplicitFilename(name)))) links.push({ name, sandboxPath: path });
    }
    return links;
  }

  function collectConversationApiDownloadEntries(data, conversationId = '', projectId = '', filesOnly = false) {
    const mapping = data?.mapping || {};
    const out = [];
    const seen = new Set();
    const cid = String(conversationId || data?.conversation_id || '').trim();
    const pid = String(projectId || data?.gizmo_id || data?.conversation_template_id || '').trim();

    Object.keys(mapping).forEach((key) => {
      const node = mapping[key];
      const msg = node?.message || node;
      if (!msg || typeof msg !== 'object') return;

      const role = String(msg?.author?.role || msg?.role || '').toLowerCase();
      if (role === 'user') return;

      const messageId = String(msg?.id || key || '').trim();
      const msgProjectId = String(pid || msg?.metadata?.gizmo_id || msg?.metadata?.conversation_template_id || '').trim();
      // Structured references remain the primary source; explicit links are added below.

      const inspectRef = (ref) => {
        if (!ref || typeof ref !== 'object') return;
        const refName = filenameFromMetaObject(ref, filesOnly);
        const refFileId = String(ref.file_id || ref.fileId || pointerToFileId(ref.id || ref.asset_pointer || ref.pointer || '') || '').trim();
        const refPointer = String(ref.asset_pointer || ref.pointer || ref.url || ref.download_url || ref.downloadUrl || ref.file_url || '').trim();
        const refSandbox = normalizeSandboxPath(ref.sandbox_path || ref.sandboxPath || refPointer, filesOnly ? '' : refName);
        const fileSignal = Boolean(
          refName
          || refFileId
          || refPointer
          || refSandbox
          || ref.file_id
          || ref.fileId
          || ref.sandbox_path
          || ref.sandboxPath
          || ref.asset_pointer
          || ref.pointer
          || ref.download_url
          || ref.downloadUrl
          || ref.file_url
          || ref.fileUrl
          || ref.audio_asset_pointer
          || ref.image_asset_pointer
        );

        if (!fileSignal) return;

        if (refSandbox || refFileId || refPointer) {
          addApiDownloadCandidate(out, seen, {
            name: refName || downloadFilenameFromHref(refPointer || refSandbox || refFileId),
            url: isRealDownloadUrlCandidate(refPointer) ? refPointer : '',
            sandboxPath: refSandbox,
            fileId: refFileId,
            filesOnly,
            conversationId: cid,
            projectId: msgProjectId,
            messageId
          });
        }

        const refStrings = collectStringsDeep(ref, 5, []);
        refStrings.forEach((value) => {
          sandboxPathsFromText(value, filesOnly ? '' : refName).forEach((sandboxPath) => {
            const pathName = canonicalDownloadFilename(downloadFilenameFromHref(`sandbox:${sandboxPath}`));
            if (refName && pathName && pathName.toLowerCase() !== canonicalDownloadFilename(refName).toLowerCase()) return;
            addApiDownloadCandidate(out, seen, {
              name: refName || pathName,
              sandboxPath,
              filesOnly,
              conversationId: cid,
              projectId: msgProjectId,
              messageId
            });
          });
          // File IDs are only trusted when they come from the structured fields
          // above. Pulling every file_* token out of nested text caused one valid
          // payload to be reused under several unrelated filenames.
        });
      };

      const meta = msg.metadata || {};
      (Array.isArray(meta.attachments) ? meta.attachments : []).forEach(inspectRef);

      const refsByFile = meta.content_references_by_file || meta.content_references || {};
      if (Array.isArray(refsByFile)) refsByFile.forEach(inspectRef);
      else Object.values(refsByFile).flat().forEach(inspectRef);

      const n7 = meta.n7jupd_crefs_by_file || meta.n7jupd_crefs || {};
      if (Array.isArray(n7)) n7.forEach(inspectRef);
      else Object.values(n7).flat().forEach(inspectRef);

      const parts = Array.isArray(msg?.content?.parts) ? msg.content.parts : [];
      parts.forEach((part) => {
        if (!part || typeof part !== 'object') return;
        inspectRef(part);
        inspectRef(part.audio_asset_pointer);
        inspectRef(part.image_asset_pointer);
      });
    });

    // Use the visible conversation branch and the actual link-bearing message ID.
    // Some generated files have no structured content reference at all.
    for (const msg of apiConversationMessageObjects(data)) {
      if (apiMessageRole(msg) !== 'Assistant' || !apiMessageIsUserVisible(msg, 'Assistant')) continue;
      const messageId = String(msg?.id || '').trim();
      if (!messageId || !cid) continue;
      const msgProjectId = String(pid || msg?.metadata?.gizmo_id || msg?.metadata?.conversation_template_id || '').trim();
      for (const link of explicitSandboxDownloadLinks(apiMessageText(msg), filesOnly)) {
        if (out.some(entry => entry.conversationId === cid && entry.messageId === messageId && entry.sandboxPath === link.sandboxPath)) continue;
        addApiDownloadCandidate(out, seen, {
          ...link, filesOnly, conversationId: cid, projectId: msgProjectId, messageId
        });
      }
    }

    return out;
  }

  async function mergeConversationApiDownloadsIntoMessages(messages) {
    const cid = currentConversationId();
    if (!cid || !Array.isArray(messages) || !messages.length) return messages;
    const pid = currentProjectId();

    try {
      const data = await fetchConversationJson(cid, pid);
      const apiEntries = collectConversationApiDownloadEntries(data, cid, pid);
      if (!apiEntries.length) {
        log(`download api entries conversation=${cid} count=0`);
        return messages;
      }

      const target = [...messages].reverse().find((m) => String(m?.role || '').toLowerCase() === 'assistant') || messages[messages.length - 1];
      const merged = new Map();
      (Array.isArray(target.downloads) ? target.downloads : []).forEach((entry) => {
        const key = `${String(entry?.name || '').toLowerCase()}|${String(entry?.url || '')}|${String(entry?.sandboxPath || '')}|${String(entry?.fileId || '')}`;
        if (entry?.name && !merged.has(key)) merged.set(key, entry);
      });
      apiEntries.forEach((entry) => {
        const key = `${String(entry?.name || '').toLowerCase()}|${String(entry?.url || '')}|${String(entry?.sandboxPath || '')}|${String(entry?.fileId || '')}`;
        if (entry?.name && !merged.has(key)) merged.set(key, entry);
      });
      target.downloads = Array.from(merged.values());
      log(`download api entries conversation=${cid} count=${apiEntries.length} ${apiEntries.map((entry) => entry.name).join(' | ')}`);
    } catch (error) {
      log(`download api entries failed conversation=${cid} ${error?.message || error}`);
    }

    return messages;
  }

  function bytesStartWith(bytes, signature) {
    const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
    if (!view.length || view.length < signature.length) return false;
    return signature.every((value, index) => view[index] === value);
  }

  function bytesLookLikeJsonError(bytes, contentType = '') {
    const ct = String(contentType || '').toLowerCase();
    const text = bytesToUtf8(bytes, 4096).trim();
    if (!text) return false;
    if (!ct.includes('json') && !/^[{[]/.test(text)) return false;
    try {
      const data = JSON.parse(text);
      const lower = text.toLowerCase();
      return Boolean(
        data?.error
        || data?.detail
        || data?.message
        || data?.code
        || lower.includes('not found')
        || lower.includes('expired')
        || lower.includes('missing')
        || lower.includes('unauthorized')
        || lower.includes('forbidden')
      );
    } catch {
      return false;
    }
  }

  function expectedBinarySignatureOk(fileName, result) {
    const name = String(fileName || '').toLowerCase();
    const bytes = result?.bytes instanceof Uint8Array ? result.bytes : new Uint8Array(result?.bytes || []);
    if (!bytes.length) return false;

    if (/\.pdf$/i.test(name)) return bytesStartWith(bytes, [0x25, 0x50, 0x44, 0x46]);
    if (/\.png$/i.test(name)) return bytesStartWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    if (/\.jpe?g$/i.test(name)) return bytesStartWith(bytes, [0xff, 0xd8, 0xff]);
    if (/\.gif$/i.test(name)) return bytesStartWith(bytes, [0x47, 0x49, 0x46, 0x38]);
    if (/\.(?:zip|docx|xlsx|pptx|odt|ods|odp|jar)$/i.test(name)) return bytesStartWith(bytes, [0x50, 0x4b]);
    if (/\.webp$/i.test(name)) return bytesStartWith(bytes, [0x52, 0x49, 0x46, 0x46]) && bytesToUtf8(bytes.slice(8, 12), 4) === 'WEBP';
    return true;
  }

  function validateFilePayload(fileName, result, label = 'DOWNLOAD') {
    const name = canonicalDownloadFilename(fileName);
    const contentType = String(result?.contentType || '').toLowerCase();
    const expectsHtml = /\.(?:html?|xhtml)$/i.test(name);
    const expectsJson = /\.(?:json|geojson|ipynb)$/i.test(name);
    const isHtml = contentType.includes('text/html') || bytesLookLikeHtml(result?.bytes);

    if (isHtml && !expectsHtml) {
      throw new Error(`${label}_REJECTED_HTML_VIEWER`);
    }

    if (!expectsJson && bytesLookLikeJsonError(result?.bytes, contentType)) {
      throw new Error(`${label}_REJECTED_JSON_ERROR`);
    }

    if (!expectedBinarySignatureOk(name, result)) {
      throw new Error(`${label}_REJECTED_BAD_SIGNATURE`);
    }

    const bytes = result?.bytes instanceof Uint8Array ? result.bytes : new Uint8Array(result?.bytes || []);
    const isPdf = bytesStartWith(bytes, [0x25, 0x50, 0x44, 0x46]);
    const isZip = bytesStartWith(bytes, [0x50, 0x4b]);
    const isPng = bytesStartWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const isJpeg = bytesStartWith(bytes, [0xff, 0xd8, 0xff]);
    const expectsText = /\.(?:txt|md|markdown|csv|xml|ya?ml|json|js|mjs|cjs|ts|tsx|jsx|css|scss|sh|bash|zsh|ps1|bat|cmd|log|sql|py)$/i.test(name);
    if (expectsText && (isPdf || isZip || isPng || isJpeg)) {
      throw new Error(`${label}_REJECTED_TYPE_MISMATCH`);
    }

    return result;
  }

  function validateDownloadedFilePayload(fileName, result) {
    return validateFilePayload(fileName, result, 'DOWNLOAD');
  }

  function validateUploadedFilePayload(fileName, result) {
    return validateFilePayload(fileName, result, 'UPLOAD');
  }

  async function fetchUploadedFileBytes(url, entry = {}) {
    const raw = String(url || '').trim();
    const strict = entry?.filesOnly === true;
    const check = () => { if (strict && typeof entry.check === 'function') entry.check(); };
    check();
    const fileName = canonicalDownloadFilename(entry?.name || '') || cleanUploadedFilename(entry?.name || '');
    const projectId = String(entry?.projectId || currentProjectId() || '').trim();
    const conversationId = String(entry?.conversationId || currentConversationId() || '').trim();
    const fileId = String(entry?.fileId || pointerToFileId(raw) || '').trim();
    const errors = [];
    const tried = new Set();

    const attempt = async (candidate, label = 'upload') => {
      check();
      const href = String(candidate || '').trim();
      if (!href || tried.has(href)) return null;
      tried.add(href);
      try {
        let result;
        if (/^https:/i.test(href)) {
          result = isSameOriginBackendApiUrl(href)
            ? await fetchBackendApiBytes(href, projectId)
            : await fetchAttachmentBytes(href);
        } else {
          throw new Error('UPLOAD_URL_NOT_FETCHABLE');
        }

        validateUploadedFilePayload(fileName || href, result);
        log(`upload candidate ok ${label} ${href} bytes=${result.bytes.length}`);
        return result;
      } catch (error) {
        check();
        errors.push(`${label}:${error?.message || error}`);
        log(`upload candidate failed ${label} ${href} ${error?.message || error}`);
        return null;
      }
    };

    if (/^https:/i.test(raw)) {
      const direct = await attempt(raw, 'direct');
      if (direct) return direct;
    }

    for (const endpoint of fileDownloadEndpointCandidates(fileId, conversationId)) {
      const byFileId = await attempt(endpoint, 'file-id');
      if (byFileId) return byFileId;
    }

    // Project/ALL exports finish on another chat page. Re-resolve the upload
    // against the source conversation so stale DOM URLs or stripped metadata
    // do not make the file disappear from Upload/.
    if (!strict && conversationId && fileName) {
      try {
        const conversationData = await fetchConversationJson(conversationId, projectId);
        const apiUploads = collectConversationApiUploadEntries(conversationData, conversationId, projectId)
          .filter((candidate) => String(candidate?.name || '').toLowerCase() === fileName.toLowerCase());
        log(`upload api candidates ${fileName} count=${apiUploads.length}`);

        for (const candidate of apiUploads) {
          const candidateProjectId = String(candidate?.projectId || projectId || '').trim();
          if (candidate?.url) {
            const byUrl = await attempt(candidate.url, 'api-url');
            if (byUrl) return byUrl;
          }
          const candidateFileId = String(candidate?.fileId || '').trim();
          for (const endpoint of fileDownloadEndpointCandidates(candidateFileId, conversationId)) {
            const href = String(endpoint || '').trim();
            if (!href || tried.has(href)) continue;
            tried.add(href);
            try {
              const result = await fetchBackendApiBytes(href, candidateProjectId);
              validateUploadedFilePayload(fileName || href, result);
              log(`upload candidate ok api-file-id ${href} bytes=${result.bytes.length}`);
              return result;
            } catch (error) {
              errors.push(`api-file-id:${error?.message || error}`);
              log(`upload candidate failed api-file-id ${href} ${error?.message || error}`);
            }
          }
        }
      } catch (error) {
        errors.push(`conversation-api:${error?.message || error}`);
        log(`upload api resolution failed ${fileName} ${error?.message || error}`);
      }
    }

    throw new Error(errors.length ? errors.join(' | ') : 'UPLOAD_FETCH_FAILED');
  }

  async function fetchDownloadFileBytes(url, entry = {}) {
    const raw = String(url || '').trim();
    const strict = entry?.filesOnly === true;
    const check = () => { if (strict && typeof entry.check === 'function') entry.check(); };
    check();
    const fileName = canonicalDownloadFilename(entry?.name || '');
    const conversationId = String(entry?.conversationId || currentConversationId() || '').trim();
    const messageId = String(entry?.messageId || '').trim();
    const projectId = String(entry?.projectId || currentProjectId() || '').trim();
    const fileId = String(entry?.fileId || '').trim();
    const sandboxPath = strict
      ? normalizeSandboxPath(entry?.sandboxPath || (/^sandbox:/i.test(raw) ? raw : ''))
      : normalizeSandboxPath(entry?.sandboxPath || raw, fileName) || (fileName ? `/mnt/data/${fileName}` : '');
    const errors = [];
    const tried = new Set();

    const attempt = async (candidate, label = 'download') => {
      check();
      const href = String(candidate || '').trim();
      if (!href || tried.has(href)) return null;
      tried.add(href);
      try {
        let result;
        if (/^https:/i.test(href)) {
          result = isSameOriginBackendApiUrl(href)
            ? await fetchBackendApiBytes(href, projectId)
            : await fetchAttachmentBytes(href);
        } else if (/^(?:data:|blob:)/i.test(href)) {
          const response = await fetch(href);
          if (!response.ok) throw new Error(`DOWNLOAD_HTTP_${response.status}`);
          const bytes = new Uint8Array(await response.arrayBuffer());
          result = {
            bytes,
            contentType: String(response.headers.get('content-type') || ''),
            finalUrl: href,
            size: bytes.length
          };
        } else {
          throw new Error(/^sandbox:/i.test(href) ? 'DOWNLOAD_SANDBOX_NEEDS_RESOLVE' : 'DOWNLOAD_URL_NOT_FETCHABLE');
        }

        const metaUrl = metaDownloadUrlFromBytes(result.bytes, result.contentType);
        if (metaUrl) {
          const finalResult = await fetchAttachmentBytes(metaUrl);
          validateDownloadedFilePayload(fileName || href, finalResult);
          log(`download candidate ok ${label}-meta ${href} -> ${metaUrl} bytes=${finalResult.bytes.length}`);
          return finalResult;
        }

        validateDownloadedFilePayload(fileName || href, result);
        log(`download candidate ok ${label} ${href} bytes=${result.bytes.length}`);
        return result;
      } catch (error) {
        check();
        errors.push(`${label}:${error?.message || error}`);
        log(`download candidate failed ${label} ${href} ${error?.message || error}`);
        return null;
      }
    };

    if (/^(?:https:|blob:|data:)/i.test(raw)) {
      const direct = await attempt(raw, 'direct');
      if (direct) return direct;
    }

    for (const endpoint of fileDownloadEndpointCandidates(fileId, conversationId)) {
      const byFileId = await attempt(endpoint, 'entry-file-id');
      if (byFileId) return byFileId;
    }

    for (const candidate of conversationDownloadEndpointCandidates(conversationId, messageId, sandboxPath)) {
      const resolved = await attempt(candidate, 'sandbox');
      if (resolved) return resolved;
    }

    if (!strict && conversationId && fileName) {
      try {
        const conversationData = await fetchConversationJson(conversationId, projectId);
        const fullApiCandidates = collectConversationApiDownloadEntries(conversationData, conversationId, projectId)
          .filter((candidate) => String(candidate?.name || '').toLowerCase() === fileName.toLowerCase());
        // The recursive compatibility scan can explode on generic labels such as
        // "Copy" because the word appears throughout a conversation. Only use
        // that fallback for real filename-shaped names and cap it to avoid
        // hundreds of network attempts per file.
        const fallbackApiCandidates = /\.[A-Za-z0-9]{1,12}$/i.test(fileName)
          ? findConversationDownloadCandidates(conversationData, fileName, conversationId).slice(0, 24)
          : [];
        log(`download api candidates ${fileName} structured=${fullApiCandidates.length} fallback=${fallbackApiCandidates.length}`);

        for (const candidate of [...fullApiCandidates, ...fallbackApiCandidates]) {
          if (candidate.url && !/^sandbox:/i.test(candidate.url)) {
            const byUrl = await attempt(candidate.url, 'api-url');
            if (byUrl) return byUrl;
          }
          for (const endpoint of fileDownloadEndpointCandidates(candidate.fileId, conversationId)) {
            const byFileId = await attempt(endpoint, 'file-id');
            if (byFileId) return byFileId;
          }
          const candidateSandbox = normalizeSandboxPath(candidate.sandboxPath || candidate.url, fileName) || sandboxPath;
          for (const endpoint of conversationDownloadEndpointCandidates(conversationId, candidate.messageId || messageId, candidateSandbox)) {
            const bySandbox = await attempt(endpoint, 'api-sandbox');
            if (bySandbox) return bySandbox;
          }
        }
      } catch (error) {
        errors.push(`conversation-api:${error?.message || error}`);
        log(`download conversation api failed ${fileName} ${error?.message || error}`);
      }
    }

    if (!raw && !sandboxPath && !fileId) throw new Error('DOWNLOAD_URL_MISSING');
    throw new Error(errors.length ? errors.join(' | ') : 'DOWNLOAD_FETCH_FAILED');
  }

  function extractDownloadFileEntries(container, role) {
    if (!container || String(role || '').toLowerCase() !== 'assistant') return [];

    const found = new Map();
    const conversationId = currentConversationId();
    const projectId = currentProjectId();
    const containerMessageId = messageIdFromElement(container);

    const add = (name, href = '', extra = {}) => {
      const cleaned = canonicalDownloadFilename(name);
      if (!cleaned || !looksLikeUploadedFilename(cleaned)) return;

      const realHref = isRealDownloadUrlCandidate(href) ? String(href || '') : '';
      const sandboxPath = normalizeSandboxPath(extra.sandboxPath || realHref, cleaned);
      const fileId = String(extra.fileId || pointerToFileId(realHref) || '').trim();

      // Never invent sandbox:/mnt/data/<filename> from a label only.
      // The conversation API merge supplies real sandbox paths/file IDs for
      // generated assistant files. DOM labels alone caused 106-byte JSON/error
      // payloads and fake entries in Download/.
      if (!realHref && !sandboxPath && !fileId) return;

      const url = realHref || (sandboxPath ? `sandbox:${sandboxPath}` : '');
      const messageId = String(extra.messageId || containerMessageId || '').trim();
      const key = `${cleaned.toLowerCase()}|${url}|${messageId}|${conversationId}|${fileId}`;

      if (!found.has(key)) {
        found.set(key, {
          name: cleaned,
          url,
          sandboxPath,
          fileId,
          conversationId,
          projectId,
          messageId
        });
      }
    };

    const extractNamesFromClickableText = (value) => {
      const raw = String(value || '').replace(/\r/g, '\n').trim();
      if (!raw) return [];

      const names = [];
      const seen = new Set();

      const push = (candidate) => {
        const cleaned = canonicalDownloadFilename(candidate);
        if (!cleaned || !looksLikeUploadedFilename(cleaned)) return;
        const key = cleaned.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        names.push(cleaned);
      };

      // First, use existing line-oriented filename detection.
      filenameCandidatesFromText(raw).forEach(push);

      // Then explicitly remove common download verbs and re-check.
      raw.split(/\n+/).forEach((line) => {
        const cleanedLine = line
          .replace(/^(?:download|télécharger|telecharger|download file|download the file|fichier à télécharger|fichier a telecharger)\s*[:\-–—]*\s*/i, '')
          .trim();
        if (looksLikeUploadedFilename(cleanedLine)) push(cleanedLine);

        // Catch a filename embedded inside a clickable label such as:
        // "Télécharger brave-extension-ChatGPT-Export_runtime_v5.0.16.zip"
        const matches = cleanedLine.match(/[^<>"|?*\n]{1,240}\.[a-z0-9][a-z0-9._+-]{0,15}/ig) || [];
        matches.forEach((m) => {
          const candidate = m
            .replace(/^(?:download|télécharger|telecharger)\s+/i, '')
            .trim();
          push(candidate);
        });
      });

      return names;
    };

    const inspect = (el) => {
      if (!el || el.closest?.(`#${WIDGET_ID}`)) return;

      const href = bestDownloadUrlFromElement(el);
      const messageId = messageIdFromElement(el) || containerMessageId;

      const explicitDownload = el.hasAttribute?.('download')
        || Boolean(el.getAttribute?.('data-filename'))
        || Boolean(el.getAttribute?.('data-file-name'));

      const signal = [
        el.getAttribute?.('data-testid') || '',
        el.getAttribute?.('aria-label') || '',
        el.getAttribute?.('title') || '',
        el.className || ''
      ].join(' ').toLowerCase();

      const visible = String(el.innerText || el.textContent || '').trim();
      const visibleNames = extractNamesFromClickableText(visible);
      const labelNames = [
        el.getAttribute?.('aria-label'),
        el.getAttribute?.('title')
      ].filter(Boolean).flatMap(extractNamesFromClickableText);

      const downloadVerb = /\b(download|télécharger|telecharger)\b/i.test(
        `${visible} ${el.getAttribute?.('aria-label') || ''} ${el.getAttribute?.('title') || ''}`
      );

      const structural = /(download|file|attachment|artifact)/i.test(signal)
        || elementLooksLikeAttachmentCard(el);

      const strongHref = isStrongDownloadHref(href);
      const clickableFilename = visibleNames.length > 0 || labelNames.length > 0;

      // Ignore generic ChatGPT buttons unless they carry a real filename/download
      // signal. This removes CSS-class false positives from the project index.
      if (!explicitDownload && !structural && !strongHref && !downloadVerb && !clickableFilename) return;
      if (!clickableFilename && !explicitDownload && !strongHref) return;

      const attrNames = [
        el.getAttribute?.('download'),
        el.getAttribute?.('data-filename'),
        el.getAttribute?.('data-file-name'),
        downloadFilenameFromHref(href)
      ].filter(Boolean);

      attrNames.forEach((name) => add(name, href, { messageId, sandboxPath: normalizeSandboxPath(href, name) }));
      visibleNames.forEach((name) => add(name, href, { messageId, sandboxPath: normalizeSandboxPath(href, name) }));
      labelNames.forEach((name) => add(name, href, { messageId, sandboxPath: normalizeSandboxPath(href, name) }));
    };

    try {
      container.querySelectorAll?.(
        'a[href], a[download], button, [role="link"], [role="button"], ' +
        '[data-filename], [data-file-name], [data-download-url], [data-file-url], [data-url]'
      ).forEach(inspect);
    } catch { /* ignored */ }

    const result = Array.from(found.values());
    if (result.length) {
      log(`files to download detected=${result.length} ${result.map((entry) => `${entry.name}${entry.url ? '' : ' (no-url)'}`).join(' | ')}`);
    }
    return result;
  }

  function extractUploadedFileEntries(container, role) {
    if (!container || String(role || '').toLowerCase() !== 'user') return [];

    const entries = new Map();
    const contentBody = contentNode(container);
    const urlPool = [];

    const addUrlPool = (url) => {
      const normalized = normalizeAttachmentUrl(url);
      if (!normalized || !isLikelyAttachmentUrl(normalized)) return;
      if (!urlPool.includes(normalized)) urlPool.push(normalized);
    };

    const add = (name, url = '', explicit = false) => {
      const cleaned = cleanUploadedFilename(name);
      if (!cleaned) return;
      if (!explicit && !looksLikeUploadedFilename(cleaned)) return;

      const normalizedUrl = normalizeAttachmentUrl(url);
      const key = cleaned.toLowerCase();
      const existing = entries.get(key);

      if (!existing) entries.set(key, { name: cleaned, url: normalizedUrl || '' });
      else if (!existing.url && normalizedUrl) existing.url = normalizedUrl;

      if (normalizedUrl) addUrlPool(normalizedUrl);
    };

    const inspect = (el, explicitSignal = false) => {
      if (!el || el.closest?.(`#${WIDGET_ID}`)) return;

      const ownUrl = attachmentUrlFromElement(el);
      if (ownUrl) addUrlPool(ownUrl);

      [
        el.getAttribute?.('data-filename'),
        el.getAttribute?.('data-file-name'),
        el.getAttribute?.('download')
      ].filter(Boolean).forEach((name) => add(name, ownUrl, true));

      [
        el.getAttribute?.('aria-label'),
        el.getAttribute?.('title')
      ].filter(Boolean).forEach((label) => {
        filenameCandidatesFromText(label).forEach((name) => add(name, ownUrl));
      });

      if (el.tagName?.toLowerCase() === 'a') {
        const href = el.getAttribute?.('href') || el.href || '';
        const normalizedHref = normalizeAttachmentUrl(href);
        if (normalizedHref && isLikelyAttachmentUrl(normalizedHref)) addUrlPool(normalizedHref);

        const fromHref = uploadedFilenameFromHref(href);
        if (fromHref) add(fromHref, href);
      }

      const visible = String(el.innerText || el.textContent || '').trim();
      if (visible && (explicitSignal || elementLooksLikeAttachmentCard(el))) {
        filenameCandidatesFromText(visible).forEach((name) => add(name, ownUrl));
      }

      if (explicitSignal || elementLooksLikeAttachmentCard(el)) {
        let parent = el.parentElement;
        for (let depth = 0; parent && parent !== container && depth < 4; depth += 1, parent = parent.parentElement) {
          const parentUrl = attachmentUrlFromElement(parent) || ownUrl;
          if (parentUrl) addUrlPool(parentUrl);

          const txt = String(parent.innerText || parent.textContent || '').trim();
          if (txt && txt.length <= 500) {
            filenameCandidatesFromText(txt).forEach((name) => add(name, parentUrl));
          }
        }
      }
    };

    // Existing strong selectors.
    try {
      if (container.matches?.(ATTACHMENT_EXPLICIT_SELECTOR)) inspect(container, true);
      container.querySelectorAll?.(ATTACHMENT_EXPLICIT_SELECTOR).forEach((el) => inspect(el, true));
    } catch { /* ignored */ }

    // All clickable controls. A real attachment URL is accepted even when the
    // link happens to sit inside the message body.
    try {
      container.querySelectorAll?.('a[href], button, [role="link"], [role="button"]').forEach((el) => {
        const explicit = Boolean(el.matches?.(ATTACHMENT_EXPLICIT_SELECTOR));
        const structural = elementLooksLikeAttachmentCard(el);
        const ownUrl = attachmentUrlFromElement(el);
        const realFileUrl = Boolean(ownUrl && isLikelyAttachmentUrl(ownUrl));
        const insidePlainBody = Boolean(contentBody && contentBody !== el && contentBody.contains?.(el));

        if (insidePlainBody && !explicit && !structural && !realFileUrl) return;
        inspect(el, explicit || structural || realFileUrl);
      });
    } catch { /* ignored */ }

    // Scan every descendant outside normal prose for filename-shaped text.
    // This catches current ChatGPT file chips whose outer div has no stable
    // data-testid or download attribute.
    try {
      const outsideNames = filenameTextOutsideMessageBody(container, contentBody);
      outsideNames.forEach((name) => add(name, '', true));
    } catch { /* ignored */ }

    // Collect attachment URLs from any descendant/unknown data-* attribute.
    try {
      for (const el of Array.from(container.querySelectorAll?.('*') || [])) {
        const url = attachmentUrlFromElement(el);
        if (url) addUrlPool(url);
      }
    } catch { /* ignored */ }

    // Pair names and URLs.
    const unresolved = Array.from(entries.values()).filter((entry) => !entry.url);

    for (const entry of unresolved) {
      const exact = urlPool.find((url) => {
        const fromUrl = uploadedFilenameFromHref(url);
        return fromUrl && fromUrl.toLowerCase() === entry.name.toLowerCase();
      });
      if (exact) entry.url = exact;
    }

    const stillUnresolved = Array.from(entries.values()).filter((entry) => !entry.url);

    // A single file card with one filename and one file URL is unambiguous.
    if (stillUnresolved.length === 1 && urlPool.length === 1) {
      stillUnresolved[0].url = urlPool[0];
    }

    const result = Array.from(entries.values());
    if (result.length) {
      log(
        `attachment detector names=${result.length} urls=${urlPool.length} ` +
        `paired=${result.filter((entry) => entry.url).length} ` +
        result.map((entry) => `${entry.name}${entry.url ? '[url]' : '[no-url]'}`).join(' | ')
      );
    }

    return result;
  }

  function extractUploadedFileNames(container, role) {
    return extractUploadedFileEntries(container, role).map((entry) => entry.name);
  }

  function uploadedFilesMarkdown(names) {
    const files = Array.from(new Set((names || []).filter(Boolean)));
    if (!files.length) return '';
    const safeInline = (name) => String(name).replace(/`/g, '\\`');
    if (files.length === 1) return `**File Uploaded:** \`${safeInline(files[0])}\``;
    return `**Files Uploaded:**\n${files.map((name) => `- \`${safeInline(name)}\``).join('\n')}`;
  }

  function messageTextWithUploads(container, role, uploadEntries = null) {
    const base = nodeToMarkdown(contentNode(container)).replace(/\n{4,}/g, '\n\n\n').trim();
    const entries = Array.isArray(uploadEntries) ? uploadEntries : extractUploadedFileEntries(container, role);
    const uploads = entries.map((entry) => entry.name);
    const uploadBlock = uploadedFilesMarkdown(uploads);
    if (!uploadBlock) return base;
    if (uploads.length) {
      const downloadable = entries.filter((entry) => entry.url).length;
      log(`uploaded files detected=${uploads.length} downloadable=${downloadable} ${uploads.join(' | ')}`);
    }
    return [base, uploadBlock].filter(Boolean).join('\n\n').trim();
  }

  function collectVisibleMessages(all) {
    const containers = getContainers();
    runtime.metrics.containersSeen = Math.max(runtime.metrics.containersSeen, containers.length);
    containers.forEach((container, i) => {
      try {
        const role = roleOf(container);
        const uploads = extractUploadedFileEntries(container, role);
        const downloads = extractDownloadFileEntries(container, role);
        const text = messageTextWithUploads(container, role, uploads);
        if (!text) return;
        const order = containerOrder(container, i);
        const key = messageKey(container, role, text, order);
        const previous = all.get(key);
        const mergedUploads = new Map();
        [...(previous?.uploads || []), ...uploads].forEach((entry) => {
          const k = `${String(entry?.name || '').toLowerCase()}|${String(entry?.url || '')}`;
          if (entry?.name && !mergedUploads.has(k)) mergedUploads.set(k, entry);
        });
        const mergedDownloads = new Map();
        [...(previous?.downloads || []), ...downloads].forEach((entry) => {
          const k = `${String(entry?.name || '').toLowerCase()}|${String(entry?.url || '')}`;
          if (entry?.name && !mergedDownloads.has(k)) mergedDownloads.set(k, entry);
        });
        all.set(key, {
          role,
          text,
          index: i + 1,
          order,
          uploads: Array.from(mergedUploads.values()),
          downloads: Array.from(mergedDownloads.values())
        });
      } catch (error) {
        runtime.metrics.collectErrors += 1;
        log(`collect error ${error?.message || error}`);
      }
    });
  }

  function getContainers() {
    updateDomMetrics();
    const roleNodes = Array.from(document.querySelectorAll('[data-message-author-role], [data-author-role]'));
    const roleContainers = roleNodes.map((n) => messageContainerFor(n) || n.closest?.('article') || n);
    const turnNodes = Array.from(document.querySelectorAll('article[data-testid^="conversation-turn-"], [data-testid^="conversation-turn-"]'));
    const articleNodes = Array.from(document.querySelectorAll('article[data-testid*="conversation"], article[data-testid*="message"]'));
    const genericNodes = Array.from(document.querySelectorAll('[data-testid*="user-message"], [data-testid*="assistant-message"], [data-testid*="message"]'))
      .map((n) => messageContainerFor(n) || n.closest?.('article') || n);
    const primary = dedupeElements([...turnNodes, ...roleContainers, ...articleNodes, ...genericNodes]);
    if (primary.length) return primary;

    // Last-resort fallback for a future ChatGPT DOM change: collect visible direct children under main that look like real chat content.
    const main = document.querySelector('main, [role="main"]') || document.body;
    const fallback = Array.from(main.querySelectorAll(':scope > div, :scope article, :scope section'))
      .filter((n) => !widget?.contains(n) && norm(n.innerText || n.textContent).length > 20);
    return dedupeElements(fallback);
  }

  function roleOf(container) {
    const n = container?.matches?.('[data-message-author-role], [data-author-role]') ? container : container?.querySelector?.('[data-message-author-role], [data-author-role]');
    const role = (n?.getAttribute?.('data-message-author-role') || n?.getAttribute?.('data-author-role') || container?.getAttribute?.('data-message-author-role') || container?.getAttribute?.('data-author-role') || '').toLowerCase();
    if (role === 'user') return 'User';
    if (role === 'assistant') return 'Assistant';
    if (role === 'tool') return 'Tool';
    const tid = String(container?.getAttribute?.('data-testid') || '').toLowerCase();
    if (tid.includes('user')) return 'User';
    if (tid.includes('assistant')) return 'Assistant';
    return 'Message';
  }

  function contentNode(container) {
    const n = container?.matches?.('[data-message-author-role], [data-author-role]') ? container : container?.querySelector?.('[data-message-author-role], [data-author-role]');
    return n?.querySelector?.('.markdown, .prose, [class*="markdown"], [class*="prose"], [data-testid*="message-content"], [class*="whitespace-pre-wrap"]') || n || container;
  }

  function collectMessages() {
    return getContainers().map((container, i) => {
      try {
        const role = roleOf(container);
        const uploads = extractUploadedFileEntries(container, role);
        const downloads = extractDownloadFileEntries(container, role);
        const text = messageTextWithUploads(container, role, uploads);
        return text ? { role, text, index: i + 1, uploads, downloads } : null;
      } catch (error) {
        runtime.metrics.collectErrors += 1;
        log(`collectMessages error ${error?.message || error}`);
        return null;
      }
    }).filter(Boolean);
  }

  function extractCodeText(pre) {
    const code = pre.querySelector?.('code') || pre;
    const lineNodes = Array.from(code.querySelectorAll?.('[data-line], .line, .hljs-ln-line') || []);
    if (lineNodes.length > 1) {
      return lineNodes.map((n) => (n.innerText || n.textContent || '').replace(/\n+$/g, '')).join('\n');
    }
    let text = code.innerText || code.textContent || '';
    text = text.replace(/^(copy code|copier le code)\s*/i, '');
    text = text.replace(/^([A-Za-z0-9_#+.-]{1,24})\n(?=\S)/, '');
    return text.replace(/\n+$/g, '');
  }

  function nodeToMarkdown(node) {
    if (!node) return '';
    if (node.nodeType === Node.TEXT_NODE) return node.nodeValue || '';
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const tag = node.tagName.toLowerCase();
    if (['script', 'style', 'svg', 'button'].includes(tag)) return '';
    if (tag === 'br') return '\n';
    if (tag === 'pre') return `\n\n\`\`\`\n${extractCodeText(node)}\n\`\`\`\n\n`;
    if (tag === 'code') return `\`${node.textContent.replace(/`/g, '\\`')}\``;
    if (/^h[1-6]$/.test(tag)) return `\n\n${'#'.repeat(Number(tag[1]))} ${children(node).trim()}\n\n`;
    if (tag === 'p') return `\n\n${children(node).trim()}\n\n`;
    if (tag === 'strong' || tag === 'b') return `**${children(node).trim()}**`;
    if (tag === 'em' || tag === 'i') return `*${children(node).trim()}*`;
    if (tag === 'a') {
      const href = node.getAttribute('href') || '';
      const label = children(node).trim() || href;
      return href && !href.startsWith('javascript:') ? `[${label}](${href})` : label;
    }
    if (tag === 'li') return `- ${children(node).trim().replace(/\n/g, '\n  ')}\n`;
    if (tag === 'ul' || tag === 'ol') return `\n${children(node)}\n`;
    if (tag === 'blockquote') return children(node).trim().split('\n').map((l) => `> ${l}`).join('\n');
    return children(node);
  }

  function children(node) { return Array.from(node.childNodes || []).map(nodeToMarkdown).join(''); }

  function cleanTitleText(value) {
    let t = norm(value);
    if (!t) return '';
    t = t.replace(/[\u0000-\u001f\u007f]+/g, ' ');
    t = t.replace(/\s*[-–—|]\s*ChatGPT\s*$/i, '');
    t = t.replace(/^ChatGPT\s*[-–—|]\s*/i, '');
    t = t.replace(/^open\s+conversation\s*[-:]*\s*/i, '');
    t = t.replace(/^open\s+(.+?)\s+project$/i, '$1');
    t = t.replace(/^open\s+project\s*[-:]*\s*/i, '');
    t = t.replace(/^ouvrir\s+(?:le\s+)?projet\s*[-:]*\s*/i, '');
    t = t.replace(/^conversation\s*[-:]*\s*/i, '');
    t = t.replace(/^discussion\s*[-:]*\s*/i, '');
    t = t.replace(/^project\s*[-:]*\s*/i, '');
    t = t.replace(/^projet\s*[-:]*\s*/i, '');
    t = t.replace(/\bcopy link\b|\brename\b|\bdelete\b|\bshare\b|\barchive\b/gi, '');
    t = t.replace(/\bcopier le lien\b|\brenommer\b|\bsupprimer\b|\bpartager\b|\barchiver\b/gi, '');
    t = t.replace(/\bproject settings\b|\bparamètres du projet\b/gi, '');
    t = t.replace(/\s*,?\s*(?:chat|conversation|discussion)\s+(?:in|dans)\s+(?:the\s+|le\s+|la\s+)?(?:project|projet)\s+.+$/i, '');
    t = t.replace(/\s*,?\s*(?:chat|conversation|discussion)\s+(?:du|de la|de l'|de)\s+(?:project|projet)\s+.+$/i, '');
    return norm(t.replace(/\n+/g, ' '));
  }

  function isBadTitleCandidate(value) {
    const t = norm(value);
    if (!t) return true;
    const low = t.toLowerCase();
    if (t.length < 2 || t.length > 180) return true;

    // Final safety guard only. The normal path below relies on structural DOM context:
    // current conversation links, active project links, project headers/breadcrumbs.
    const badExact = [
      'chatgpt', 'openai', 'project', 'projects', 'projet', 'projets',
      'new project', 'nouveau projet', 'new chat', 'nouveau chat',
      'skip to content', 'passer au contenu', 'content', 'main content',
      'menu', 'more', 'plus', 'library', 'history', 'settings',
      'upgrade', 'log in', 'sign up', 'search', 'search chats',
      'rechercher', 'rechercher des chats'
    ];
    if (badExact.includes(low)) return true;
    if (/^(skip|passer)\s+(to|au)\s+content$/i.test(t)) return true;
    return false;
  }

  function candidateText(value) {
    const t = cleanTitleText(value);
    return isBadTitleCandidate(t) ? '' : t;
  }

  function stripProjectPrefixFromChatTitle(chatTitle, projectName) {
    const chat = candidateText(chatTitle);
    const project = candidateText(projectName);
    if (!chat || !project) return chat;

    const esc = project.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const prefixed = new RegExp(`^${esc}\\s*[-–—|:]\\s*(.+)$`, 'i');
    const match = chat.match(prefixed);
    if (match) {
      const stripped = candidateText(match[1]);
      if (stripped) return stripped;
    }

    return chat;
  }

  function parseChatProjectLabel(value) {
    const raw = norm(value);
    if (!raw) return { chat: '', project: '' };
    const patterns = [
      /^(.*?)\s*,?\s*(?:chat|conversation|discussion)\s+(?:in|dans)\s+(?:the\s+|le\s+|la\s+)?(?:project|projet)\s+(.+)$/i,
      /^(.*?)\s*,?\s*(?:chat|conversation|discussion)\s+(?:du|de la|de l'|de)\s+(?:project|projet)\s+(.+)$/i
    ];
    for (const re of patterns) {
      const m = raw.match(re);
      if (!m) continue;
      const chat = candidateText(m[1]);
      const project = candidateText(String(m[2] || '').replace(/\s+folder$/i, ''));
      if (chat || project) return { chat, project };
    }
    return { chat: '', project: '' };
  }

  function rawHref(el) {
    try { return String(el?.getAttribute?.('href') || el?.href || ''); } catch { return ''; }
  }

  function sameOriginPath(href) {
    try {
      const u = new URL(href, location.href);
      if (u.origin !== location.origin) return '';
      return u.pathname.replace(/\/+$/, '') || '/';
    } catch { return ''; }
  }

  function currentPath() {
    return (location.pathname || '/').replace(/\/+$/, '') || '/';
  }

  function conversationIdFromPath(path = location.pathname) {
    const m = String(path || '').match(/\/c\/([a-z0-9-]{10,})/i);
    return m ? m[1] : '';
  }

  function isHashOnlyLink(href) {
    const raw = String(href || '').trim();
    if (!raw) return false;
    if (raw.startsWith('#')) return true;
    try {
      const u = new URL(raw, location.href);
      const current = new URL(location.href);
      return Boolean(u.hash)
        && u.origin === current.origin
        && u.pathname === current.pathname
        && u.search === current.search
        && !/\/c\//i.test(raw);
    } catch { return false; }
  }

  function looksLikeConversationPath(path) {
    return /\/c\/[a-z0-9-]{10,}/i.test(String(path || ''));
  }

  function looksLikeProjectPath(path) {
    return /(?:\/g\/g-p-|\/project\/|\/projects\/)/i.test(String(path || '')) && !looksLikeConversationPath(path);
  }

  function isActionOrAccessibilityLink(el, text = '', href = '') {
    const t = norm(text).toLowerCase();
    const raw = String(href || rawHref(el)).trim().toLowerCase();
    if (!el) return true;
    if (el.closest?.(`#${WIDGET_ID}`)) return true;
    if (isHashOnlyLink(raw)) return true;
    if (/^(skip|passer)\s+(to|au)\s+content$/i.test(t)) return true;
    if (/^(new|create|add)\s+project$/i.test(t)) return true;
    if (/^(nouveau|créer|creer|ajouter)\s+projet$/i.test(t)) return true;
    if (/\/projects?\/(new|create)(?:$|[/?#])/i.test(raw)) return true;
    if (/\/g\/(new|create)(?:$|[/?#])/i.test(raw)) return true;
    return false;
  }

  function activeScore(el) {
    if (!el) return 0;
    let score = 0;
    const attrs = [
      el.getAttribute?.('aria-current'),
      el.getAttribute?.('data-active'),
      el.getAttribute?.('data-selected'),
      el.getAttribute?.('aria-selected')
    ].filter(Boolean).join(' ');
    if (/page|true|location/i.test(attrs)) score += 80;
    const nodes = [el, el.parentElement, el.parentElement?.parentElement].filter(Boolean);
    const joinedClass = nodes.map((n) => String(n.className || '')).join(' ');
    if (/\b(active|selected|current)\b/i.test(joinedClass)) score += 35;
    if (/bg-token-sidebar-surface-secondary|sidebar-surface-secondary|bg-token-main-surface-secondary/i.test(joinedClass)) score += 30;
    if (el.closest?.('[aria-current="page"],[data-active="true"],[data-selected="true"],[aria-selected="true"]')) score += 25;
    return score;
  }

  function structuralContextScore(el) {
    if (!el) return 0;
    let score = 0;
    if (el.closest?.('nav, aside, [data-testid*="sidebar"], [class*="sidebar"]')) score += 14;
    if (el.closest?.('header, [role="banner"], [data-testid*="header"]')) score += 8;
    if (el.closest?.('[aria-label*="breadcrumb" i], [data-testid*="breadcrumb" i]')) score += 12;
    return score;
  }

  function visibleText(el) {
    if (!el || !isVisibleElement(el)) return '';
    const text = norm(el.innerText || el.textContent || '');
    return text.length <= 240 ? text : '';
  }

  function elementTextLines(el) {
    const out = [];
    try {
      const raw = String(el?.innerText || el?.textContent || '');
      raw.split(/\n+/).forEach((line) => {
        const text = candidateText(line);
        if (text) out.push(text);
      });
    } catch { /* ignored */ }
    return out;
  }

  function titleCandidateFromElement(el) {
    if (!el) return '';
    const values = [];
    try {
      values.push(el.getAttribute?.('data-title'));
      values.push(el.getAttribute?.('title'));
      values.push(el.getAttribute?.('aria-label'));
      el.querySelectorAll?.('[data-title], [title]')?.forEach((child) => {
        if (child.closest?.('button, [role="button"]')) return;
        values.push(child.getAttribute?.('data-title'));
        values.push(child.getAttribute?.('title'));
      });
    } catch { /* ignored */ }
    values.push(...elementTextLines(el));
    values.push(visibleText(el));

    const candidates = [];
    values.forEach((value, idx) => {
      const text = candidateText(value);
      if (!text) return;
      let score = 0;
      if (idx <= 2) score += 14;
      if (/^[-0-9]{2,}\.|ExtBr|Export|NoXoZ|NoXoZ\.be/i.test(text)) score += 10;
      score += Math.min(20, text.length / 6);
      candidates.push({ text, score });
    });
    candidates.sort((a, b) => (b.score - a.score) || (b.text.length - a.text.length));
    return candidates[0]?.text || '';
  }

  function titleCandidateScore(el, text, path, cur, cid) {
    let score = 0;
    if (path === cur) score += 110;
    if (cid && path.includes(`/c/${cid}`)) score += 120;
    if (looksLikeConversationPath(path)) score += 35;
    score += activeScore(el);
    score += structuralContextScore(el);
    if (/^[-0-9]{2,}\.|ExtBr|Export|NoXoZ/i.test(text)) score += 10;
    score += Math.min(12, Math.floor(text.length / 12));
    return score;
  }

  function currentConversationIdFromActiveLinks() {
    const candidates = [];
    document.querySelectorAll('a[href*="/c/"]').forEach((a) => {
      const href = rawHref(a);
      if (isHashOnlyLink(href)) return;
      const path = sameOriginPath(href);
      if (!looksLikeConversationPath(path)) return;
      const score = activeScore(a) + structuralContextScore(a);
      if (score <= 0) return;
      const cid = conversationIdFromPath(path);
      if (cid) candidates.push({ cid, score });
    });
    candidates.sort((a, b) => b.score - a.score);
    return candidates[0]?.cid || '';
  }

  function findChatTitleFromLinks() {
    const cur = currentPath();
    const cid = conversationIdFromPath(cur) || currentConversationIdFromActiveLinks();
    const candidates = [];
    document.querySelectorAll('a[href*="/c/"]').forEach((a) => {
      const href = rawHref(a);
      if (isHashOnlyLink(href)) return;
      const path = sameOriginPath(href);
      if (!looksLikeConversationPath(path)) return;
      if (cid && !path.includes(`/c/${cid}`)) return;
      if (!cid && path !== cur && activeScore(a) <= 0) return;
      const text = titleCandidateFromElement(a);
      if (!text || isActionOrAccessibilityLink(a, text, href)) return;
      candidates.push({ text, score: titleCandidateScore(a, text, path, cur, cid) });
    });
    candidates.sort((a, b) => (b.score - a.score) || (b.text.length - a.text.length));
    return candidates[0]?.text || '';
  }

  function findChatTitleFromDocument() {
    const selectors = [
      '[data-testid="conversation-title"]',
      '[data-testid*="conversation-title" i]',
      '[data-testid*="chat-title" i]',
      'main h1',
      '[role="main"] h1'
    ];
    for (const selector of selectors) {
      try {
        for (const el of document.querySelectorAll(selector)) {
          const t = titleCandidateFromElement(el);
          if (t && !isActionOrAccessibilityLink(el, t, '')) return t;
        }
      } catch { /* ignored */ }
    }
    const metaTitle = document.querySelector('meta[property="og:title"]')?.content;
    const metaText = candidateText(metaTitle);
    if (metaText) return metaText;
    const docTitle = candidateText(document.title);
    return docTitle || '';
  }

  function projectBasePath() {
    const path = currentPath();
    const patterns = [
      /^(\/g\/g-p-[^/]+)(?:\/|$)/i,
      /^(\/project\/[^/]+)(?:\/|$)/i,
      /^(\/projects\/[^/]+)(?:\/|$)/i
    ];
    for (const re of patterns) {
      const m = path.match(re);
      if (m) return m[1].replace(/\/+$/, '');
    }
    return '';
  }

  function findProjectBaseFromActiveLinks() {
    const candidates = [];
    document.querySelectorAll('a[href*="/g/g-p-"], a[href*="/project/"], a[href*="/projects/"]').forEach((a) => {
      const href = rawHref(a);
      if (isHashOnlyLink(href)) return;
      const path = sameOriginPath(href);
      if (!looksLikeProjectPath(path)) return;
      const text = titleCandidateFromElement(a);
      if (isActionOrAccessibilityLink(a, text, href)) return;
      const score = activeScore(a) + structuralContextScore(a);
      if (score < 20) return;
      candidates.push({ path, score });
    });
    candidates.sort((a, b) => (b.score - a.score) || (a.path.length - b.path.length));
    return candidates[0]?.path || '';
  }

  function findProjectNameFromLinks(basePath) {
    const candidates = [];
    document.querySelectorAll('a[href*="/g/g-p-"], a[href*="/project/"], a[href*="/projects/"]').forEach((el) => {
      const href = rawHref(el);
      if (isHashOnlyLink(href)) return;
      const path = sameOriginPath(href);
      if (!looksLikeProjectPath(path)) return;
      const text = titleCandidateFromElement(el);
      if (!text || isActionOrAccessibilityLink(el, text, href)) return;

      let pathMatch = false;
      if (basePath) pathMatch = sameProjectPath(path, basePath);
      else pathMatch = activeScore(el) > 0;
      if (!pathMatch) return;

      let score = path === basePath ? 120 : 70;
      score += activeScore(el);
      score += structuralContextScore(el);
      if (/extension/i.test(text)) score += 4;
      candidates.push({ text, score });
    });
    candidates.sort((a, b) => (b.score - a.score) || (b.text.length - a.text.length));
    return candidates[0]?.text || '';
  }

  function findProjectNameFromHeader() {
    const selectors = [
      '[data-testid="project-name"]',
      '[data-testid*="project-name" i]',
      '[data-testid*="project-title" i]',
      '[data-testid*="project-header" i]',
      '[data-testid*="project-sidebar-header" i]',
      '[data-testid*="breadcrumb" i] a',
      '[aria-label*="breadcrumb" i] a',
      'header [data-testid*="project" i]',
      '[role="banner"] [data-testid*="project" i]'
    ];
    const candidates = [];
    for (const selector of selectors) {
      try {
        for (const el of document.querySelectorAll(selector)) {
          const href = rawHref(el);
          const text = titleCandidateFromElement(el);
          if (!text || isActionOrAccessibilityLink(el, text, href)) continue;
          let score = activeScore(el) + structuralContextScore(el);
          if (el.matches?.('[data-testid="project-name"], [data-testid*="project-name" i], [data-testid*="project-title" i]')) score += 80;
          if (el.closest?.('[data-testid*="breadcrumb" i], [aria-label*="breadcrumb" i]')) score += 30;
          if (/extension/i.test(text)) score += 4;
          candidates.push({ text, score });
        }
      } catch { /* ignored */ }
    }
    candidates.sort((a, b) => (b.score - a.score) || (b.text.length - a.text.length));
    return candidates[0]?.text || '';
  }

  function projectNameFromDocumentTitle(chatTitle) {
    const raw = cleanTitleText(document.title || '');
    if (!raw) return '';
    const parts = raw.split(/\s+[-–—|]\s+/).map(candidateText).filter(Boolean);
    if (parts.length < 2) return '';
    const chatLow = norm(chatTitle).toLowerCase();
    const candidates = parts.filter((p) => p.toLowerCase() !== chatLow && !/^chatgpt$/i.test(p));
    if (!candidates.length) return '';
    return candidates.find((p) => /project|extension/i.test(p)) || candidates[0] || '';
  }

  function getExportIdentity() {
    const projectBaseFromUrl = projectBasePath();
    const projectBaseFromActive = findProjectBaseFromActiveLinks();
    const projectBase = projectBaseFromUrl || projectBaseFromActive;

    const linkChatTitle = findChatTitleFromLinks();
    const documentChatTitle = findChatTitleFromDocument();
    const parsedLinkIdentity = parseChatProjectLabel(linkChatTitle);
    const parsedDocumentIdentity = parseChatProjectLabel(documentChatTitle);
    const parsedIdentity = (parsedLinkIdentity.chat || parsedLinkIdentity.project)
      ? parsedLinkIdentity
      : parsedDocumentIdentity;

    let chatTitle = candidateText(parsedIdentity.chat || linkChatTitle || documentChatTitle) || 'ChatGPT Export';

    const linkProjectName = findProjectNameFromLinks(projectBase);
    const headerProjectName = findProjectNameFromHeader();
    const docProjectName = projectNameFromDocumentTitle(chatTitle);
    let projectName = candidateText(parsedIdentity.project || linkProjectName || headerProjectName || docProjectName);

    // ChatGPT can expose document.title as "<project> - <chat>" while the
    // actual conversation title is only "<chat>". Never duplicate the project
    // name in the exported chat title.
    chatTitle = stripProjectPrefixFromChatTitle(chatTitle, projectName);

    const inProject = Boolean(projectName || projectBase);
    const displayTitle = inProject && projectName
      ? `Project - ${projectName} - ${chatTitle}`
      : chatTitle;

    log(`identity candidates projectBaseUrl=${projectBaseFromUrl || 'n/a'} projectBaseActive=${projectBaseFromActive || 'n/a'} parsedProject=${parsedIdentity.project || 'n/a'} parsedChat=${parsedIdentity.chat || 'n/a'} projectLink=${linkProjectName || 'n/a'} projectHeader=${headerProjectName || 'n/a'} projectDoc=${docProjectName || 'n/a'} chatLink=${linkChatTitle || 'n/a'} chatDoc=${documentChatTitle || 'n/a'}`);
    return { inProject, projectName, chatTitle, displayTitle };
  }

  function getTitle() {
    return getExportIdentity().displayTitle;
  }

  function safeFilenameBase(value) {
    return norm(value)
      .replace(/[\\/:*?"<>|]+/g, '_')
      .replace(/[\u0000-\u001f\u007f]+/g, '')
      .replace(/\s+/g, ' ')
      .replace(/\.+$/g, '')
      .slice(0, 170)
      .trim() || 'ChatGPT Export';
  }

  function makeFilename(identityOrTitle) {
    const stamp = new Date().toISOString().replace(/[:T]/g, '-').replace(/\.\d+Z$/, '');
    const identity = typeof identityOrTitle === 'object' && identityOrTitle
      ? identityOrTitle
      : { displayTitle: String(identityOrTitle || 'ChatGPT Export') };
    const safe = safeFilenameBase(identity.displayTitle || identity.chatTitle || 'ChatGPT Export');
    return `${safe}__export_${stamp}.md`;
  }

  function buildMarkdown(title, messages) {
    const stats = countExportMessages(messages);
    const headerLines = [
      `# ${title}`,
      '',
      `Export date: ${humanLocalDateTime()}`,
      `Source: ${location.href}`,
      '',
      `Total messages: ${messages.length}`,
      `User messages: ${stats.user}`,
      `Agent messages: ${stats.agent}`
    ];
    if (stats.tool > 0) headerLines.push(`Tool messages: ${stats.tool}`);
    if (stats.other > 0) headerLines.push(`Other messages: ${stats.other}`);

    const filesToDownload = downloadRefsFromMessages(messages);
    headerLines.push(`Files to download: ${filesToDownload.length}`);
    filesToDownload.forEach((entry) => {
      const name = cleanUploadedFilename(entry?.name || '');
      if (name) headerLines.push(`   - ${name}`);
    });

    const modelTransitions = modelUsageTransitions(messages);
    if (modelTransitions.length === 1) {
      const entry = modelTransitions[0];
      headerLines.push('', `Model used: ${entry.label} (mess ${entry.messageNumber})`);
    } else if (modelTransitions.length > 1) {
      headerLines.push('', 'Models used:');
      modelTransitions.forEach((entry) => headerLines.push(`- ${entry.label} (mess ${entry.messageNumber})`));
    }

    return [...headerLines, '', '---', '', ...messages.flatMap((m, i) => [`## ${i + 1}. ${m.role}`, '', m.text, '', '---', ''])].join('\n').replace(/\n{4,}/g, '\n\n\n').trim() + '\n';
  }

  function downloadRefsFromMessages(messages) {
    const map = new Map();
    (Array.isArray(messages) ? messages : []).forEach((m, messageIndex) => {
      (Array.isArray(m?.downloads) ? m.downloads : []).forEach((entry) => {
        const name = cleanUploadedFilename(entry?.name || '');
        if (!name) return;
        const key = `${name.toLowerCase()}|${String(entry?.url || '')}`;
        if (!map.has(key)) {
          map.set(key, {
            name,
            url: String(entry?.url || ''),
            sandboxPath: String(entry?.sandboxPath || ''),
            fileId: String(entry?.fileId || ''),
            conversationId: String(entry?.conversationId || ''),
            projectId: String(entry?.projectId || ''),
            messageId: String(entry?.messageId || ''),
            messageIndex: messageIndex + 1
          });
        }
      });
    });
    return Array.from(map.values());
  }

  function attachmentRefsFromMessages(messages) {
    const map = new Map();
    (Array.isArray(messages) ? messages : []).forEach((m, messageIndex) => {
      (Array.isArray(m?.uploads) ? m.uploads : []).forEach((entry) => {
        const name = cleanUploadedFilename(entry?.name || '');
        if (!name) return;
        const url = normalizeAttachmentUrl(entry?.url || '');
        const key = `${name.toLowerCase()}|${url}`;
        if (!map.has(key)) {
          map.set(key, {
            name,
            url,
            messageIndex: messageIndex + 1
          });
        }
      });
    });
    return Array.from(map.values());
  }

  function markdownFilenameToZipFilename(markdownFilename) {
    const name = String(markdownFilename || 'chat.md');
    return /\.md$/i.test(name) ? name.replace(/\.md$/i, '.zip') : `${name}.zip`;
  }

  async function buildFullChatZip(markdownFilename, markdown, messages, started) {
    const attachmentRoot = attachmentRootFromMarkdownFilename(markdownFilename);
    const files = [
      { name: `${attachmentRoot}/${markdownFilename}`, content: markdown },
      { name: `${attachmentRoot}/Upload/`, content: new Uint8Array(0) },
      { name: `${attachmentRoot}/Download/`, content: new Uint8Array(0) }
    ];
    const attachments = attachmentRefsFromMessages(messages);
    const downloadRefs = downloadRefsFromMessages(messages);
    const usedPaths = new Map();
    const usedDownloadPaths = new Map();
    let downloaded = 0;
    let failed = 0;
    let offeredDownloaded = 0;
    let offeredFailed = 0;

    log(`full chat attachments found=${attachments.length} filesToDownload=${downloadRefs.length} exportUploadedFiles=${state.exportUploadedFiles} exportDownloadedFiles=${state.exportDownloadedFiles}`);
    if (!state.exportUploadedFiles && attachments.length) log('full chat uploaded-file copy disabled by user');
    if (!state.exportDownloadedFiles && downloadRefs.length) log('full chat downloaded-file copy disabled by user');

    for (let i = 0; state.exportUploadedFiles && i < attachments.length; i += 1) {
      guard(started);
      const attachment = attachments[i];
      const fileName = safeZipAttachmentName(attachment.name);
      const zipPath = uniqueZipAttachmentPath(`${attachmentRoot}/Upload/${fileName}`, usedPaths);

      if (!attachment.url) {
        failed += 1;
        log(`full chat attachment skip ${i + 1}/${attachments.length} no-download-url ${attachment.name}`);
        continue;
      }

      try {
        setStatus(`Attachment ${i + 1}/${attachments.length}: ${attachment.name}`);
        log(`full chat attachment fetch ${i + 1}/${attachments.length} ${attachment.name} ${attachment.url}`);
        const result = await fetchUploadedFileBytes(attachment.url, attachment);
        files.push({ name: zipPath, content: result.bytes });
        downloaded += 1;
        log(`full chat attachment added ${zipPath} bytes=${result.bytes.length}`);
      } catch (error) {
        failed += 1;
        log(`full chat attachment error ${attachment.name} ${error?.message || error}`);
      }
    }

    for (let i = 0; state.exportDownloadedFiles && i < downloadRefs.length; i += 1) {
      guard(started);
      const entry = downloadRefs[i];
      const fileName = safeZipAttachmentName(entry.name);
      const zipPath = uniqueZipAttachmentPath(`${attachmentRoot}/Download/${fileName}`, usedDownloadPaths);

      if (!entry.url) {
        offeredFailed += 1;
        log(`full chat download skip ${i + 1}/${downloadRefs.length} no-download-url ${entry.name}`);
        continue;
      }

      try {
        setStatus(`Download ${i + 1}/${downloadRefs.length}: ${entry.name}`);
        log(`full chat download fetch ${i + 1}/${downloadRefs.length} ${entry.name} ${entry.url}`);
        const result = validateDownloadedFilePayload(
          entry.name,
          await fetchDownloadFileBytes(entry.url, entry)
        );
        files.push({ name: zipPath, content: result.bytes });
        offeredDownloaded += 1;
        log(`full chat download added ${zipPath} bytes=${result.bytes.length}`);
      } catch (error) {
        offeredFailed += 1;
        log(`full chat download error ${entry.name} ${error?.message || error}`);
      }
    }

    const zipBytes = makeStoredZip(files);
    const zipFilename = markdownFilenameToZipFilename(markdownFilename);
    log(`full chat zip files=${files.length} uploads=${downloaded}/${attachments.length} uploadFailed=${failed} downloads=${offeredDownloaded}/${downloadRefs.length} downloadFailed=${offeredFailed} bytes=${zipBytes.length}`);

    return {
      zipFilename,
      zipBytes,
      attachmentsFound: attachments.length,
      attachmentsDownloaded: downloaded,
      attachmentsFailed: failed,
      downloadsFound: downloadRefs.length,
      downloadsDownloaded: offeredDownloaded,
      downloadsFailed: offeredFailed
    };
  }

  function countExportMessages(messages) {
    return (messages || []).reduce((acc, m) => {
      const role = String(m?.role || '').toLowerCase();
      if (role === 'user') acc.user += 1;
      else if (role === 'assistant' || role === 'agent') acc.agent += 1;
      else if (role === 'tool') acc.tool += 1;
      else acc.other += 1;
      return acc;
    }, { user: 0, agent: 0, tool: 0, other: 0 });
  }

  function reloadExt() {
    try {
      saveCurrentPosition();
      saveCurrentSize();
      const restore = { mode: logicalUiMode(), visible: true };
      chrome.storage.local.set({
        'cgx.refreshAfterReload': true,
        [UI_RESTORE_ONCE_KEY]: restore,
        [STORAGE_KEY]: state
      }, () => chrome.runtime.sendMessage({ type: 'CGX_RELOAD_EXTENSION' }));
      setStatus('Reloading…');
    } catch (error) { setStatus(`Reload failed: ${error.message}`); }
  }


  function installGeometry() {
    UI.installGeometry(widget, {
      mode: logicalUiMode, clampSize: clampWidgetSize, applyResizeBox, applyPosition,
      saveCurrentPosition, saveCurrentSize, saveState,
      suppressClick: () => { suppressClickUntil = now() + 180; },
      setSplit: (value) => { state.developerSplit = value; }
    });
  }

  async function iconToggle() {
    if (runtime.exporting && (state.projectFullUi || state.allFullUi || runtime.liveBatch)) {
      revealLiveExport();
      return;
    }
    if (state.visible) {
      saveCurrentPosition();
      saveCurrentSize();
      state.visible = false;
      await saveState();
      render();
      return;
    }
    UI.openRemembered(state, tabVisibility()?.mode);
    render();
    applyStoredOrDefaultPosition();
    await saveState();
  }

  async function showWidget() {
    UI.openRemembered(state, tabVisibility()?.mode);
    render();
    applyStoredOrDefaultPosition();
    await saveState();
  }

  function afterInit(task, sendResponse) {
    const ready = initPromise || Promise.resolve();
    ready
      .then(task)
      .then((payload) => sendResponse(payload))
      .catch((error) => {
        console.error('[ChatGPT Export] icon action failed:', error);
        sendResponse({ ok: false, error: String(error?.message || error), version: VERSION });
      });
  }

  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (!message || typeof message !== 'object') return false;
      if (message.type === 'CGX_ICON_TOGGLE') {
        afterInit(async () => {
          await iconToggle();
          return { ok: true, visible: state.visible, mode: state.mode, version: VERSION };
        }, sendResponse);
        return true;
      }
      if (message.type === 'CGX_ICON_SHOW') {
        afterInit(async () => {
          await showWidget();
          return { ok: true, visible: true, mode: state.mode, version: VERSION };
        }, sendResponse);
        return true;
      }
      if (message.type === 'CGX_ALL_CHAT_EXPORT_PROGRESS') {
        afterInit(async () => applyLiveAllChatProgress(message), sendResponse);
        return true;
      }
      if (message.type === 'CGX_ALL_CHAT_EXPORT_COMPLETE') {
        afterInit(async () => finalizeLiveAllChatExport(message), sendResponse);
        return true;
      }
      if (message.type === 'CGX_PROJECT_EXPORT_PROGRESS') {
        afterInit(async () => applyLiveProjectProgress(message), sendResponse);
        return true;
      }
      if (message.type === 'CGX_PROJECT_EXPORT_COMPLETE') {
        afterInit(async () => finalizeLiveProjectExport(message), sendResponse);
        return true;
      }
      if (message.type === 'CGX_EXPORT_CHAT_DATA_FOR_PROJECT') {
        afterInit(async () => exportChatDataForProject(message), sendResponse);
        return true;
      }
      return false;
    });
  }

  async function init() {
    await loadState();
    const tabUi = tabVisibility();
    let live = null;
    try { live = (await runtimeMessage({ type: 'CGX_GET_LIVE_EXPORT_UI' }))?.live || null; }
    catch { /* progress messages can also restore the UI */ }
    const restoreData = await storageGet([UI_RESTORE_ONCE_KEY]);
    const restore = restoreData?.[UI_RESTORE_ONCE_KEY] || null;
    if (restore) {
      try { chrome.storage.local.remove([UI_RESTORE_ONCE_KEY]); } catch { /* best effort */ }
      applyLogicalUiMode(restore.mode || 'mini');
      state.visible = true;
    } else {
      state.visible = UI ? UI.shouldRestoreVisibility(state.alwaysVisible, tabUi?.visible, Boolean(live)) : Boolean(live || (state.alwaysVisible && tabUi?.visible));
      if (tabUi?.mode) applyLogicalUiMode(tabUi.mode);
    }
    if (live) {
      state.visible = true;
      runtime.exporting = true;
      runtime.liveBatch = true;
      runtime.stop = Boolean(live.cancelled);
      runtime.metrics.projectName = live.projectName || 'ALL Chats';
      runtime.metrics.projectChatsDiscovered = Number(live.total || 0);
      runtime.metrics.projectChatsCompleted = Number(live.completed || 0);
      runtime.metrics.projectChatsFailed = Number(live.failed || 0);
      runtime.status = live.cancelled ? 'Stopping…' : live.status;
      (live.logLines || []).forEach((line) => log(`worker ${line}`));
    }
    const old = document.getElementById(WIDGET_ID);
    if (old) old.remove();
    widget = document.createElement('div');
    widget.id = WIDGET_ID;
    widget.setAttribute('data-noxoz-ui', '');
    document.documentElement.appendChild(widget);
    if (!['button', 'mini', 'maxi'].includes(state.mode)) applyLogicalUiMode('mini');
    render();
    if (state.visible) {
      applyModeSize();
      applyStoredOrDefaultPosition();
    }
    installGeometry();
    await saveState();
  }

  initPromise = init();
  initPromise.catch((error) => console.error('[ChatGPT Export] init failed:', error));
}());
