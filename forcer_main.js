// https://t.me/abuse_xlx
(function () {
  if (window.__otterForcerInstalled) return;
  window.__otterForcerInstalled = true;

  var DEFAULTS = { model: 'claude-opus-5-6', effort: 'high', enabled: true, autoDodge: false, dlFix: true, fileFix: true, workUnlimit: true, workChunk: true, lang: 'ru' };

  var CHUNK_MARK = /\[otter-opus guard\]/;
  var CHUNK_GUARD = '[otter-opus guard] Technical constraints for this task: ' +
    'never download browsers or packages; write any output file in chunks of at most ' +
    '150-200 lines per Bash call, appending with cat >> file and running wc -l file ' +
    'after each chunk; never emit the whole file in one command; after the file is ' +
    'complete run a final check, then reply with the file path and a short summary.';

  function loadCfg() {
    try {
      var raw = localStorage.getItem('otterForcerCfg');
      if (raw) {
        var c = JSON.parse(raw);
        return {
          model: typeof c.model === 'string' && c.model ? c.model : DEFAULTS.model,
          effort: typeof c.effort === 'string' && c.effort ? c.effort : DEFAULTS.effort,
          enabled: c.enabled !== false,
          autoDodge: c.autoDodge === true,
          dlFix: c.dlFix !== false,
          fileFix: c.fileFix !== false,
          workUnlimit: c.workUnlimit !== false,
          workChunk: c.workChunk !== false,
          lang: c.lang === 'en' ? 'en' : 'ru'
        };
      }
    } catch (e) {}
    return { model: DEFAULTS.model, effort: DEFAULTS.effort, enabled: DEFAULTS.enabled, autoDodge: DEFAULTS.autoDodge, dlFix: DEFAULTS.dlFix, fileFix: DEFAULTS.fileFix, workUnlimit: DEFAULTS.workUnlimit, workChunk: DEFAULTS.workChunk, lang: DEFAULTS.lang };
  }

  var cfg = loadCfg();
  var log = [];

  function saveCfg() {
    try { localStorage.setItem('otterForcerCfg', JSON.stringify(cfg)); } catch (e) {}
  }

  var I18N = {
    ru: {
      model: 'Модель', effort: 'reasoningEffort', force: 'форс включён',
      dl: 'Download = сохранить',
      dlTip: 'если файл не скачивается, а открывается — включите этот тумблер: zip/tar качаются сами, html и некоторые другие типы при клике открываются во вкладке',
      file: 'вложения: без фильтра', work: 'Work без лимита',
      chunk: 'Work: запись частями',
      chunkTip: 'включай, если модель зависает на 1 шаге и не идёт дальше, а обновление страницы не помогает',
      hint: 'окно таскается за заголовок · позиция запоминается',
      fold: 'Свернуть', ctTg: '@abuse_xlx', ctCh: 'тгк',
      cur: '(текущая)',
      stOn: '→ {m} ({e}) · переписано: {n}', stLast: ' · посл.: {t}', stOff: 'OFF (тело идёт как есть)',
      stSaved: ' · сохранено: {n}', warn: '\n⚠ work-квота выбрана → shadow сгенерит ответ сам',
      placeholder: '⏳ Генерирую ответ (Work shadow)…'
    },
    en: {
      model: 'Model', effort: 'reasoningEffort', force: 'force enabled',
      dl: 'Download = save',
      dlTip: 'if a file opens instead of downloading, enable this toggle: zip/tar download on their own, html and some other types open in a tab on click',
      file: 'attachments: no filter', work: 'Work unlimited',
      chunk: 'Work: chunked write',
      chunkTip: 'enable it when the model sticks on step 1 and does not go further, and reloading the page does not help',
      hint: 'drag by the title · position is saved',
      fold: 'Collapse', ctTg: '@abuse_xlx', ctCh: 'tg channel',
      cur: '(current)',
      stOn: '→ {m} ({e}) · rewritten: {n}', stLast: ' · sent: {t}', stOff: 'OFF (body passes through)',
      stSaved: ' · saved: {n}', warn: '\n⚠ work quota reached → shadow generates the reply',
      placeholder: '⏳ Generating reply (shadow)…'
    }
  };
  function T(key) {
    var d = I18N[cfg.lang] || I18N.ru;
    return d[key] || I18N.ru[key] || key;
  }
  function fmt(key, map) {
    var s = T(key);
    for (var k in map) s = s.replace('{' + k + '}', map[k]);
    return s;
  }

  var scopeMap = {};
  var scopePromises = {};
  function fetchScope(tid) {
    if (!tid) return Promise.resolve();
    if (scopeMap[tid]) return Promise.resolve();
    if (scopePromises[tid]) return scopePromises[tid];
    scopePromises[tid] = origFetch('/forward/api/v1/chat_sessions?limit=100', {
      credentials: 'include',
      headers: { 'x-source': 'legacy-rest-fetch', 'x-client-version': 'v4.12.1' }
    }).then(function (r) { return r.json(); }).then(function (j) {
      (j.sessions || []).forEach(function (s) {
        if (!s || !s.scope) return;
        if (s.uuid) scopeMap[s.uuid] = s.scope;
        if (s.thread_uuid) scopeMap[s.thread_uuid] = s.scope;
      });
    }).catch(function () {}).then(function () { delete scopePromises[tid]; });
    return scopePromises[tid];
  }
  function threadScope(tid) { return (tid && scopeMap[tid]) || null; }

  function applyGuard(obj, tid) {
    if (!cfg.workChunk || !obj || typeof obj.text !== 'string' || !obj.text.length) return;
    if (CHUNK_MARK.test(obj.text)) return;
    if (threadScope(tid) !== 'work_session') return;
    obj.text = obj.text + '\n\n' + CHUNK_GUARD;
  }

  function rewrite(bodyString) {
    if (!cfg.enabled || typeof bodyString !== 'string' || !bodyString.length) return bodyString;
    var obj;
    try { obj = JSON.parse(bodyString); } catch (e) { return bodyString; }
    if (!obj || typeof obj !== 'object' || typeof obj.text !== 'string') return bodyString;
    try { applyGuard(obj, curThread()); } catch (e) {}
    obj.model = cfg.model;
    obj.model_id = cfg.model;
    obj.modelSelection = { type: 'explicit', model: cfg.model, reasoningEffort: cfg.effort };
    log.push({ t: Date.now(), model: cfg.model, effort: cfg.effort });
    if (log.length > 50) log.shift();
    try {
      var tid0 = curThread();
      var carry0 = {};
      var anyF = false;
      ['files', 'attachments', 'context_refs'].forEach(function (k) {
        if (obj[k] && obj[k].length) { carry0[k] = obj[k]; anyF = true; }
      });
      if (anyF && tid0) {
        var fm0 = {};
        try { fm0 = JSON.parse(localStorage.getItem(FILES_KEY) || '{}') || {}; } catch (e) {}
        fm0[tid0] = carry0;
        localStorage.setItem(FILES_KEY, JSON.stringify(fm0));
      }
    } catch (e) {}
    updatePanel();
    return JSON.stringify(obj);
  }

  function isMessageUrl(u) {
    return typeof u === 'string' && /\/message(\?|$)/.test(u);
  }

  var origFetch = window.fetch;

  var SHADOW_KEY = 'otterForcerShadow';
  var SHADOW_SINCE_KEY = 'otterForcerShadowSince';
  var shadowMap = {}; try { shadowMap = JSON.parse(localStorage.getItem(SHADOW_KEY) || '{}') || {}; } catch (e) {}
  var sinceMap = {}; try { sinceMap = JSON.parse(localStorage.getItem(SHADOW_SINCE_KEY) || '{}') || {}; } catch (e) {}
  var pendingMap = {};
  var shadowWatchStart = 0;
  var REPL_KEY = 'otterForcerRepl';
  var replMap = {}; try { replMap = JSON.parse(localStorage.getItem(REPL_KEY) || '{}') || {}; } catch (e) {}
  function saveShadow() {
    try {
      localStorage.setItem(SHADOW_KEY, JSON.stringify(shadowMap));
      localStorage.setItem(SHADOW_SINCE_KEY, JSON.stringify(sinceMap));
      localStorage.setItem(REPL_KEY, JSON.stringify(replMap));
    } catch (e) {}
  }
  function allPen(tid) { return (replMap[tid] || []).concat(pendingMap[tid] || []); }
  function newUuid() {
    return (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
      : Date.now() + '-' + Math.random().toString(36).slice(2, 10);
  }
  function sendShadowText(nuuid, text) {
    var b = {
      text: text, mode: 'chat', appid: 'otter-web', thread_uuid: nuuid,
      model: cfg.model, model_id: cfg.model,
      modelSelection: { type: 'explicit', model: cfg.model, reasoningEffort: cfg.effort }
    };
    return origFetch('/forward/api/v1/chat/session/' + nuuid + '/message', {
      method: 'POST', credentials: 'include',
      headers: {
        'content-type': 'application/json',
        'x-csrftoken': (document.cookie.match(/csrftoken=([^;]+)/) || [])[1] || '',
        'x-source': 'legacy-rest-fetch', 'x-client-version': 'v4.12.1'
      },
      body: JSON.stringify(b)
    }).then(function (r) { return r.status; }).catch(function () { return 0; });
  }
  function fileTexts(fids) {
    var H = { 'x-source': 'legacy-rest-fetch', 'x-client-version': 'v4.12.1' };
    var chain = Promise.resolve([]);
    (fids || []).forEach(function (id) {
      chain = chain.then(function (acc) {
        return origFetch('/forward/api/v1/files/' + id, { credentials: 'include', headers: H })
          .then(function (r) { return r.json(); })
          .then(function (m) {
            if (!m || !m.download_url) return acc;
            return origFetch(m.download_url).then(function (r) { return r.text(); })
              .then(function (t) { return acc.concat([{ name: m.filename || 'file', chunks: splitChunks(t) }]); });
          }).catch(function () { return acc; });
      });
    });
    return chain;
  }
  function shadowGenerate(tid, text, fids) {
    var nuuid = shadowMap[tid] || (shadowMap[tid] = newUuid());
    var since = sinceMap[tid] || (Date.now() / 1000);
    sinceMap[tid] = since;
    saveShadow();
    return (fids && fids.length ? fileTexts(fids) : Promise.resolve([])).then(function (files) {
      var msgs = [{ tag: 'Вопрос', c: text }];
      files.forEach(function (f) {
        f.chunks.forEach(function (c, i) {
          msgs.push({ tag: f.name + ' — part ' + (i + 1) + '/' + f.chunks.length, c: c });
        });
      });
      var seq = Promise.resolve();
      msgs.forEach(function (m, k) {
        var last = k === msgs.length - 1;
        seq = seq.then(function () {
          var t = '[' + m.tag + ']\n' + m.c;
          if (last && files.length) t += '\n\n[End of file. Now answer the question above.]';
          return sendShadowText(nuuid, t);
        });
      });
      return seq;
    }).then(function () {
      return new Promise(function (resolve) {
        var t0 = Date.now();
        var iv = setInterval(function () {
          fetchHist(nuuid, 6).then(function (ms) {
            var a = null;
            for (var i = 0; i < ms.length; i++) {
              if (ms[i].role === 'assistant' && (ms[i].text || '').trim() &&
                (ms[i].created_at || 0) * 1000 > since * 1000 - 10000) { a = ms[i]; break; }
            }
            if (a) {
              clearInterval(iv);
              sinceMap[tid] = a.created_at || (Date.now() / 1000);
              saveShadow();
              resolve(String(a.text || ''));
            } else if (Date.now() - t0 > 60000) { clearInterval(iv); resolve(''); }
          });
        }, 900);
      });
    }).then(function (real) {
      if (!real) { log.push({ t: Date.now(), note: 'shadow: empty reply' }); updatePanel(); return ''; }
      log.push({ t: Date.now(), note: 'shadow: reply ready ' + tid.slice(0, 8) });
      updatePanel();
      return real;
    });
  }
  function pendingFor(tid) { return pendingMap[tid] || (pendingMap[tid] = []); }
  function patchHistoryJson(j, tid) {
    var pen = allPen(tid);
    if (!pen || !pen.length) return j;
    var ms = (j.messages_history || {}).messages;
    if (!ms || !ms.length) return j;
    var byUuid = {};
    pen.forEach(function (e) { byUuid[e.uuid] = e; });
    for (var i = 0; i < ms.length; i++) {
      var e = byUuid[ms[i].uuid];
      if (e && ms[i].role === 'assistant') {
        ms[i].text = e.real || T('placeholder');
      }
    }
    return j;
  }
  function shadowWatch() {
    if (window !== window.top) return;
    setInterval(function () {
      try {
        if (!/otter-chat/.test(location.pathname)) return;
        var tid = curThread();
        if (!tid) return;
        fetchScope(tid);
        if (!cfg.workUnlimit) return;
        fetchHist(tid, 10).then(function (ms) {
          if (!shadowWatchStart) shadowWatchStart = Date.now();
          var pen = pendingFor(tid);
          var byUuid = {};
          allPen(tid).forEach(function (e) { byUuid[e.uuid] = 1; });
          for (var i = 0; i < ms.length - 1; i++) {
            var m = ms[i];
            if (!isStub(m) || byUuid[m.uuid]) continue;
            if ((m.created_at || 0) * 1000 < shadowWatchStart - 8000) continue;
            var user = null;
            for (var k = i + 1; k < ms.length; k++) { if (ms[k].role === 'user') { user = ms[k]; break; } }
            if (!user) continue;
            var entry = { uuid: m.uuid, real: null };
            pen.push(entry);
            var fids = [];
            (user.attachments || []).forEach(function (a) { if (a && a.file_id) fids.push(a.file_id); });
            shadowGenerate(tid, String(user.text || ''), fids).then(function (real) {
              entry.real = real || 'shadow: empty reply';
              if (real) { (replMap[tid] = replMap[tid] || []).push(entry); saveShadow(); }
            });
          }
        }).catch(function () {});
      } catch (e) {}
    }, 3000);
  }
  function isHistoryUrl(u) {
    return typeof u === 'string' && /list_chat_message_history/.test(u);
  }
  function afterMessageResp(resp, url, bodyTxt) {
    try {
      if (isMessageUrl(url)) {
        return resp.clone().text().then(function (t) {
          if (!LIMIT_RE.test(t)) return resp;
          if (cfg.workUnlimit && bodyTxt) {
            try {
              var p = JSON.parse(bodyTxt);
              var tid = p.thread_uuid || curThread();
              var fids = [];
              (p.files || []).forEach(function (f) {
                if (typeof f === 'string') fids.push(f);
                else if (f && f.file_id) fids.push(f.file_id);
                else if (f && f.id) fids.push(f.id);
              });
              if (tid && p.text) shadowGenerate(tid, String(p.text), fids);
            } catch (e) {}
          }
          var t2 = t.replace(/You've reached your Otter Work usage limit[^"\\]*/g, '');
          return new Response(t2, { status: resp.status, statusText: resp.statusText, headers: resp.headers });
        }).catch(function () { return resp; });
      }
      if (isHistoryUrl(url)) {
        var m2 = /thread_uuid=([0-9a-fA-F-]+)/.exec(url);
        var tid2 = m2 ? m2[1] : curThread();
        return resp.clone().text().then(function (t) {
          var j = patchHistoryJson(JSON.parse(t), tid2);
          return new Response(JSON.stringify(j), { status: resp.status, statusText: resp.statusText, headers: resp.headers });
        }).catch(function () { return resp; });
      }
    } catch (e) {}
    return resp;
  }

  window.fetch = function (input, init) {
    var self = this;
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    var bodyTxt = null;
    try {
      if (isMessageUrl(url)) {
        var pScope = threadScope(curThread()) ? Promise.resolve() : fetchScope(curThread());
        if (init && typeof init.body === 'string') {
          bodyTxt = init.body;
          return pScope.then(function () {
            var nb = rewrite(bodyTxt);
            var ni = Object.assign({}, init, { body: nb });
            var p0 = origFetch.call(self, input, ni);
            return p0.then(function (r) { return afterMessageResp(r, url, bodyTxt); });
          });
        }
        if (input && typeof input === 'object' && typeof input.clone === 'function' && typeof input.text === 'function') {
          return input.clone().text().then(function (txt) {
            bodyTxt = txt;
            return pScope;
          }).then(function () {
            var nb = rewrite(bodyTxt);
            var p = (nb === bodyTxt ? origFetch.call(self, input, init) : origFetch.call(self, new Request(input, { body: nb }), init));
            return p.then(function (r) { return afterMessageResp(r, url, bodyTxt); });
          });
        }
      }
    } catch (e) {}
    var p = origFetch.call(this, input, init);
    if (isMessageUrl(url) || isHistoryUrl(url)) {
      if (isMessageUrl(url) && bodyTxt == null && init && typeof init.body === 'string') bodyTxt = init.body;
      return p.then(function (r) { return afterMessageResp(r, url, bodyTxt); });
    }
    return p;
  };

  var origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (body) {
    try {
      if (isMessageUrl(this.__otterUrl || '') && typeof body === 'string') {
        body = rewrite(body);
      }
    } catch (e) {}
    return origSend.call(this, body);
  };
  var origOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    try { this.__otterUrl = String(url); } catch (e) {}
    return origOpen.apply(this, arguments);
  };

  var dlCount = 0;
  var FNAME_RE = /[\w.-]+\.(html?|css|scss|js|jsx|ts|tsx|json|md|txt|csv|tsv|xml|yaml|yml|py|sh|bat|log|svg|png|jpe?g|gif|webp|bmp|ico|pdf|docx?|xlsx?|pptx?|zip|rar|7z|mp3|wav|mp4|mov)\b/i;
  function chipName(el) {
    var n = el;
    for (var i = 0; i < 6 && n; i++) {
      n = n.parentElement;
      if (!n) break;
      var txt = n.textContent || '';
      if (txt.length <= 150) {
        var m = txt.match(FNAME_RE);
        if (m) return m[0];
      }
    }
    n = el;
    for (var j = 0; j < 6 && n; j++) {
      n = n.parentElement;
      if (!n) break;
      var h = n.querySelector('h1,h2,h3');
      if (h && h.textContent.trim()) return h.textContent.trim();
      var m2 = (n.textContent || '').match(FNAME_RE);
      if (m2) return m2[0];
    }
    return null;
  }
  var DL_EXT = { 'text/html': '.html', 'text/plain': '.txt', 'text/csv': '.csv', 'application/json': '.json', 'image/png': '.png', 'image/jpeg': '.jpg' };
  function saveBlob(blob, name) {
    if (name && !/\.[A-Za-z0-9]{1,5}$/.test(name)) {
      var ext = DL_EXT[blob.type] || '';
      if (ext) name += ext;
    }
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name || 'download';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
    dlCount++;
    updatePanel();
  }
  function fixDownload(e) {
    if (!cfg.dlFix || e.defaultPrevented) return;
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a || !/\/chat\/artifacts\/[^/?]+\/content/.test(a.getAttribute('href') || '')) return;
    e.preventDefault();
    e.stopPropagation();
    var name = chipName(a);
    var id = 'ofdl' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    var p = { url: a.href, name: name };
    p.timer = setTimeout(function () {
      delete dlAck[id];
      grabFallback(p.url, p.name);
    }, 3000);
    dlAck[id] = p;
    try { window.postMessage({ __otterDl: true, id: id, url: a.href, filename: name }, '*'); } catch (err) {}
  }
  var dlAck = {};
  var grab = function (url, mode) {
    return fetch(url, { credentials: 'include', mode: mode }).then(function (r) { return r.blob(); });
  };
  var grabFallback = function (url, name) {
    grab(url, 'cors').catch(function () { return grab(url, 'no-cors'); })
      .then(function (b) { saveBlob(b, name); })
      .catch(function () { location.href = url; });
  };
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d || d.__otterDlAck !== true) return;
    var p = dlAck[d.id];
    if (!p) return;
    clearTimeout(p.timer);
    delete dlAck[d.id];
    if (d.ok) { dlCount++; updatePanel(); } else { grabFallback(p.url, p.name); }
  });
  window.addEventListener('click', fixDownload, true);

  var LIMIT_RE = /usage limit/i;
  var DODGE_KEY = 'otterForcerDodged';
  var FILES_KEY = 'otterForcerFiles';
  var lastHistMsgs = [];
  var watchStart = 0;
  var dodgedMap = {};
  try { dodgedMap = JSON.parse(localStorage.getItem(DODGE_KEY) || '{}') || {}; } catch (e) { dodgedMap = {}; }
  var WORK_KEY = 'otterForcerWorkDodged';
  var workDodged = {};
  try { workDodged = JSON.parse(localStorage.getItem(WORK_KEY) || '{}') || {}; } catch (e) { workDodged = {}; }

  function curThread() {
    var m = /threadUUID=([0-9a-fA-F-]+)/.exec(location.href);
    return m ? m[1] : null;
  }

  function fetchHist(uuid, size) {
    return fetch('/forward/api/v1/list_chat_message_history?thread_scope=user_session&page_size=' + (size || 8) + '&thread_uuid=' + uuid,
      { credentials: 'include', headers: { 'x-source': 'legacy-rest-fetch', 'x-client-version': 'v4.12.1' } })
      .then(function (r) { return r.json(); })
      .then(function (j) { return ((j.messages_history || {}).messages || []); })
      .catch(function () { return []; });
  }

  function isStub(m) {
    return m && m.role === 'assistant' && LIMIT_RE.test(m.text || '');
  }

  var SRV_OK = ['csv', 'docx', 'jpeg', 'jpg', 'markdown', 'md', 'pdf', 'png', 'pptx', 'txt', 'webp', 'xlsx'];
  function extOk(name) {
    var m = String(name).match(/\.([a-z0-9]+)$/i);
    return !!m && SRV_OK.indexOf(m[1].toLowerCase()) >= 0;
  }
  function renamedFile(f) {
    if (extOk(f.name)) return f;
    var ct = /^text\/|json|javascript|xml|yaml|markdown/i.test(f.type || '') ? 'text/plain' : 'application/octet-stream';
    return new File([f], f.name + '.txt', { type: ct, lastModified: f.lastModified });
  }
  function hookPackEvents() {
    var onEv = function (ev) {
      if (!cfg.fileFix) return;
      if (ev.__otterPacked) return;
      var list = null;
      if (ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files.length) list = ev.dataTransfer.files;
      else if (ev.clipboardData && ev.clipboardData.files && ev.clipboardData.files.length) list = ev.clipboardData.files;
      else if (ev.target && ev.target.files && ev.target.files.length) list = ev.target.files;
      if (!list || !list.length) return;
      if (ev.type === 'dragover') { ev.preventDefault(); return; }
      var need = false;
      for (var i = 0; i < list.length; i++) if (!extOk(list[i].name)) { need = true; break; }
      if (!need) return;
      var input = null;
      if (ev.target && ev.target.matches && ev.target.matches('input[type="file"]')) input = ev.target;
      else if (ev.target && ev.target.closest) input = ev.target.closest('input[type="file"]');
      if (!input) input = document.querySelector('input[type="file"]');
      if (!input) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      var dt = new DataTransfer();
      for (var k = 0; k < list.length; k++) dt.items.add(renamedFile(list[k]));
      input.files = dt.files;
      var e2;
      try { e2 = new DragEvent(ev.type, { bubbles: true, cancelable: true, dataTransfer: dt }); }
      catch (err) { e2 = new Event(ev.type, { bubbles: true, cancelable: true }); }
      e2.__otterPacked = true;
      var tgt = (ev.target && ev.target.dispatchEvent) ? ev.target : input;
      tgt.dispatchEvent(e2);
    };
    ['change', 'drop', 'paste', 'dragover'].forEach(function (ty) {
      document.addEventListener(ty, onEv, true);
    });
  }
  (function patchFileReads() {
    try {
      var d = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'files');
      if (d && d.get) {
        Object.defineProperty(window.HTMLInputElement.prototype, 'files', {
          configurable: true,
          get: function () { return proxyFiles(d.get.call(this)); },
          set: d.set
        });
      }
      var dp = Object.getOwnPropertyDescriptor(window.DataTransfer.prototype, 'files');
      if (dp && dp.get) {
        Object.defineProperty(window.DataTransfer.prototype, 'files', {
          configurable: true,
          get: function () { return proxyFiles(dp.get.call(this)); }
        });
      }
      var EXTRA = ',.html,.htm,.css,.js,.jsx,.ts,.json,.xml,.yaml,.yml,.log,.svg,.zip';
      var fixAccept = function (inp) {
        var a = inp.getAttribute('accept') || '';
        if (a.indexOf('.html') < 0) inp.setAttribute('accept', a + EXTRA);
      };
      var scan = function () {
        if (!document.documentElement) return;
        var n = document.querySelectorAll('input[type="file"]');
        for (var i = 0; i < n.length; i++) fixAccept(n[i]);
      };
      scan();
      new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {}
  })();

  function proxyFiles(list) {
    if (!cfg.fileFix || !list || !list.length) return list;
    return list;
  }

  var INLINE_TOTAL = 9800, INLINE_MAX = 2;
  var IMG_RE = /\.(png|jpe?g|webp|gif|bmp|svg)$/i;
  function fileMeta(id) {
    return fetch('/forward/api/v1/files/' + id, {
      credentials: 'include',
      headers: { 'x-source': 'legacy-rest-fetch', 'x-client-version': 'v4.12.1' }
    }).then(function (r) { return r.json(); }).catch(function () { return null; });
  }
  function inlineFiles(ids, nameById, baseLen) {
    var took = 0;
    return Promise.all(ids.map(function (id) { return fileMeta(id); })).then(function (metas) {
      var chain = Promise.resolve('');
      metas.forEach(function (m) {
        if (!m || !m.download_url || took >= INLINE_MAX) return;
        if (IMG_RE.test(m.filename || '') || String(m.content_type || '').indexOf('image/') === 0) return;
        took++;
        chain = chain.then(function (acc) {
          var name = nameById[m.file_id] || m.filename || m.file_id;
          var cap = INLINE_TOTAL - baseLen - acc.length - 120;
          if (cap < 200) return acc + '\n\n[Прикреплённый файл: ' + name + ' — не влез в лимит сообщения]';
          return fetch(m.download_url).then(function (r) { return r.text(); }).then(function (t) {
            var body = t.length > cap ? t.slice(0, cap) + '\n…[обрезано лимитом чата]' : t;
            return acc + '\n\n[Прикреплённый файл: ' + name + ']\n' + body;
          }).catch(function () { return acc; });
        });
      });
      return chain;
    });
  }

  function goThread(nuuid, title) {
    try {
      var cur = JSON.parse(sessionStorage.getItem('activeChatSession') || 'null') || {};
      cur.thread_uuid = nuuid;
      cur.last_activity_at = Math.floor(Date.now() / 1000);
      if (title) cur.title = title;
      sessionStorage.setItem('activeChatSession', JSON.stringify(cur));
    } catch (e) {}
    location.href = '/otter-chat?threadUUID=' + nuuid;
  }

  var CHUNK = 9000;
  function splitChunks(text) {
    var lines = String(text).split('\n');
    var out = [], cur = '';
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i] + '\n';
      if (cur.length + l.length > CHUNK && cur) { out.push(cur); cur = ''; }
      cur += l;
    }
    if (cur) out.push(cur);
    return out.length ? out : [''];
  }
  function dodge(auto) {
    var tid = curThread();
    if (!tid) return Promise.resolve(null);
    return fetchHist(tid, 12).then(function (msgs) {
      var lastUser = null;
      for (var i = 0; i < msgs.length; i++) { if (msgs[i].role === 'user') { lastUser = msgs[i]; break; } }
      if (!lastUser) return null;
      var ctx = [];
      for (var j = Math.min(msgs.length, 10) - 1; j >= 0; j--) {
        var t = String(msgs[j].text || '').replace(/\s+/g, ' ').slice(0, 220);
        if (!t || LIMIT_RE.test(t)) continue;
        ctx.push((msgs[j].role === 'user' ? 'Q: ' : 'A: ') + t);
        if (ctx.length >= 6) break;
      }
      ctx.reverse();
      var nuuid = (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
        : Date.now() + '-' + Math.random().toString(36).slice(2, 10);
      var text0 = String(lastUser.text || '');
      if (ctx.length) text0 += '\n\n[Контекст предыдущего разговора:\n' + ctx.join('\n') + ']';
      var csrf = (document.cookie.match(/csrftoken=([^;]+)/) || [])[1] || '';
      var send = function (text) {
        var body = {
          text: text, mode: 'chat', appid: 'otter-web', thread_uuid: nuuid,
          model: cfg.model, model_id: cfg.model,
          modelSelection: { type: 'explicit', model: cfg.model, reasoningEffort: cfg.effort }
        };
        return fetch('/forward/api/v1/chat/session/' + nuuid + '/message', {
          method: 'POST', credentials: 'include',
          headers: {
            'content-type': 'application/json', 'x-csrftoken': csrf,
            'x-source': 'legacy-rest-fetch', 'x-client-version': 'v4.12.1'
          },
          body: JSON.stringify(body)
        }).then(function (r) { return r.status; });
      };
      return send(text0).then(function (st) {
        log.push({ t: Date.now(), model: cfg.model + ' (dodge→chat)' });
        if (log.length > 50) log.shift();
        try { workDodged[nuuid] = true; localStorage.setItem(WORK_KEY, JSON.stringify(workDodged)); } catch (e) {}
        goThread(nuuid, text0.slice(0, 80));
        return { uuid: nuuid, status: st };
      });
    });
  }

  function watchLimits() {
    if (window !== window.top) return;
    setInterval(function () {
      if (!/otter-chat/.test(location.pathname)) return;
      var tid = curThread();
      if (!tid) return;
      fetchHist(tid, 8).then(function (msgs) {
        lastHistMsgs = msgs;
        if (!watchStart) {
          watchStart = Date.now();
          var first = msgs.length ? msgs[0].uuid : null;
          if (first) {
            dodgedMap[tid] = first;
            try { localStorage.setItem(DODGE_KEY, JSON.stringify(dodgedMap)); } catch (e) {}
          }
          updatePanel();
          return;
        }
        var top = msgs.length ? msgs[0] : null;
        if (isStub(top) && dodgedMap[tid] !== top.uuid) {
          dodgedMap[tid] = top.uuid;
          try { localStorage.setItem(DODGE_KEY, JSON.stringify(dodgedMap)); } catch (e) {}
          var isNew = (top.created_at || 0) * 1000 > watchStart - 5000;
          updatePanel();
          if (isNew && cfg.autoDodge && !workDodged[tid] && !cfg.workUnlimit) dodge(true);
        } else {
          updatePanel();
        }
      });
    }, 6000);
  }

  window.__otterForcer = {
    get cfg() { return cfg; },
    setModel: function (m) { cfg.model = m; saveCfg(); updatePanel(); },
    setEffort: function (e) { cfg.effort = e; saveCfg(); updatePanel(); },
    setEnabled: function (v) { cfg.enabled = !!v; saveCfg(); updatePanel(); },
    setAutoDodge: function (v) { cfg.autoDodge = !!v; saveCfg(); updatePanel(); },
    setDlFix: function (v) { cfg.dlFix = !!v; saveCfg(); updatePanel(); },
    setFileFix: function (v) { cfg.fileFix = !!v; saveCfg(); updatePanel(); },
    setWorkUnlimit: function (v) { cfg.workUnlimit = !!v; saveCfg(); updatePanel(); },
    setWorkChunk: function (v) { cfg.workChunk = !!v; saveCfg(); updatePanel(); },

    get scope() { return scopeMap; },
    applyGuard: applyGuard,
    setLang: function (v) { cfg.lang = v === 'en' ? 'en' : 'ru'; saveCfg(); applyLang(); },
    dodge: function () { return dodge(false); },
    get log() { return log; },
    get dl() { return dlCount; }
  };

  var PRESETS = ['claude-opus-4-5', 'claude-opus-5-5', 'claude-opus-5-6', 'claude-sonnet-4-5'];
  var POS_KEY = 'otterForcerPos';

  function shortModel(m) { return String(m).replace(/^claude-/, ''); }

  function loadPos() {
    try {
      var p = JSON.parse(localStorage.getItem(POS_KEY) || 'null');
      if (p && typeof p.x === 'number' && typeof p.y === 'number') return p;
    } catch (e) {}
    return null;
  }
  function savePos(p) { try { localStorage.setItem(POS_KEY, JSON.stringify(p)); } catch (e) {} }

  var OF_STYLE = [
    '#ofWrap{font:13px/1.45 "Segoe UI",system-ui,sans-serif;color:#e6f0ff;width:300px;}',
    '#ofWin{background:linear-gradient(165deg,rgba(15,23,42,.97),rgba(7,11,22,.97));',
    'border:1px solid rgba(96,165,250,.45);border-radius:16px;padding:12px 14px;',
    'box-shadow:0 0 26px rgba(37,99,235,.35),0 16px 48px rgba(0,0,0,.55),',
    'inset 0 1px 0 rgba(255,255,255,.08);}',
    '#ofHead{display:flex;align-items:center;gap:8px;cursor:grab;user-select:none;',
    'touch-action:none;}',
    '#ofVer{margin-left:auto;font:700 9px ui-monospace,monospace;color:#8ec9ff;',
    'background:rgba(59,130,246,.16);border:1px solid rgba(96,165,250,.5);',
    'border-radius:6px;padding:2px 6px;letter-spacing:.08em;flex:none;}',
    '#ofHead.drag,#ofBar.drag{cursor:grabbing;}',
    '#ofTitle{font:700 13px system-ui;background:linear-gradient(90deg,#9cd1ff,#60a5fa,#3b82f6);',
    '-webkit-background-clip:text;background-clip:text;color:transparent;letter-spacing:.03em;}',
    '.ofChip{font:600 10px ui-monospace,monospace;padding:2px 8px;border-radius:999px;',
    'background:linear-gradient(135deg,#3b82f6 55%,#1e40af 100%);color:#04101f;',
    'box-shadow:0 0 14px rgba(59,130,246,.6);white-space:nowrap;}',
    '.ofChip.off{background:linear-gradient(135deg,#8b9bb4,#475569);color:#0b1220;',
    'box-shadow:0 0 10px rgba(100,116,139,.5);}',
    '#ofFold{font:700 13px system-ui;background:none;border:none;color:#7d97c4;',
    'cursor:pointer;padding:2px 6px;border-radius:6px;line-height:1;}',
    '#ofFold:hover{color:#fff;background:rgba(96,165,250,.15);}',
    '#ofTop{display:flex;gap:6px;align-items:center;margin-top:8px;',
    'flex-wrap:nowrap;}',
    '#ofTop a{color:#cfe6ff;font:700 11px system-ui;text-decoration:none;',
    'background:rgba(10,17,32,.65);border:1px solid rgba(96,165,250,.35);',
    'border-radius:7px;padding:3px 8px;white-space:nowrap;flex:none;}',
    '#ofTop a:hover{color:#fff;border-color:rgba(147,197,253,.8);',
    'background:rgba(59,130,246,.25);}',
    '#ofLang{margin-left:auto;display:flex;gap:4px;flex:none;}',
    '#ofLang button{font:700 10px system-ui;padding:3px 7px;border-radius:7px;',
    'border:1px solid #3b5378;background:transparent;color:#7d97c4;cursor:pointer;}',
    '#ofLang button.on{background:linear-gradient(135deg,#9cd1ff,#2563eb);',
    'color:#04101f;border-color:transparent;box-shadow:0 0 10px rgba(59,130,246,.5);}',
    '#ofBody{margin-top:10px;}',
    '#ofWin label{display:block;margin:7px 0 2px;font-size:12px;color:#a9c2e8;}',
    '#ofWin select{width:100%;box-sizing:border-box;border-radius:10px;',
    'background:#0a1120;color:#e6f0ff;border:1px solid #274069;padding:6px 8px;',
    'font:12px system-ui;}',
    '#ofWin select:focus{outline:none;border-color:#60a5fa;',
    'box-shadow:0 0 0 3px rgba(96,165,250,.22),0 0 16px rgba(59,130,246,.35);}',
    '#of-enabled{position:absolute;opacity:0;width:0;height:0;}',
    '.ofSwitch{display:inline-block;width:34px;height:18px;border-radius:999px;',
    'background:#274069;position:relative;transition:all .2s ease;flex:none;',
    'vertical-align:middle;}',
    '.ofSwitch::after{content:"";position:absolute;width:14px;height:14px;',
    'border-radius:50%;background:#7d97c4;top:2px;left:2px;transition:all .2s ease;}',
    '#of-enabled:checked + .ofSwitch,',
    '#of-dlfix:checked + .ofSwitch,#of-filefix:checked + .ofSwitch,',
    '#of-workunlimit:checked + .ofSwitch{',
    'background:linear-gradient(135deg,#9cd1ff,#2563eb);box-shadow:0 0 12px rgba(59,130,246,.6);}',
    '#of-enabled:checked + .ofSwitch::after,',
    '#of-dlfix:checked + .ofSwitch::after,#of-filefix:checked + .ofSwitch::after,',
    '#of-workunlimit:checked + .ofSwitch::after{left:18px;background:#04101f;}',
    '#of-dlfix,#of-filefix,#of-workunlimit,#of-workchunk{position:absolute;opacity:0;width:0;height:0;}',
    '#of-workchunk:checked + .ofSwitch{',
    'background:linear-gradient(135deg,#9cd1ff,#2563eb);box-shadow:0 0 12px rgba(59,130,246,.6);}',
    '#of-workchunk:checked + .ofSwitch::after{left:18px;background:#04101f;}',
    '#ofWin label#ofEnLine,#ofWin label#ofDlLine,#ofWin label#ofFileLine,#ofWin label#ofWorkLine,#ofWin label#ofChunkLine{display:flex;',
    'gap:8px;align-items:center;margin-top:9px;font-size:12px;color:#a9c2e8;position:relative;}',
    '#ofInfo,#ofInfoChunk{flex:none;width:15px;height:15px;line-height:13px;text-align:center;',
    'border:1px solid #60a5fa;border-radius:50%;color:#8ec9ff;cursor:help;',
    'font:700 10px system-ui;}',
    '#ofTip,#ofTipChunk{display:none;position:absolute;right:0;bottom:calc(100% + 5px);width:230px;',
    'background:rgba(8,14,28,.98);border:1px solid rgba(96,165,250,.55);border-radius:9px;',
    'padding:7px 9px;font-size:11px;line-height:1.4;color:#cfe6ff;z-index:5;',
    'box-shadow:0 6px 18px rgba(0,0,0,.5);}',
    '#ofInfo:hover + #ofTip,#ofInfoChunk:hover + #ofTipChunk,#ofTip.show,#ofTipChunk.show{display:block;}',
    '#ofStatus{display:block;margin-top:9px;font-size:11px;',
    'background:rgba(8,14,28,.96);border:1px solid rgba(96,165,250,.55);',
    'border-radius:10px;padding:6px 10px;color:#cfe6ff;white-space:pre-wrap;',
    'box-shadow:0 0 16px rgba(37,99,235,.35);}',
    '#ofBar{display:flex;gap:8px;align-items:center;cursor:grab;user-select:none;touch-action:none;}',
    '#ofBar[hidden],#ofWin[hidden]{display:none !important;}',
    '#ofOpen{font:700 12px system-ui;padding:8px 14px;border-radius:10px;',
    'cursor:pointer;letter-spacing:.02em;background:linear-gradient(135deg,#8ec9ff 0%,',
    '#3b82f6 55%,#1e40af 100%);color:#04101f;border:none;',
    'box-shadow:0 0 18px rgba(59,130,246,.65),0 4px 16px rgba(0,0,0,.45),',
    'inset 0 1px 0 rgba(255,255,255,.55);}',
    '#ofOpen:hover{filter:brightness(1.12);}',
    '#ofHint{font-size:10px;color:#6b83ab;margin-top:6px;}'
  ].join('');

  var OF_MARKUP = [
    '<div id="ofWrap">',
    '<div id="ofBar" hidden title="Потяни, чтобы перенести"><button id="ofOpen">Otter Opus</button>',
    '<span class="ofChip" id="ofChipBar"></span></div>',
    '<div id="ofWin">',
    '<div id="ofHead" title="Потяни, чтобы перенести окно">',
    '<span id="ofTitle">Otter Opus</span>',
    '<span class="ofChip" id="ofChipHead"></span>',
    '<span id="ofVer">v1</span>',
    '<button id="ofFold" title="Свернуть">–</button>',
    '</div>',
    '<div id="ofTop">',
    '<a id="ofCtTg" href="https://t.me/abuse_xlx" target="_blank" rel="noopener noreferrer">@abuse_xlx</a>',
    '<a id="ofCtCh" href="https://t.me/+Gpq40vzLzQFlOGNi" target="_blank" rel="noopener noreferrer">тгк</a>',
    '<span id="ofLang"><button id="ofLangRu">RU</button><button id="ofLangEn">EN</button></span>',
    '</div>',
    '<div id="ofBody">',
    '<label><span id="ofLblModel">Модель</span><select id="of-model">' +
    PRESETS.map(function (p) { return '<option value="' + p + '">' + p + '</option>'; }).join('') +
    '</select></label>',
    '<label><span id="ofLblEffort">reasoningEffort</span><select id="of-effort"><option>low</option><option>medium</option><option>high</option><option>xhigh</option><option>max</option></select></label>',
    '<label id="ofEnLine"><input type="checkbox" id="of-enabled"><span class="ofSwitch"></span><span class="ofTxt" id="ofTxtForce">форс включён</span></label>',
    '<label id="ofDlLine"><input type="checkbox" id="of-dlfix"><span class="ofSwitch"></span><span class="ofTxt" id="ofTxtDl">Download = сохранить</span><span id="ofInfo">i</span><span id="ofTip"></span></label>',
    '<label id="ofFileLine"><input type="checkbox" id="of-filefix"><span class="ofSwitch"></span><span class="ofTxt" id="ofTxtFile">вложения: без фильтра</span></label>',
    '<label id="ofWorkLine"><input type="checkbox" id="of-workunlimit"><span class="ofSwitch"></span><span class="ofTxt" id="ofTxtWork">Work без лимита</span></label>',
    '<label id="ofChunkLine"><input type="checkbox" id="of-workchunk"><span class="ofSwitch"></span><span class="ofTxt" id="ofTxtChunk">Work: запись частями</span><span id="ofInfoChunk">i</span><span id="ofTipChunk"></span></label>',

    '<span id="ofStatus"></span>',
    '<div id="ofHint">окно таскается за заголовок · позиция запоминается</div>',
    '</div></div></div>'
  ].join('');

  function applyLang() {
    var root = document.getElementById('__otter_forcer_panel');
    if (!root || !root.shadowRoot) return;
    var sr = root.shadowRoot;
    function set(id, key) {
      var el = sr.getElementById(id);
      if (el) el.textContent = T(key);
    }
    set('ofLblModel', 'model');
    set('ofLblEffort', 'effort');
    set('ofTxtForce', 'force');
    set('ofTxtDl', 'dl');
    set('ofTip', 'dlTip');
    set('ofTipChunk', 'chunkTip');
    set('ofTxtFile', 'file');
    set('ofTxtWork', 'work');
    set('ofTxtChunk', 'chunk');

    set('ofHint', 'hint');
    set('ofCtTg', 'ctTg');
    set('ofCtCh', 'ctCh');
    var fold = sr.getElementById('ofFold');
    if (fold) fold.title = T('fold');
    var ru = sr.getElementById('ofLangRu');
    var en = sr.getElementById('ofLangEn');
    if (ru) ru.className = cfg.lang === 'ru' ? 'on' : '';
    if (en) en.className = cfg.lang === 'en' ? 'on' : '';
    updatePanel();
  }

  function updatePanel() {
    var root = document.getElementById('__otter_forcer_panel');
    if (!root || !root.shadowRoot) return;
    var sr = root.shadowRoot;
    var sel = sr.getElementById('of-model');
    var eff = sr.getElementById('of-effort');
    var en = sr.getElementById('of-enabled');
    var st = sr.getElementById('ofStatus');
    var chipH = sr.getElementById('ofChipHead');
    var chipB = sr.getElementById('ofChipBar');
    if (sel) {
      var known = PRESETS.indexOf(cfg.model) >= 0;
      var ex = sr.getElementById('of-model-extra');
      if (!known) {
        if (!ex) {
          ex = document.createElement('option');
          ex.id = 'of-model-extra';
          sel.appendChild(ex);
        }
        ex.value = cfg.model;
        ex.textContent = cfg.model + ' ' + T('cur');
        sel.value = cfg.model;
      } else {
        if (ex) ex.remove();
        sel.value = cfg.model;
      }
    }
    if (eff) eff.value = cfg.effort;
    if (en) en.checked = cfg.enabled;
    var chip = (cfg.enabled ? 'ON · ' : 'OFF · ') + shortModel(cfg.model);
    [chipH, chipB].forEach(function (c) {
      if (!c) return;
      c.textContent = chip;
      c.className = 'ofChip' + (cfg.enabled ? '' : ' off');
    });
    if (st) {
      var last = log[log.length - 1];
      var warn = (lastHistMsgs.length && isStub(lastHistMsgs[0])) ? T('warn') : '';
      st.textContent = (cfg.enabled
        ? fmt('stOn', { m: cfg.model, e: cfg.effort, n: log.length }) +
          (last ? fmt('stLast', { t: new Date(last.t).toLocaleTimeString() }) : '')
        : T('stOff')) + warn +
        (dlCount ? fmt('stSaved', { n: dlCount }) : '');
    }
    var adl = sr.getElementById('of-dlfix');
    if (adl) adl.checked = cfg.dlFix;
    var afl = sr.getElementById('of-filefix');
    if (afl) afl.checked = cfg.fileFix;
    var awu = sr.getElementById('of-workunlimit');
    if (awu) awu.checked = cfg.workUnlimit;
    var awc = sr.getElementById('of-workchunk');
    if (awc) awc.checked = cfg.workChunk;
  }

  function buildPanel() {
    if (window !== window.top) return;
    if (document.getElementById('__otter_forcer_panel')) return;
    var host = document.createElement('div');
    host.id = '__otter_forcer_panel';
    host.style.cssText = 'position:fixed;z-index:2147483647;';
    var p = loadPos();
    if (p) {
      host.style.left = p.x + 'px';
      host.style.top = p.y + 'px';
    } else {
      host.style.right = '14px';
      host.style.bottom = '14px';
    }
    var sr = host.attachShadow({ mode: 'open' });
    sr.innerHTML = '<style>' + OF_STYLE + '</style>' + OF_MARKUP;
    document.documentElement.appendChild(host);

    sr.getElementById('of-model').addEventListener('change', function (e) {
      window.__otterForcer.setModel(e.target.value);
    });
    sr.getElementById('of-effort').addEventListener('change', function (e) {
      window.__otterForcer.setEffort(e.target.value);
    });
    sr.getElementById('of-enabled').addEventListener('change', function (e) {
      window.__otterForcer.setEnabled(e.target.checked);
    });
    sr.getElementById('of-dlfix').addEventListener('change', function (e) {
      window.__otterForcer.setDlFix(e.target.checked);
    });
    sr.getElementById('of-workunlimit').addEventListener('change', function (e) {
      window.__otterForcer.setWorkUnlimit(e.target.checked);
    });
    sr.getElementById('of-workchunk').addEventListener('change', function (e) {
      window.__otterForcer.setWorkChunk(e.target.checked);
    });

    sr.getElementById('of-filefix').addEventListener('change', function (e) {
      window.__otterForcer.setFileFix(e.target.checked);
    });
    sr.getElementById('ofLangRu').addEventListener('click', function () {
      window.__otterForcer.setLang('ru');
    });
    sr.getElementById('ofLangEn').addEventListener('click', function () {
      window.__otterForcer.setLang('en');
    });
    sr.getElementById('ofInfo').addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      sr.getElementById('ofTip').classList.toggle('show');
    });
    sr.getElementById('ofInfoChunk').addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      sr.getElementById('ofTipChunk').classList.toggle('show');
    });

    var win = sr.getElementById('ofWin');
    var bar = sr.getElementById('ofBar');
    sr.getElementById('ofFold').addEventListener('click', function () {
      win.hidden = true;
      bar.hidden = false;
    });
    sr.getElementById('ofOpen').addEventListener('click', function () {
      win.hidden = false;
      bar.hidden = true;
    });

    function bindDrag(el) {
      el.addEventListener('pointerdown', function (ev) {
        if (ev.button !== 0) return;
        var r = host.getBoundingClientRect();
        var ox = ev.clientX - r.left;
        var oy = ev.clientY - r.top;
        var sx = ev.clientX;
        var sy = ev.clientY;
        var moved = false;
        var done = false;
        el.classList.add('drag');
        function mv(e2) {
          if (!moved) {
            if (Math.abs(e2.clientX - sx) + Math.abs(e2.clientY - sy) < 4) return;
            moved = true;
            try { el.setPointerCapture(e2.pointerId); } catch (e) {}
          }
          var x = Math.max(0, Math.min(window.innerWidth - 60, e2.clientX - ox));
          var y = Math.max(0, Math.min(window.innerHeight - 40, e2.clientY - oy));
          host.style.left = x + 'px';
          host.style.top = y + 'px';
          host.style.right = 'auto';
          host.style.bottom = 'auto';
        }
        function up() {
          if (done) return;
          done = true;
          el.classList.remove('drag');
          el.removeEventListener('pointermove', mv);
          el.removeEventListener('pointerup', up);
          el.removeEventListener('pointercancel', up);
          el.removeEventListener('lostpointercapture', up);
          if (moved) {
            savePos({ x: parseInt(host.style.left, 10) || 0, y: parseInt(host.style.top, 10) || 0 });
            var upT = Date.now();
            var stopper = function (ce) {
              el.removeEventListener('click', stopper, true);
              if (Date.now() - upT > 400) return;
              ce.stopPropagation();
              ce.preventDefault();
            };
            el.addEventListener('click', stopper, true);
          }
        }
        el.addEventListener('pointermove', mv);
        el.addEventListener('pointerup', up);
        el.addEventListener('pointercancel', up);
        el.addEventListener('lostpointercapture', up);
      });
    }
    bindDrag(sr.getElementById('ofHead'));
    bindDrag(bar);

    applyLang();
    updatePanel();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', buildPanel);
  else buildPanel();
  watchLimits();
  shadowWatch();
  hookPackEvents();
})();