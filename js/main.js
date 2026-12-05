// Газила 03 (360×360) — Standardized Web Launcher, Mods Manager & PC Controls
(function () {
  const APP = {
    engineName: 'Gazila 03 Web Engine',
    gameTitle: 'Газила 03',
    dbName: 'Gazila03WebDB',
    cacheKey: 'original_gazila03_jar',
    fpsStorageKey: 'gaz03_target_fps',
    hudStorageKey: 'gaz03_fps_hud',
    rmsPrefix: 'gaz03_rms_',
    jarName: '360x640-gazila-03.jar',
    classCount: 15,
    midiTotal: 8,
    midiRange: 's0–s7.mid',
    gameScript: 'js/game/gazila03.js',
    registryVar: 'GAZILA03_MOD_REGISTRY',
    verifyFn: 'verifyGazila03Key',
    bridgeVar: 'Gazila03Bridge',
    installModHooks: true,
    checkGameClasses: () => !!(window.Gazila03Bridge && window.GMidlet && window.k && window.c && window.g && window.n),
    resetConfirm: 'Удалить сохранения Газилы 03?'
  };

  const STORE_NAME = 'jarCache';

  const appShell = document.querySelector('.app-shell');
  const canvas = document.getElementById('game-canvas');
  const stageWrap = document.getElementById('stage-wrap');
  const bootOverlay = document.getElementById('boot-overlay');
  const termLog = document.getElementById('terminal-log');
  const termBadge = document.getElementById('term-badge');
  const jarGate = document.getElementById('jar-gate');
  const dropZone = document.getElementById('drop-zone');
  const gateHead = document.getElementById('gate-head');
  const gateDesc = document.getElementById('gate-desc');
  const fileInput = document.getElementById('jar-file-input');
  const btnGateClearJar = document.getElementById('btn-gate-clear-jar');
  const chkRemember = document.getElementById('chk-remember-key');
  const btnPlay = document.getElementById('btn-play');
  const errorBox = document.getElementById('error-box');
  const statusEl = document.getElementById('status-text');
  const keyBadge = document.getElementById('key-badge');

  const modsPanel = document.getElementById('mods-panel') || document.getElementById('mods-window');
  const modsListEl = document.getElementById('mods-list');
  const modsCountBadge = document.getElementById('mods-count-badge');
  const modZipInput = document.getElementById('mod-zip-input');
  const modDirInput = document.getElementById('mod-dir-input');

  const drawer = document.getElementById('reserve-drawer');
  const drawerBackdrop = document.getElementById('drawer-backdrop');
  const btnDrawerToggle = document.getElementById('btn-drawer-toggle');
  const btnDrawerClose = document.getElementById('btn-drawer-close');
  const btnQuickMute = document.getElementById('btn-quick-mute');
  const btnQuickFs = document.getElementById('btn-quick-fs');
  const btnMute = document.getElementById('btn-mute');
  const volSlider = document.getElementById('vol-slider');
  const speedSelect = document.getElementById('speed-select');
  const fpsLaunchRow = document.getElementById('fps-launch-row');
  const launchFpsSelect = document.getElementById('launch-fps-select');
  const drawerFpsSelect = document.getElementById('fps-select');
  const launchFpsLockNote = document.getElementById('launch-fps-lock-note');
  const drawerFpsLockNote = document.getElementById('drawer-fps-lock-note');
  const chkLaunchFpsHud = document.getElementById('chk-launch-fps-hud');
  const chkDrawerFpsHud = document.getElementById('chk-fps-hud');
  const fpsBadge = document.getElementById('fps-badge');
  const stageFpsPill = document.getElementById('stage-fps-pill');
  const btnFullscreen = document.getElementById('btn-fullscreen');
  const btnKeypad = document.getElementById('btn-keypad');
  const keypadEl = document.getElementById('virtual-keypad');
  const btnReturnLauncher = document.getElementById('btn-return-launcher');
  const btnReloadJar = document.getElementById('btn-reload-jar');
  const btnResetSaves = document.getElementById('btn-reset-saves');
  const telemetryBox = document.getElementById('telemetry-box');

  let isMuted = false;
  let gameStarted = false;
  let drawerOpen = false;
  let buildCheckPassed = false;
  let verifiedJar = null; // { extracted, keyInfo, filename }

  function getBridge() {
    return window[APP.bridgeVar];
  }

  J2ME.Scheduler.attachCanvas(canvas);
  window.onGameError = (err) => {
    const msg = 'Ошибка: ' + (err && err.message ? err.message : String(err));
    statusEl.textContent = msg;
    errorBox.hidden = false;
    errorBox.textContent = msg;
    logTerm('FAIL', msg, 't-fail');
  };
  window.onGameExit = () => {
    statusEl.textContent = 'Игра завершена. Обновите страницу для повторного запуска.';
    bootOverlay.classList.remove('hidden');
    if (appShell) appShell.classList.remove('in-game');
    logTerm('INFO', 'MIDlet.notifyDestroyed() — игровой цикл остановлен.', 't-info');
  };

  function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

  function logTerm(tag, text, cls) {
    const row = document.createElement('div');
    row.className = 't-line';
    const spTag = document.createElement('span');
    spTag.className = 't-tag ' + (cls || 't-info');
    spTag.textContent = '[' + tag + ']';
    const spTxt = document.createElement('span');
    spTxt.textContent = text;
    row.appendChild(spTag);
    row.appendChild(spTxt);
    termLog.appendChild(row);
    termLog.scrollTop = termLog.scrollHeight;
  }

  function isOptimizationEnabled() {
    if (!window.GazilaMods) return false;
    const m = window.GazilaMods.getMods().find((x) => x.id === 'optimization');
    return !!(m && m.enabled);
  }

  function syncFpsAvailability() {
    const optOn = isOptimizationEnabled();
    if (fpsLaunchRow) fpsLaunchRow.classList.toggle('fps-locked', !optOn);
    if (launchFpsSelect) launchFpsSelect.disabled = !optOn;
    if (drawerFpsSelect) drawerFpsSelect.disabled = !optOn;
    if (launchFpsLockNote) launchFpsLockNote.hidden = optOn;
    if (drawerFpsLockNote) drawerFpsLockNote.hidden = optOn;

    if (!optOn) {
      J2ME.Scheduler.setTargetFps(18);
      if (launchFpsSelect) launchFpsSelect.value = '18';
      if (drawerFpsSelect) drawerFpsSelect.value = '18';
    } else {
      const saved = localStorage.getItem(APP.fpsStorageKey);
      const target = saved !== null ? Number(saved) : 60;
      J2ME.Scheduler.setTargetFps(target);
      if (launchFpsSelect) launchFpsSelect.value = String(target);
      if (drawerFpsSelect) drawerFpsSelect.value = String(target);
    }
  }

  function updatePlayButton() {
    syncFpsAvailability();
    const activeMods = window.GazilaMods ? window.GazilaMods.getActiveCount() : 0;
    modsCountBadge.textContent = `${activeMods} АКТИВНО`;
    modsCountBadge.className = activeMods > 0 ? 'term-badge ok' : 'term-badge';

    if (!buildCheckPassed) {
      btnPlay.disabled = true;
      btnPlay.textContent = '⛔ ОШИБКА ЦЕЛОСТНОСТИ СБОРКИ';
      return;
    }
    if (!verifiedJar) {
      btnPlay.disabled = true;
      btnPlay.textContent = '🔒 СНАЧАЛА ЗАГРУЗИТЕ .JAR-КЛЮЧ';
      return;
    }
    btnPlay.disabled = false;
    btnPlay.textContent = activeMods > 0 ? `▶ ИГРАТЬ (МОДОВ: ${activeMods})` : '▶ ИГРАТЬ';
  }

  // ---- Render Mods Manager Panel ----
  function renderModsList() {
    const list = window.GazilaMods ? window.GazilaMods.getMods() : [];
    modsListEl.innerHTML = '';
    if (list.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'mods-empty';
      empty.textContent = 'Моды в папке mods/ не найдены. Добавьте .zip или папку мода.';
      modsListEl.appendChild(empty);
      updatePlayButton();
      return;
    }

    for (let i = 0; i < list.length; i++) {
      const mod = list[i];
      const card = document.createElement('div');
      card.className = 'mod-card' + (mod.enabled ? ' enabled' : '');

      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.className = 'mod-check';
      chk.checked = !!mod.enabled;
      chk.addEventListener('change', () => {
        window.GazilaMods.toggleMod(mod.id, chk.checked);
        logTerm('MOD ', `${chk.checked ? 'Включён' : 'Отключён'} мод «${mod.name}»`, chk.checked ? 't-ok' : 't-dim');
        renderModsList();
      });

      const info = document.createElement('div');
      info.className = 'mod-info';

      const top = document.createElement('div');
      top.className = 'mod-top';
      const nameEl = document.createElement('span');
      nameEl.className = 'mod-name';
      nameEl.textContent = mod.name;
      const verEl = document.createElement('span');
      verEl.className = 'mod-ver';
      verEl.textContent = 'v' + mod.version;
      top.appendChild(nameEl);
      top.appendChild(verEl);
      for (const tg of (mod.tags || [])) {
        const b = document.createElement('span');
        b.className = 'mod-tag';
        b.textContent = tg;
        top.appendChild(b);
      }

      const desc = document.createElement('div');
      desc.className = 'mod-desc';
      desc.textContent = mod.description || 'Без описания';

      const meta = document.createElement('div');
      meta.className = 'mod-meta';
      meta.textContent = `${mod.author} · ${mod.source}`;

      info.appendChild(top);
      info.appendChild(desc);
      info.appendChild(meta);

      const ord = document.createElement('div');
      ord.className = 'mod-order';
      const btnUp = document.createElement('button');
      btnUp.textContent = '▲';
      btnUp.title = 'Выше в очереди загрузки';
      btnUp.disabled = (i === 0);
      btnUp.addEventListener('click', () => { window.GazilaMods.moveMod(mod.id, -1); renderModsList(); });
      const btnDn = document.createElement('button');
      btnDn.textContent = '▼';
      btnDn.title = 'Ниже в очереди загрузки (перекрывает верхние)';
      btnDn.disabled = (i === list.length - 1);
      btnDn.addEventListener('click', () => { window.GazilaMods.moveMod(mod.id, 1); renderModsList(); });
      ord.appendChild(btnUp);
      ord.appendChild(btnDn);

      card.appendChild(chk);
      card.appendChild(info);
      card.appendChild(ord);
      modsListEl.appendChild(card);
    }
    updatePlayButton();
  }

  // ---- Step 1: Boot File & Module Integrity Terminal ----
  async function runBootTerminal() {
    const isHttp = location.protocol === 'http:' || location.protocol === 'https:';
    logTerm('BOOT', `${APP.engineName} (JVM Core + Mod Layering)`, 't-info');
    logTerm('SCAN', `Режим проверки: ${isHttp ? 'HTTP HEAD + модули' : 'локальный DOM/модули (file://)'}`, 't-dim');
    await sleep(70);

    const buildFiles = [
      { path: 'index.html',           check: () => !!document.getElementById('game-canvas') },
      { path: 'css/style.css',        check: () => Array.from(document.styleSheets).some((s) => (s.href || '').includes('css/style.css')) },
      { path: 'js/j2me/zip.js',       check: () => !!(window.JarReader && window.JarReader.extract && window.JarReader[APP.verifyFn]) },
      { path: 'js/j2me/midi.js',      check: () => !!(window.MidiSynth && window.MidiSynth.parseMidi && window.MidiSynth.MidiTrackPlayer) },
      { path: 'js/j2me/runtime.js',   check: () => !!(window.J2ME && window.J2ME.DirectUtils && window.J2ME.VFS && window.J2ME.RecordStore) },
      { path: 'js/j2me/modloader.js', check: () => !!(window.GazilaMods && window.GazilaMods.discoverMods) },
      { path: 'mods/mods.js',         check: () => Array.isArray(window[APP.registryVar]) },
      { path: APP.gameScript,         check: APP.checkGameClasses },
      { path: 'js/main.js',           check: () => true }
    ];

    const missing = [];
    for (const item of buildFiles) {
      let ok = false;
      let detail = '';
      try {
        const modOk = !!item.check();
        if (isHttp) {
          const resp = await fetch(item.path, { method: 'HEAD', cache: 'no-store' });
          const len = resp.headers.get('content-length');
          ok = resp.ok && modOk;
          detail = resp.ok ? (len ? `${Math.max(1, Math.round(Number(len) / 1024))} KB` : 'HTTP 200') : `HTTP ${resp.status}`;
        } else {
          ok = modOk;
          detail = modOk ? 'загружен' : 'не найден';
        }
      } catch (e) {
        ok = false;
        detail = e.message || 'ошибка чтения';
      }

      if (ok) {
        logTerm(' OK ', `${item.path.padEnd(22, ' ')} (${detail})`, 't-ok');
      } else {
        logTerm('FAIL', `${item.path.padEnd(22, ' ')} — ОТСУТСТВУЕТ (${detail})`, 't-fail');
        missing.push(item.path);
      }
      await sleep(45);
    }

    const caps = [
      ['Canvas 2D + DirectGraphics', () => !!(canvas.getContext('2d') && window.J2ME && J2ME.DirectUtils)],
      ['Web Audio MIDI + IndexedDB', () => !!(window.AudioContext || window.webkitAudioContext)]
    ];
    for (const [label, fn] of caps) {
      const ok = !!fn();
      logTerm(ok ? ' OK ' : 'WARN', `${label}: ${ok ? 'готов' : 'ограничен'}`, ok ? 't-ok' : 't-warn');
      await sleep(35);
    }

    if (missing.length > 0) {
      termBadge.textContent = 'FAIL';
      termBadge.className = 'term-badge fail';
      logTerm('HALT', `Проверка не пройдена! Отсутствуют файлы: ${missing.join(', ')}`, 't-fail');
      statusEl.textContent = 'Ошибка целостности сборки: ' + missing.join(', ');
      updatePlayButton();
      return false;
    }

    buildCheckPassed = true;
    termBadge.textContent = 'BUILD OK';
    termBadge.className = 'term-badge ok';
    logTerm('PASS', 'Все 9 файлов сборки проверены. Защищённые ассеты игры отсутствуют.', 't-ok');

    // Discover mods in mods/
    await window.GazilaMods.discoverMods(logTerm);
    renderModsList();

    logTerm('AUTH', `Ожидание оригинального ключа ${APP.jarName}...`, 't-warn');
    statusEl.textContent = `Сборка проверена [OK] · Загрузите ${APP.jarName} и нажмите «ИГРАТЬ»`;
    jarGate.hidden = false;
    termLog.scrollTop = termLog.scrollHeight;
    updatePlayButton();
    return true;
  }

  // ---- IndexedDB Key Cache ----
  function openDB() {
    return new Promise((res, rej) => {
      const req = indexedDB.open(APP.dbName, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE_NAME);
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
  }
  async function saveJar(buf, filename) {
    try { const db = await openDB(); db.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME).put({ buf, filename }, APP.cacheKey); } catch (e) {}
  }
  async function loadJar() {
    try {
      const db = await openDB();
      return await new Promise((r) => { const q = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(APP.cacheKey); q.onsuccess = () => r(q.result || null); q.onerror = () => r(null); });
    } catch (e) { return null; }
  }
  async function clearJar() {
    try { const db = await openDB(); db.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME).delete(APP.cacheKey); } catch (e) {}
  }

  // ---- Step 2: Accept & Verify Original JAR (DOES NOT auto-start game — unlocks Play button!) ----
  async function acceptJarBuffer(buf, filename, allowCache) {
    if (!buildCheckPassed) return;
    try {
      errorBox.hidden = true;
      logTerm('KEY ', `Проверка архива ${filename} (${(buf.byteLength / 1024).toFixed(1)} KB)...`, 't-info');
      statusEl.textContent = `Проверка .jar-ключа (${filename})...`;

      const extracted = await window.JarReader.extract(buf);
      const keyInfo = window.JarReader[APP.verifyFn](extracted);

      if (allowCache && chkRemember.checked) {
        await saveJar(buf, filename);
        logTerm('SAVE', 'Ключ кэширован локально в IndexedDB.', 't-dim');
      }

      verifiedJar = { extracted, keyInfo, filename };

      dropZone.classList.add('key-ready');
      gateHead.textContent = `✅ КЛЮЧ ПРИНЯТ: ${keyInfo.midletName} (${keyInfo.shortKey})`;
      gateDesc.innerHTML = `Оригинальный файл <strong>${filename}</strong> подтверждён: классы ${APP.classCount}/${APP.classCount}, <code>/lng</code>, <code>d0–d3</code>, <code>l0–l8</code>, MIDI (${keyInfo.midiCount}/${APP.midiTotal}).<br>Выберите нужные моды справа и нажмите <strong>«ИГРАТЬ»</strong>.`;
      btnGateClearJar.hidden = false;

      keyBadge.hidden = false;
      keyBadge.textContent = `🔑 JAR: ${keyInfo.shortKey}`;
      logTerm(' OK ', `Ключ подтверждён: ${keyInfo.shortKey} (MIDI: ${keyInfo.midiCount}/${APP.midiTotal})`, 't-ok');
      logTerm('WAIT', 'Готово к запуску. Настройте моды справа и нажмите «ИГРАТЬ».', 't-ok');
      requestAnimationFrame(() => { termLog.scrollTop = termLog.scrollHeight; });
      statusEl.textContent = `Ключ принят (${keyInfo.shortKey}) · Настройте моды и нажмите «ИГРАТЬ»`;
      updatePlayButton();
    } catch (err) {
      console.error(err);
      verifiedJar = null;
      dropZone.classList.remove('key-ready');
      btnGateClearJar.hidden = true;
      const msg = err && err.message ? err.message : String(err);
      logTerm('FAIL', msg, 't-fail');
      errorBox.hidden = false;
      errorBox.textContent = msg;
      statusEl.textContent = 'Ключ отклонён: ' + msg;
      updatePlayButton();
    }
  }

  // ---- Step 3: Manual Launch on Click "▶ ИГРАТЬ" (Applies Active Mods on Top of JAR!) ----
  async function launchGame() {
    if (!buildCheckPassed || !verifiedJar || gameStarted) return;
    try {
      btnPlay.disabled = true;
      btnPlay.textContent = '⏳ ЗАГРУЗКА РЕСУРСОВ И МОДОВ...';
      errorBox.hidden = true;
      window.MidiSynth.ensureContext();

      // Normalize original JAR files to lowercase keys for layered mod overrides
      const baseFiles = new Map();
      for (const [k, v] of verifiedJar.extracted.files.entries()) {
        baseFiles.set(J2ME.VFS.normalize(k), v);
      }

      // Layer active mods from mods/ on top of base JAR
      const modRes = await window.GazilaMods.applyActiveMods(baseFiles, logTerm);

      J2ME.Scheduler.stopAll();
      logTerm('LOAD', 'Декодирование PNG-текстур d0–d3 и MIDI-треков...', 't-info');
      await J2ME.VFS.loadFromMap(modRes.mergedFiles, (pngCount) => {
        logTerm(' OK ', `Декодировано ${pngCount} PNG-спрайтов и ${J2ME.VFS.midiCache.size} MIDI.`, 't-ok');
      });

      // Apply single-sprite PNG overrides from mods
      let spriteCount = 0;
      for (const sp of modRes.pendingSprites) {
        if (await J2ME.VFS.setSpriteOverride(sp.key, sp.bytes)) spriteCount++;
      }
      if (spriteCount > 0) {
        logTerm('MOD ', `Подменено отдельных PNG-спрайтов: ${spriteCount}`, 't-ok');
      }

      if (APP.installModHooks && typeof window.GazilaMods.installEngineHooks === 'function') {
        window.GazilaMods.installEngineHooks();
      }

      gameStarted = true;
      logTerm('RUN ', `Старт GMidlet (активных модов: ${modRes.activeCount})...`, 't-ok');
      await sleep(180);

      bootOverlay.classList.add('hidden');
      if (appShell) appShell.classList.add('in-game');
      const modSuffix = modRes.activeCount > 0 ? ` · Модов: ${modRes.activeCount}` : '';
      statusEl.textContent = `${verifiedJar.keyInfo.midletName}${modSuffix} · WASD/Стрелки: руль/газ · Enter/Space: OK · Esc: пауза`;
      syncFpsAvailability();
      updateFpsCounterVisibility();
      getBridge().startApp();
    } catch (err) {
      console.error(err);
      gameStarted = false;
      const msg = err && err.message ? err.message : String(err);
      logTerm('FAIL', 'Ошибка запуска: ' + msg, 't-fail');
      errorBox.hidden = false;
      errorBox.textContent = msg;
      updatePlayButton();
    }
  }

  btnPlay.addEventListener('click', launchGame);

  btnGateClearJar.addEventListener('click', async () => {
    await clearJar();
    verifiedJar = null;
    dropZone.classList.remove('key-ready');
    gateHead.textContent = '🔑 ТРЕБУЕТСЯ ОРИГИНАЛЬНЫЙ .JAR-КЛЮЧ';
    gateDesc.innerHTML = `Сборка не содержит защищённых авторским правом ассетов игры.<br>Перетащите оригинальный <strong>${APP.jarName}</strong> сюда — ресурсы (<code>/lng</code>, <code>d0–d3</code>, <code>l0–l8</code>, <code>${APP.midiRange}</code>) распакуются локально в памяти браузера.`;
    btnGateClearJar.hidden = true;
    keyBadge.hidden = true;
    logTerm('KEY ', 'Сохранённый .jar-ключ сброшен.', 't-warn');
    updatePlayButton();
  });

  // JAR Drag & Drop + File Picker
  dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('dragover'); });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
  dropZone.addEventListener('drop', async (e) => {
    e.preventDefault(); dropZone.classList.remove('dragover');
    const f = e.dataTransfer.files[0];
    if (f) acceptJarBuffer(await f.arrayBuffer(), f.name, true);
  });
  fileInput.addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (f) acceptJarBuffer(await f.arrayBuffer(), f.name, true);
    fileInput.value = '';
  });

  // Mods Drag & Drop + File/Folder Picker
  modsPanel.addEventListener('dragover', (e) => { e.preventDefault(); modsPanel.classList.add('dragover'); });
  modsPanel.addEventListener('dragleave', () => modsPanel.classList.remove('dragover'));
  modsPanel.addEventListener('drop', async (e) => {
    e.preventDefault(); modsPanel.classList.remove('dragover');
    try {
      const added = await window.GazilaMods.addModsFromFileList(e.dataTransfer.files);
      for (const m of added) logTerm('MOD ', `Добавлен мод «${m.name}» (${m.source})`, 't-ok');
      renderModsList();
    } catch (err) {
      logTerm('FAIL', 'Ошибка загрузки мода: ' + (err.message || err), 't-fail');
    }
  });
  modZipInput.addEventListener('change', async (e) => {
    try {
      const added = await window.GazilaMods.addModsFromFileList(e.target.files);
      for (const m of added) logTerm('MOD ', `Добавлен мод «${m.name}» (${m.source})`, 't-ok');
      renderModsList();
    } catch (err) {
      logTerm('FAIL', 'Ошибка загрузки .zip мода: ' + (err.message || err), 't-fail');
    }
    modZipInput.value = '';
  });
  modDirInput.addEventListener('change', async (e) => {
    try {
      const added = await window.GazilaMods.addModsFromFileList(e.target.files);
      if (added.length === 0) logTerm('WARN', 'В выбранной папке не найден mod.json.', 't-warn');
      for (const m of added) logTerm('MOD ', `Добавлен мод из папки: «${m.name}»`, 't-ok');
      renderModsList();
    } catch (err) {
      logTerm('FAIL', 'Ошибка чтения папки модов: ' + (err.message || err), 't-fail');
    }
    modDirInput.value = '';
  });

  // ---- Controls (WASD + Arrows + Softkeys + Virtual Keypad) ----
  function sendKey(code, down) {
    window.MidiSynth.ensureContext();
    const cv = J2ME.Scheduler.currentCanvas;
    if (!cv) return;
    if (down) cv.keyPressed(code); else cv.keyReleased(code);
  }

  const KEY_MAP = {
    'ArrowUp': -1, 'KeyW': -1,
    'ArrowDown': -2, 'KeyS': -2,
    'ArrowLeft': -3, 'KeyA': -3,
    'ArrowRight': -4, 'KeyD': -4,
    'Enter': -5, 'Space': -5, 'NumpadEnter': -5,
    'KeyQ': -6, 'KeyZ': -6,
    'KeyE': -7, 'KeyX': -7, 'Escape': -7, 'Backspace': -7,
    'Digit0': 48, 'Numpad0': 48,
    'Digit1': 49, 'Numpad1': 49,
    'Digit2': 50, 'Numpad2': 50,
    'Digit3': 51, 'Numpad3': 51,
    'Digit4': 52, 'Numpad4': 52,
    'Digit5': 53, 'Numpad5': 53,
    'Digit6': 54, 'Numpad6': 54,
    'Digit7': 55, 'Numpad7': 55,
    'Digit8': 56, 'Numpad8': 56,
    'Digit9': 57, 'Numpad9': 57,
    'NumpadMultiply': 42, 'NumpadDivide': 35
  };
  const pressed = new Set();

  window.addEventListener('blur', () => {
    for (const kc of pressed) sendKey(kc, false);
    pressed.clear();
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'F2') { e.preventDefault(); setDrawerOpen(!drawerOpen); return; }
    if (drawerOpen && e.code === 'Escape') { e.preventDefault(); setDrawerOpen(false); return; }
    if (!gameStarted || drawerOpen) return;
    let kc = KEY_MAP[e.code];
    if (e.key === '*') kc = 42;
    if (e.key === '#') kc = 35;
    if (kc === undefined) return;
    e.preventDefault();
    if (pressed.has(kc)) return;
    pressed.add(kc);
    sendKey(kc, true);
  });

  window.addEventListener('keyup', (e) => {
    let kc = KEY_MAP[e.code];
    if (e.key === '*') kc = 42;
    if (e.key === '#') kc = 35;
    if (kc === undefined) return;
    if (pressed.delete(kc)) sendKey(kc, false);
  });

  canvas.addEventListener('mousedown', (e) => {
    if (!gameStarted || e.button !== 0) return;
    window.MidiSynth.ensureContext();
    const rect = canvas.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / rect.width;
    const ry = (e.clientY - rect.top) / rect.height;
    if (ry >= 0.82) {
      const kc = rx < 0.35 ? -6 : rx > 0.65 ? -7 : -5;
      sendKey(kc, true);
      setTimeout(() => sendKey(kc, false), 60);
    }
  });

  keypadEl.querySelectorAll('button[data-key]').forEach((btn) => {
    const kc = parseInt(btn.dataset.key, 10);
    const down = (e) => { e.preventDefault(); btn.classList.add('active'); sendKey(kc, true); };
    const up = (e) => { e.preventDefault(); btn.classList.remove('active'); sendKey(kc, false); };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointerleave', up);
  });

  // Drawer & toolbar
  function setDrawerOpen(open) {
    drawerOpen = !!open;
    drawer.classList.toggle('drawer-closed', !drawerOpen);
    drawerBackdrop.hidden = !drawerOpen;
    const bridge = getBridge();
    if (drawerOpen && gameStarted && bridge) {
      telemetryBox.textContent = bridge.getTelemetry();
    }
  }
  btnDrawerToggle.addEventListener('click', () => setDrawerOpen(!drawerOpen));
  btnDrawerClose.addEventListener('click', () => setDrawerOpen(false));
  drawerBackdrop.addEventListener('click', () => setDrawerOpen(false));

  function toggleMute() {
    isMuted = !isMuted;
    window.MidiSynth.setMuted(isMuted);
    btnMute.textContent = isMuted ? '🔇 Звук выкл' : '🔊 Звук вкл';
    btnQuickMute.textContent = isMuted ? '🔇' : '🔊';
  }
  btnMute.addEventListener('click', toggleMute);
  btnQuickMute.addEventListener('click', toggleMute);
  volSlider.addEventListener('input', () => window.MidiSynth.setMasterVolume(parseFloat(volSlider.value)));
  speedSelect.addEventListener('change', () => { J2ME.Scheduler.speedMultiplier = parseFloat(speedSelect.value); });

  // Synced FPS & Unified FPS Counter controls (Launcher + F2 Drawer + localStorage)
  function applyFpsSetting(val, logChange) {
    if (!isOptimizationEnabled()) {
      syncFpsAvailability();
      return;
    }
    const fps = Number(val);
    J2ME.Scheduler.setTargetFps(fps);
    localStorage.setItem(APP.fpsStorageKey, String(fps));
    if (launchFpsSelect) launchFpsSelect.value = String(fps);
    if (drawerFpsSelect) drawerFpsSelect.value = String(fps);
    if (logChange) {
      logTerm('FPS ', `Целевая частота кадров: ${fps === 0 ? 'Авто (Гц монитора)' : fps + ' FPS'}`, 't-info');
    }
  }

  function updateFpsCounterVisibility() {
    const show = !!(J2ME.Scheduler.showFpsHud && gameStarted);
    if (fpsBadge) fpsBadge.hidden = !show;
    if (stageFpsPill) stageFpsPill.hidden = !show;
  }

  function applyFpsHudSetting(enabled) {
    const on = !!enabled;
    J2ME.Scheduler.showFpsHud = on;
    localStorage.setItem(APP.hudStorageKey, on ? '1' : '0');
    if (chkLaunchFpsHud) chkLaunchFpsHud.checked = on;
    if (chkDrawerFpsHud) chkDrawerFpsHud.checked = on;
    updateFpsCounterVisibility();
  }

  applyFpsHudSetting(localStorage.getItem(APP.hudStorageKey) === '1');
  syncFpsAvailability();

  if (launchFpsSelect) launchFpsSelect.addEventListener('change', () => applyFpsSetting(launchFpsSelect.value, true));
  if (drawerFpsSelect) drawerFpsSelect.addEventListener('change', () => applyFpsSetting(drawerFpsSelect.value, true));
  if (chkLaunchFpsHud) chkLaunchFpsHud.addEventListener('change', () => applyFpsHudSetting(chkLaunchFpsHud.checked));
  if (chkDrawerFpsHud) chkDrawerFpsHud.addEventListener('change', () => applyFpsHudSetting(chkDrawerFpsHud.checked));

  window.onFpsUpdate = (fps, avgMs) => {
    const text = `${fps} FPS · ${avgMs}ms`;
    if (fpsBadge) fpsBadge.textContent = text;
    if (stageFpsPill) stageFpsPill.textContent = text;
    updateFpsCounterVisibility();
    const bridge = getBridge();
    if (drawerOpen && gameStarted && bridge) {
      telemetryBox.textContent = bridge.getTelemetry();
    }
  };

  function toggleFs() {
    if (!document.fullscreenElement) (appShell || stageWrap).requestFullscreen().catch(() => {});
    else document.exitFullscreen().catch(() => {});
  }
  btnFullscreen.addEventListener('click', toggleFs);
  btnQuickFs.addEventListener('click', toggleFs);
  btnKeypad.addEventListener('click', () => {
    const col = keypadEl.classList.toggle('collapsed');
    btnKeypad.textContent = col ? 'Показать' : 'Скрыть';
  });
  btnReturnLauncher.addEventListener('click', () => { location.reload(); });
  btnReloadJar.addEventListener('click', async () => { await clearJar(); location.reload(); });
  btnResetSaves.addEventListener('click', () => {
    if (!confirm(APP.resetConfirm)) return;
    for (const k of Object.keys(localStorage)) if (k.startsWith(APP.rmsPrefix)) localStorage.removeItem(k);
    location.reload();
  });

  // Boot sequence: Terminal Check -> Preload cached JAR key (activating Play button without auto-starting!)
  (async function boot() {
    const ok = await runBootTerminal();
    if (!ok) return;
    const cached = await loadJar();
    if (cached && cached.buf) {
      logTerm('CACHE', `Найден локально сохранённый ключ (${cached.filename}), проверка...`, 't-info');
      await acceptJarBuffer(cached.buf, cached.filename, false);
    }
  })();
})();
