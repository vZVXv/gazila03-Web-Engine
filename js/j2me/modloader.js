// Gazila Layered Mod Manager (loads mods from mods/ or uploaded .zip / folders)
window.GazilaMods = (function () {
  const STATE_KEY = 'gazila_mods_state_v1';

  // Friendly sprite aliases -> "pack:offset:length" inside d0..d3
  const SPRITE_ALIASES = {
    // d0 (core UI, fonts, player car, splash)
    'font_big':        '0:0:1394',
    'font_small_ru_u': '0:1394:1249',
    'font_small_ru_l': '0:2643:1067',
    'font_small_num':  '0:3710:858',
    'font_small_en':   '0:4568:812',
    'player_car':      '0:5380:6052',
    'player_shadow':   '0:11432:804',
    'tiles_extra':     '0:12236:10267',
    'bonuses':         '0:22503:513',
    'menu_arrows':     '0:23016:174',
    'softkey_icons':   '0:23190:217',
    'check_icon':      '0:23407:177',
    'menu_bg_car':     '0:23584:284',
    'splash':          '0:23868:33587',
    // d1 (menu logo & tuning icons)
    'menu_logo':       '1:0:3110',
    'tune_0':          '1:3110:642',
    'tune_1':          '1:3752:534',
    'tune_2':          '1:4286:313',
    'tune_3':          '1:4599:485',
    'tune_4':          '1:5084:234',
    'avatars':         '1:5318:2538',
    'scroll_arrows':   '1:7856:150',
    'rank_arrows':     '1:8006:158',
    // d2 (road tiles, traffic cars, traffic lights, pedestrians)
    'tiles_summer':    '2:0:7015',
    'tiles_winter':    '2:7015:8434',
    'traffic_light':   '2:15449:369',
    'sign_post':       '2:15818:264',
    'light_broken':    '2:16082:348',
    'sign_broken':     '2:16430:248',
    'traffic_car_1':   '2:16678:2650',
    'traffic_car_2':   '2:19328:1891',
    'traffic_car_3':   '2:21219:2175',
    'traffic_car_4':   '2:23394:2121',
    'traffic_car_5':   '2:25515:1815',
    'traffic_car_6':   '2:27330:1707',
    'traffic_car_7':   '2:29037:1686',
    'traffic_car_8':   '2:30723:2008',
    'traffic_shadow':  '2:32731:374',
    'ped_0':           '2:39243:602',
    'ped_1':           '2:39845:713',
    'ped_2':           '2:40558:725',
    'ped_3':           '2:41283:829',
    'ped_4':           '2:42112:577',
    // d3 (HUD & indicators)
    'hud_left':        '3:0:178',
    'hud_panel':       '3:178:1216',
    'speed_icon':      '3:1394:181',
    'speed_bar':       '3:1575:159',
    'damage_meter':    '3:1734:452',
    'damage_frame':    '3:2186:403',
    'digits_big':      '3:2589:315',
    'digits_small':    '3:2904:151',
    'police_siren':    '3:3055:226',
    'skull_icon':      '3:3281:195',
    'door_icon':       '3:3476:124',
    'stop_arrows':     '3:3600:317'
  };

  let mods = [];
  let activeStringOverrides = {};
  let activeInitHooks = [];
  let activeTickHooks = [];
  let activePaintHooks = [];
  const registeredScripts = new Map(); // modId -> { onInit, onTick, onPaint }

  function saveState() {
    try {
      const st = {
        order: mods.map((m) => m.id),
        enabled: {}
      };
      for (const m of mods) st.enabled[m.id] = !!m.enabled;
      localStorage.setItem(STATE_KEY, JSON.stringify(st));
    } catch (e) {}
  }

  function loadState() {
    try { return JSON.parse(localStorage.getItem(STATE_KEY) || 'null'); }
    catch (e) { return null; }
  }

  function applySavedState() {
    const st = loadState();
    if (!st) return;
    if (Array.isArray(st.order)) {
      const idxMap = new Map(st.order.map((id, i) => [id, i]));
      mods.sort((a, b) => {
        const ia = idxMap.has(a.id) ? idxMap.get(a.id) : 9999;
        const ib = idxMap.has(b.id) ? idxMap.get(b.id) : 9999;
        return ia - ib;
      });
    }
    if (st.enabled) {
      for (const m of mods) {
        if (Object.prototype.hasOwnProperty.call(st.enabled, m.id)) {
          m.enabled = !!st.enabled[m.id];
        }
      }
    }
  }

  function normalizeSpriteKey(k) {
    const low = String(k || '').trim().toLowerCase();
    if (SPRITE_ALIASES[low]) return SPRITE_ALIASES[low];
    // Accept "d0:5380:6052" or "0:5380:6052"
    return low.replace(/^d([0-3]):/, '$1:');
  }

  function computeTags(mod) {
    const tags = [];
    if (mod.sprites && Object.keys(mod.sprites).length > 0) tags.push('PNG');
    if (mod.files && Object.keys(mod.files).some((k) => /\.mid$/i.test(k))) tags.push('MIDI');
    if (mod.files && Object.keys(mod.files).some((k) => /^\/?l[0-8]$/i.test(k))) tags.push('MAP');
    if (mod.files && Object.keys(mod.files).some((k) => /^\/?d[0-3]$/i.test(k))) tags.push('PACK');
    if (mod.strings && Object.keys(mod.strings).length > 0) tags.push('TEXT');
    if (mod.script || mod.inlineHooks) tags.push('JS');
    return tags;
  }

  function upsertMod(raw) {
    if (!raw || !raw.id) return;
    const mod = {
      id: String(raw.id),
      name: raw.name || raw.id,
      version: raw.version || '1.0',
      author: raw.author || 'Community',
      description: raw.description || '',
      basePath: raw.basePath || ('mods/' + raw.id + '/'),
      source: raw.source || 'mods/',
      enabled: !!raw.enabled,
      files: raw.files || {},         // vfsPath -> relativePath or Uint8Array
      sprites: raw.sprites || {},     // alias or pack:off:len -> relativePath or Uint8Array
      strings: raw.strings || {},     // stringIndex -> string
      script: raw.script || null,     // relative JS path or raw JS source string
      scriptCode: raw.scriptCode || null,
      inlineHooks: raw.inlineHooks || null,
      memFiles: raw.memFiles || null  // Map<relPath, Uint8Array> for zip/folder uploads
    };
    mod.tags = Array.isArray(raw.tags) ? raw.tags.map(String) : computeTags(mod);
    const idx = mods.findIndex((m) => m.id === mod.id);
    if (idx >= 0) {
      mod.enabled = mods[idx].enabled;
      mods[idx] = mod;
    } else {
      mods.push(mod);
    }
  }

  // Called by external mod JS files (e.g. mods/turbo-gazel/mod.js)
  function register(modId, hooks) {
    registeredScripts.set(String(modId), hooks || {});
  }

  // Discover mods from mods/ folder (HTTP mods/mods.json + file:// mods/mods.js registry)
  async function discoverMods(logFn) {
    mods = [];
    const isHttp = location.protocol === 'http:' || location.protocol === 'https:';
    let loadedFromHttp = false;

    if (isHttp) {
      try {
        const resp = await fetch('mods/mods.json', { cache: 'no-store' });
        if (resp.ok) {
          const list = await resp.json();
          const entries = Array.isArray(list) ? list : (list.mods || []);
          for (const entry of entries) {
            const folder = typeof entry === 'string' ? entry : entry.folder || entry.id;
            const basePath = `mods/${folder}/`;
            try {
              const mr = await fetch(basePath + 'mod.json', { cache: 'no-store' });
              if (mr.ok) {
                const manifest = await mr.json();
                manifest.id = manifest.id || folder;
                manifest.basePath = basePath;
                manifest.source = 'mods/' + folder;
                upsertMod(manifest);
              }
            } catch (e) {}
          }
          loadedFromHttp = true;
          if (logFn) logFn('MODS', `Просканирована папка mods/ (mods.json): найдено ${mods.length}`, 't-info');
        }
      } catch (e) {}
    }

    // Fallback or supplement from mods/mods.js (works seamlessly on file://!)
    if (!loadedFromHttp && Array.isArray(window.GAZILA03_MOD_REGISTRY)) {
      for (const m of window.GAZILA03_MOD_REGISTRY) {
        upsertMod(m);
      }
      if (logFn) logFn('MODS', `Загружен реестр mods/mods.js: найдено ${mods.length}`, 't-info');
    }

    applySavedState();
    return mods;
  }

  // Load a user-selected .zip mod archive OR dropped folder from mods/
  async function addModFromZip(buf, filename) {
    const extracted = await window.JarReader.extract(buf);
    const memFiles = new Map();
    let manifestBytes = null;
    let prefix = '';

    for (const [k, data] of extracted.files.entries()) {
      const clean = k.replace(/^\/+/, '');
      memFiles.set(clean.toLowerCase(), data);
      if (clean.toLowerCase() === 'mod.json' || clean.toLowerCase().endsWith('/mod.json')) {
        manifestBytes = data;
        prefix = clean.slice(0, clean.length - 'mod.json'.length).toLowerCase();
      }
    }

    const dec = new TextDecoder('utf-8');
    let manifest;
    if (manifestBytes) {
      manifest = JSON.parse(dec.decode(manifestBytes));
      // Strip prefix from memFiles keys
      if (prefix) {
        const stripped = new Map();
        for (const [k, v] of memFiles.entries()) {
          stripped.set(k.startsWith(prefix) ? k.slice(prefix.length) : k, v);
        }
        memFiles.clear();
        for (const [k, v] of stripped.entries()) memFiles.set(k, v);
      }
    } else {
      // Auto-mod: wrap raw override files directly (l0..l8, d0..d3, lng, s0..s6.mid, *.png)
      const baseId = filename.replace(/\.zip$/i, '').replace(/[^a-z0-9_-]/gi, '_').toLowerCase();
      manifest = {
        id: baseId,
        name: filename.replace(/\.zip$/i, ''),
        version: '1.0',
        author: 'Local ZIP',
        description: 'Автоматический пакет подмены файлов из архива.',
        files: {},
        sprites: {}
      };
      for (const [k] of memFiles.entries()) {
        const fname = k.split('/').pop();
        if (/^(d[0-3]|l[0-8]|lng|s[0-6]\.mid)$/i.test(fname)) {
          manifest.files[fname] = k;
        } else if (fname.endsWith('.png')) {
          const alias = fname.slice(0, -4).toLowerCase();
          if (SPRITE_ALIASES[alias]) manifest.sprites[alias] = k;
        }
      }
    }

    manifest.id = manifest.id || filename.replace(/\.zip$/i, '');
    manifest.source = filename;
    manifest.enabled = true;
    manifest.memFiles = memFiles;
    upsertMod(manifest);
    saveState();
    return manifest;
  }

  async function addModsFromFileList(fileList) {
    const added = [];
    const byFolder = new Map();

    for (const file of Array.from(fileList)) {
      if (file.name.toLowerCase().endsWith('.zip')) {
        added.push(await addModFromZip(await file.arrayBuffer(), file.name));
        continue;
      }
      const rel = (file.webkitRelativePath || file.name).replace(/\\/g, '/');
      const parts = rel.split('/');
      // Group by mod folder (e.g. mods/my-mod/mod.json -> folder "my-mod")
      const folder = parts.length >= 3 && parts[0].toLowerCase() === 'mods' ? parts[1] : (parts.length >= 2 ? parts[0] : '_root');
      const inner = parts.length >= 3 && parts[0].toLowerCase() === 'mods' ? parts.slice(2).join('/') : (parts.length >= 2 ? parts.slice(1).join('/') : file.name);
      if (!byFolder.has(folder)) byFolder.set(folder, new Map());
      byFolder.get(folder).set(inner.toLowerCase(), new Uint8Array(await file.arrayBuffer()));
    }

    const dec = new TextDecoder('utf-8');
    for (const [folder, fMap] of byFolder.entries()) {
      if (!fMap.has('mod.json')) continue;
      const manifest = JSON.parse(dec.decode(fMap.get('mod.json')));
      manifest.id = manifest.id || folder;
      manifest.source = 'mods/' + folder;
      manifest.enabled = true;
      manifest.memFiles = fMap;
      upsertMod(manifest);
      added.push(manifest);
    }

    if (added.length > 0) saveState();
    return added;
  }

  async function readModBytes(mod, relPath) {
    if (relPath instanceof Uint8Array) return relPath;
    const norm = String(relPath).replace(/^\/+/, '').toLowerCase();
    if (mod.memFiles && mod.memFiles.has(norm)) return mod.memFiles.get(norm);
    const resp = await fetch(mod.basePath + relPath, { cache: 'no-store' });
    if (!resp.ok) throw new Error(`Файл мода не найден: ${mod.basePath}${relPath}`);
    return new Uint8Array(await resp.arrayBuffer());
  }

  async function readModText(mod, relPath) {
    const bytes = await readModBytes(mod, relPath);
    return new TextDecoder('utf-8').decode(bytes);
  }

  function loadScriptTag(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src + (location.protocol.startsWith('http') ? ('?t=' + Date.now()) : '');
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('Не удалось загрузить скрипт ' + src));
      document.head.appendChild(s);
    });
  }

  // Build layered VFS file map + sprite overrides + string overrides + JS hooks on top of original JAR!
  async function applyActiveMods(baseFilesMap, logFn) {
    const merged = new Map(baseFilesMap);
    activeStringOverrides = {};
    activeInitHooks = [];
    activeTickHooks = [];
    activePaintHooks = [];
    const pendingSprites = [];

    const active = mods.filter((m) => m.enabled);
    for (const mod of active) {
      if (logFn) logTermSafe(logFn, 'MOD ', `Применение «${mod.name}» v${mod.version} (${mod.source})...`, 't-info');

      // 1. VFS file overrides (d0..d3, l0..l8, lng, s0..s6.mid)
      for (const [targetPath, srcPath] of Object.entries(mod.files || {})) {
        const bytes = await readModBytes(mod, srcPath);
        merged.set(J2ME.VFS.normalize(targetPath), bytes);
      }

      // 2. Single-sprite PNG overrides
      for (const [aliasOrKey, srcPath] of Object.entries(mod.sprites || {})) {
        const bytes = await readModBytes(mod, srcPath);
        pendingSprites.push({ key: normalizeSpriteKey(aliasOrKey), bytes });
      }

      // 3. Localization string overrides
      for (const [idxStr, val] of Object.entries(mod.strings || {})) {
        activeStringOverrides[parseInt(idxStr, 10)] = String(val);
      }

      // 4. JS gameplay hooks
      let hooks = mod.inlineHooks || registeredScripts.get(mod.id) || null;
      if (!hooks && mod.scriptCode) {
        new Function('GazilaMods', mod.scriptCode)(window.GazilaMods);
        hooks = registeredScripts.get(mod.id) || null;
      } else if (!hooks && mod.script) {
        if (mod.memFiles) {
          const code = await readModText(mod, mod.script);
          new Function('GazilaMods', code)(window.GazilaMods);
        } else {
          await loadScriptTag(mod.basePath + mod.script);
        }
        hooks = registeredScripts.get(mod.id) || null;
      }
      if (hooks) {
        if (typeof hooks.onInit === 'function') activeInitHooks.push(hooks.onInit.bind(hooks));
        if (typeof hooks.onTick === 'function') activeTickHooks.push(hooks.onTick.bind(hooks));
        if (typeof hooks.onPaint === 'function') activePaintHooks.push(hooks.onPaint.bind(hooks));
      }
    }

    return { mergedFiles: merged, pendingSprites, activeCount: active.length };
  }

  function logTermSafe(logFn, tag, text, cls) {
    try { logFn(tag, text, cls); } catch (e) {}
  }

  function getMods() { return mods; }
  function getActiveCount() { return mods.filter((m) => m.enabled).length; }
  function toggleMod(id, enabled) {
    const m = mods.find((x) => x.id === id);
    if (m) { m.enabled = !!enabled; saveState(); }
  }
  function moveMod(id, delta) {
    const idx = mods.findIndex((x) => x.id === id);
    const nxt = idx + delta;
    if (idx < 0 || nxt < 0 || nxt >= mods.length) return;
    const tmp = mods[idx];
    mods[idx] = mods[nxt];
    mods[nxt] = tmp;
    saveState();
  }

  return {
    SPRITE_ALIASES,
    register,
    discoverMods,
    addModFromZip,
    addModsFromFileList,
    applyActiveMods,
    applyStringOverrides(strArr) {
      if (!strArr) return;
      for (const [idx, val] of Object.entries(activeStringOverrides)) {
        const i = Number(idx);
        if (i >= 0 && i < strArr.length) strArr[i] = val;
      }
    },
    runInitHooks(bridge) {
      for (const fn of activeInitHooks) { try { fn(bridge); } catch (e) { console.error('[Mod onInit]', e); } }
    },
    runTickHooks(dt) {
      for (const fn of activeTickHooks) { try { fn(dt); } catch (e) { console.error('[Mod onTick]', e); } }
    },
    runPaintHooks(gObj) {
      for (const fn of activePaintHooks) { try { fn(gObj); } catch (e) { console.error('[Mod onPaint]', e); } }
    },
    installEngineHooks() {
      if (window._gaz03ModHooksInstalled) return;
      window._gaz03ModHooksInstalled = true;

      if (window.a && typeof a.m_a__Ljava_lang_String__V === 'function') {
        const origLoadLng = a.m_a__Ljava_lang_String__V;
        a.m_a__Ljava_lang_String__V = function(path) {
          origLoadLng.call(a, path);
          window.GazilaMods.applyStringOverrides(a.f_a_ALjava_lang_String_);
        };
      }

      if (window.GMidlet && typeof GMidlet.prototype.m_startApp___V === 'function') {
        const origStart = GMidlet.prototype.m_startApp___V;
        let inited = false;
        GMidlet.prototype.m_startApp___V = function() {
          if (!inited) {
            inited = true;
            window.GazilaMods.runInitHooks(window.Gazila03Bridge);
          }
          return origStart.call(this);
        };
      }

      if (window.k && typeof k.prototype.step === 'function') {
        const origStep = k.prototype.step;
        k.prototype.step = function(dt) {
          origStep.call(this, dt);
          const clampedDt = Math.min(93, Math.max(8, Math.round(dt || 55)));
          window.GazilaMods.runTickHooks(clampedDt);
        };
      }

      if (window.k && typeof k.prototype.paint === 'function') {
        const origPaint = k.prototype.paint;
        k.prototype.paint = function(gObj) {
          origPaint.call(this, gObj);
          window.GazilaMods.runPaintHooks(gObj);
        };
      }
    },
    getMods,
    getActiveCount,
    toggleMod,
    moveMod
  };
})();
