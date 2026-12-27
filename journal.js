// 相約奧捷：旅途相簿與旅遊書
// - 照片以「原始檔案」存在瀏覽器的 IndexedDB（不壓縮、不重新編碼，畫質不變）
// - 每個人可在自己的手機寫「見聞」、拍照，並標示是誰記錄的
// - 以 JSON 檔分享給親友，對方匯入後自動合併、略過重複，可一直累加
// - 合併後可產出旅遊書：文字後標（誰說的）、照片後標（誰拍的）
(function () {
  'use strict';
  if (typeof DAYS === 'undefined') return;

  var DB_NAME = 'ac-journal', STORE = 'items', FORMAT = 'austria-czech-xmas-album';
  var LS_AUTHOR = 'acj-author', LS_LAST = 'acj-last-export', LS_BOOK = 'acj-book-title';
  var TRIP_YEAR = 2026;
  var isTouch = window.matchMedia('(pointer:coarse)').matches || /iPhone|iPad|Android/i.test(navigator.userAgent);

  /* ---------------- 小工具 ---------------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function uid(p) { return (p || 'p') + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function mb(n) { return n >= 1073741824 ? (n / 1073741824).toFixed(1) + ' GB' : n >= 1048576 ? (n / 1048576).toFixed(n > 1e8 ? 0 : 1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function localStamp(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function niceTime(s) { var m = String(s || '').match(/^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)/); return m ? (+m[2]) + '/' + (+m[3]) + ' ' + m[4] + ':' + m[5] : ''; }
  function hhmm(s) { var m = String(s || '').match(/[ T](\d\d:\d\d)/); return m ? m[1] : ''; }
  function author() { return lsGet(LS_AUTHOR, ''); }
  function curDay() { return DAYS[currentDayIdx]; }
  function dayById(id) { for (var i = 0; i < DAYS.length; i++) if (DAYS[i].id === id) return DAYS[i]; return null; }
  function dayDate(d) { var m = String(d.title || '').match(/(\d{1,2})\/(\d{1,2})/); return m ? (+m[1]) + '/' + (+m[2]) : ''; }
  var DATE2DAY = {};
  DAYS.forEach(function (d) { var m = String(d.title || '').match(/(\d{1,2})\/(\d{1,2})/); if (m) DATE2DAY[TRIP_YEAR + '-' + pad(+m[1]) + '-' + pad(+m[2])] = d.id; });
  function isPhoto(r) { return r.kind !== 'note'; }
  // 照片依「拍攝日期」歸到那一天（例如同一間飯店住三晚，每天拍的照片分開放）；沒有可用日期時才用新增時選的日子
  // 照片放在哪一天：自己選過的日子優先；沒有特別選、而且照片本身有拍攝日期（EXIF）時，才依拍攝日期自動歸到那一天
  function effDay(r) { if (isPhoto(r) && !r.dayPicked && r.exif && r.takenAt) { var d = DATE2DAY[String(r.takenAt).slice(0, 10)]; if (d) return d; } return r.day; }
  function isNote(r) { return r.kind === 'note'; }
  // 自己的紀錄（mine）不必每次署名，名字在匯出 JSON 時才填，並套用到所有自己的紀錄
  function who(r) { return r.mine ? (author() || '我') : (r.author || '未署名'); }

  /* ---------------- IndexedDB ---------------- */
  var dbp = null;
  function db() {
    if (!dbp) {
      var p = dbp = new Promise(function (res, rej) {
        var r = indexedDB.open(DB_NAME, 1);
        r.onupgradeneeded = function () { var d = r.result; if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE, { keyPath: 'id' }); };
        r.onsuccess = function () {
          var d = r.result, drop = function () { if (dbp === p) dbp = null; };
          d.onclose = drop;   // 手機切到背景時，系統可能會關掉連線
          d.onversionchange = function () { d.close(); drop(); };
          res(d);
        };
        r.onerror = function () { rej(r.error); };
      });
      p.catch(function () { if (dbp === p) dbp = null; });   // 開啟失敗不要記住，下次重新開
    }
    return dbp;
  }
  function wait(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }
  function isQuota(e) { return !!e && (e.name === 'QuotaExceededError' || /quota/i.test(e.message || '')); }
  // 執行一次資料庫動作；連線壞掉時換新連線再試一次（同一筆紀錄重寫不會重複）
  function tx(mode, fn) {
    var run = function () {
      return db().then(function (d) {
        return new Promise(function (res, rej) {
          var t = d.transaction(STORE, mode), q = fn(t.objectStore(STORE));
          t.oncomplete = function () { res(q && q.result); };
          t.onerror = function () { rej(t.error || new Error('error')); };
          t.onabort = function () { rej(t.error || new Error('abort')); };
        });
      });
    };
    return run().catch(function (e) {
      if (isQuota(e)) throw e;
      dbp = null;
      return wait(300).then(run);
    });
  }
  function dbAll() { return tx('readonly', function (s) { return s.getAll(); }).then(function (r) { return r || []; }); }
  function dbPut(recs) { return tx('readwrite', function (s) { recs.forEach(function (r) { s.put(r); }); }); }
  function dbDel(id) { return tx('readwrite', function (s) { s.delete(id); }); }

  var ALL = [];
  var thumbURL = {};
  function tURL(r) { if (!thumbURL[r.id]) thumbURL[r.id] = URL.createObjectURL(r.thumb || r.blob); return thumbURL[r.id]; }
  function forget(id) { if (thumbURL[id]) { URL.revokeObjectURL(thumbURL[id]); delete thumbURL[id]; } }
  // 行程改名後，舊照片和見聞自動跟著新名稱（只在顯示時對應，不改動原始紀錄）
  var RENAMED = { '啤酒風味餐': '捷克百威啤酒午餐' };
  function reload() { return dbAll().then(function (rows) { rows.forEach(function (r) { if (RENAMED[r.place]) r.place = RENAMED[r.place]; }); ALL = rows; }); }
  function byTime(a, b) { return (a.takenAt || '').localeCompare(b.takenAt || '') || (a.addedAt || '').localeCompare(b.addedAt || ''); }
  function photos() { return ALL.filter(isPhoto); }

  /* ---------------- EXIF 拍攝時間 ---------------- */
  function exifDate(blob) {
    if (!/jpe?g/i.test(blob.type || '') && !/\.jpe?g$/i.test(blob.name || '')) return Promise.resolve(null);
    return blob.slice(0, 196608).arrayBuffer().then(function (buf) {
      var v = new DataView(buf);
      if (v.byteLength < 4 || v.getUint16(0) !== 0xFFD8) return null;
      var off = 2;
      while (off + 10 < v.byteLength) {
        var mk = v.getUint16(off), len = v.getUint16(off + 2);
        if (mk === 0xFFE1 && v.getUint32(off + 4) === 0x45786966) return readTiff(v, off + 10);
        if ((mk & 0xFF00) !== 0xFF00) break;
        off += 2 + len;
      }
      return null;
    }).catch(function () { return null; });
  }
  function readTiff(v, t) {
    try {
      var le = v.getUint16(t) === 0x4949;
      var u16 = function (o) { return v.getUint16(o, le); }, u32 = function (o) { return v.getUint32(o, le); };
      var scan = function (ifd, want) { var n = u16(ifd), f = {}; for (var i = 0; i < n; i++) { var e = ifd + 2 + i * 12; if (e + 12 > v.byteLength) break; if (want.indexOf(u16(e)) >= 0) f[u16(e)] = e; } return f; };
      var str = function (e) { var c = u32(e + 4), o = c > 4 ? t + u32(e + 8) : e + 8, s = ''; for (var i = 0; i < c - 1 && o + i < v.byteLength; i++) s += String.fromCharCode(v.getUint8(o + i)); return s; };
      var f0 = scan(t + u32(t + 4), [0x8769, 0x0132]), dt = null;
      if (f0[0x8769]) { var f1 = scan(t + u32(f0[0x8769] + 8), [0x9003, 0x9004]); if (f1[0x9003] || f1[0x9004]) dt = str(f1[0x9003] || f1[0x9004]); }
      if (!dt && f0[0x0132]) dt = str(f0[0x0132]);
      var m = dt && dt.match(/^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d)/);
      return m ? m[1] + '-' + m[2] + '-' + m[3] + ' ' + m[4] + ':' + m[5] : null;
    } catch (e) { return null; }
  }

  /* ---------------- 縮圖（只用於畫面瀏覽，原圖完全不動） ---------------- */
  function makeThumb(blob) {
    return new Promise(function (res) {
      var u = URL.createObjectURL(blob), img = new Image(), over = false;
      var fin = function (b) { if (over) return; over = true; clearTimeout(tm); URL.revokeObjectURL(u); img.onload = img.onerror = null; img.src = ''; res(b || null); };
      var tm = setTimeout(function () { fin(null); }, 20000);   // 解不開的照片不要一直卡住
      img.onload = function () {
        try {
          var k = Math.min(1, 480 / Math.max(img.naturalWidth, img.naturalHeight));
          var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          c.toBlob(function (b) { c.width = c.height = 0; fin(b); }, 'image/jpeg', 0.82);
        } catch (e) { fin(null); }
      };
      img.onerror = function () { fin(null); };
      img.src = u;
    });
  }

  /* ---------------- 下載／存到相簿 ---------------- */
  var EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/heic': 'heic', 'image/heif': 'heif', 'image/webp': 'webp', 'image/gif': 'gif' };
  function safe(s) { return String(s || '').replace(/[\\/:*?"<>|\s]+/g, '').slice(0, 24); }
  function fileName(r, i) {
    var ext = EXT[r.type] || ((r.name || '').split('.').pop() || 'jpg').toLowerCase();
    var time = (r.takenAt || '').replace(/[-: ]/g, '').slice(4, 12);
    return ['奧捷', 'Day' + r.day, safe(r.place), safe(r.mine ? author() : r.author), time || String(i + 1)].filter(Boolean).join('_') + '.' + ext;
  }
  function downloadFiles(files) {
    var one = function (f) {
      var a = document.createElement('a'), u = URL.createObjectURL(f);
      a.href = u; a.download = f.name; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 300000);
    };
    files.forEach(function (f, i) { if (i === 0) one(f); else setTimeout(function () { one(f); }, i * 400); });   // 第一個檔案立刻下載，避免被瀏覽器擋
  }
  // 手機：叫出系統分享選單（可「儲存影像」到相簿）；電腦：直接下載原始檔
  // 照片：手機上用分享選單（可直接存到相簿）；PDF、ZIP 等大檔案一律直接下載（分享選單常因檔案太大而失敗）
  function saveFiles(files, okMsg, retried) {
    var allImg = files.every(function (f) { return /^image\//.test(f.type); });
    var total = files.reduce(function (a, f) { return a + (f.size || 0); }, 0);
    if (isTouch && allImg && total < 40 * 1048576 && navigator.canShare && navigator.share) {
      var ok = false; try { ok = navigator.canShare({ files: files }); } catch (e) {}
      if (ok) {
        navigator.share({ files: files }).catch(function (e) {
          if (e && e.name === 'AbortError') return;
          if (e && e.name === 'NotAllowedError' && !retried) { toast('再按一次就能儲存', { label: '儲存', fn: function () { saveFiles(files, okMsg, true); } }); return; }
          downloadFiles(files); toast(okMsg);
        });
        return;
      }
    }
    downloadFiles(files); toast((okMsg || '已開始下載') + (allImg ? '' : '，可在「下載」或「檔案」App 找到'));
  }
  function saveRecords(recs) {
    var files = recs.map(function (r, i) { return new File([r.blob], fileName(r, i), { type: r.type || r.blob.type || 'image/jpeg' }); });
    saveFiles(files, '已開始下載 ' + files.length + ' 張原圖');
  }

  /* ---------------- 提示訊息 ---------------- */
  var toastEl = null, toastT = 0;
  function toast(msg, action) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'jr-toast'; document.body.appendChild(toastEl); }
    toastEl.innerHTML = '<span>' + esc(msg) + '</span>' + (action ? '<button type="button">' + esc(action.label) + '</button>' : '');
    if (action) toastEl.querySelector('button').onclick = function () { toastEl.classList.remove('show'); action.fn(); };
    clearTimeout(toastT);
    requestAnimationFrame(function () { toastEl.classList.add('show'); });
    toastT = setTimeout(function () { toastEl.classList.remove('show'); }, action ? 7000 : 3200);
  }

  /* ---------------- 底部面板 ---------------- */
  function unlock() { if (!document.querySelector('.jr-overlay,.jr-lb,.jr-book')) document.body.classList.remove('jr-lock'); }
  function openSheet(title, html, onClose) {
    var ov = document.createElement('div');
    ov.className = 'jr-overlay';
    ov.style.setProperty('--day-color', curDay().color);
    ov.innerHTML = '<div class="jr-sheet" role="dialog" aria-modal="true"><div class="jr-grab"></div><div class="jr-sheet-head"><h3>' + esc(title) + '</h3><button class="jr-x" type="button" aria-label="關閉">✕</button></div><div class="jr-sheet-body">' + html + '</div></div>';
    document.body.appendChild(ov); document.body.classList.add('jr-lock');
    requestAnimationFrame(function () { ov.classList.add('show'); });
    var closed = false;
    function close() { if (closed) return; closed = true; ov.classList.remove('show'); setTimeout(function () { ov.remove(); unlock(); }, 200); if (onClose) onClose(); }
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    ov.querySelector('.jr-x').onclick = close;
    ov.close = close;
    return ov;
  }

  /* ---------------- 地點 ---------------- */
  function placesOf(day) {
    var out = [];
    day.stops.forEach(function (s, i) { out.push({ name: s.name, label: (i + 1) + '. ' + s.name, kind: 'stop', n: i + 1 }); });
    day.meals.forEach(function (m) { out.push({ name: m.name, label: '🍽 ' + m.name, kind: 'meal' }); });
    [day.hotel, day.altHotel].filter(Boolean).forEach(function (h) { if (!h.skipBounds) out.push({ name: h.name, label: '🏨 ' + h.name, kind: 'hotel' }); });
    return out;
  }

  // 「哪一天／在哪裡／拍攝者」共用選擇器
  function pickerHTML(authorLabel) {
    return '<div class="jr-label">哪一天</div><div class="jr-chips jr-days" data-k="days"></div><div class="jr-hint" data-k="dayhint"></div>' +
      '<div data-k="placewrap"><div class="jr-label">在哪裡</div><div class="jr-chips" data-k="places"></div>' +
      '<input class="jr-input" data-k="custom" placeholder="輸入地點，例如：南鑼鼓巷" style="display:none;margin-top:10px;"></div>' +
      '';
  }
  function bindPicker(sheet, st) {
    var K = function (k) { return sheet.querySelector('[data-k="' + k + '"]'); };
    function drawDays() {
      var h = '';
      if (st.autoDays && st.autoDays.length > 1) h += '<button class="jr-chip' + (st.auto ? ' on' : '') + '" data-d="auto" type="button">📅 依拍攝日期</button>';
      DAYS.forEach(function (d) { h += '<button class="jr-chip' + (!st.auto && st.day === d.id ? ' on' : '') + '" data-d="' + d.id + '" type="button" style="--day-color:' + d.color + '">' + esc(d.label) + '<small>' + dayDate(d) + '</small></button>'; });
      K('days').innerHTML = h;
      $$('.jr-chip', K('days')).forEach(function (b) {
        b.onclick = function () {
          if (b.dataset.d === 'auto') st.auto = true;
          else { st.auto = false; st.manual = true; st.day = +b.dataset.d; if (!placesOf(dayById(st.day)).some(function (x) { return x.name === st.place; }) && !st.customOpen) st.place = ''; }
          drawDays(); drawPlaces();
        };
      });
      K('dayhint').textContent = st.auto ? '照片拍攝於不同天，會依拍攝日期自動放到 ' + st.autoDays.map(function (id) { return 'Day ' + id; }).join('、') + '。' : '';
      K('placewrap').style.display = st.auto ? 'none' : '';
      var on = K('days').querySelector('.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
    function drawPlaces() {
      var d = dayById(st.day); if (!d) return;
      var list = placesOf(d);
      if (st.place && !list.some(function (x) { return x.name === st.place; })) st.customOpen = true;
      var h = list.map(function (x) { return '<button class="jr-chip' + (!st.customOpen && st.place === x.name ? ' on' : '') + '" data-p="' + esc(x.name) + '" type="button" style="--day-color:' + d.color + '">' + esc(x.label) + '</button>'; }).join('');
      h += '<button class="jr-chip' + (st.customOpen ? ' on' : '') + '" data-p="__c" type="button" style="--day-color:' + d.color + '">✏️ 其他地點</button>';
      h += '<button class="jr-chip' + (!st.customOpen && !st.place ? ' on' : '') + '" data-p="" type="button" style="--day-color:#8B5E34">不指定</button>';
      K('places').innerHTML = h;
      var ci = K('custom'); ci.style.display = st.customOpen ? '' : 'none'; if (st.customOpen && !ci.value) ci.value = st.place;
      $$('.jr-chip', K('places')).forEach(function (b) {
        b.onclick = function () {
          if (b.dataset.p === '__c') { st.customOpen = true; st.place = ci.value.trim(); drawPlaces(); K('custom').focus(); return; }
          st.customOpen = false; st.place = b.dataset.p; drawPlaces();
        };
      });
    }
    K('custom').addEventListener('input', function (e) { st.place = e.target.value.trim(); });
    return {
      redraw: function () { drawDays(); drawPlaces(); },
      place: function () { return st.auto ? '' : (st.customOpen ? K('custom').value.trim() : st.place); }
    };
  }

  /* ---------------- 新增照片 ---------------- */
  var fileInput = null;
  // 每次都用全新的選檔元件，避免清空舊元件時，前一批照片跟著失效
  function askFiles(cb) {
    if (fileInput) fileInput.remove();
    var inp = fileInput = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = true; inp.style.display = 'none';
    document.body.appendChild(inp);
    inp.addEventListener('change', function () {
      var all = Array.prototype.slice.call(inp.files || []);
      // 有些手機（尤其是雲端相簿）不會提供檔案類型，這種也收下
      var files = all.filter(function (f) { return !f.type || /^image\//.test(f.type) || /\.(jpe?g|png|heic|heif|webp|gif|avif)$/i.test(f.name); });
      if (files.length < all.length) toast('略過 ' + (all.length - files.length) + ' 個不是照片的檔案');
      if (files.length) cb(files);
    });
    inp.click();
  }
  function pickPhotos(p) { askFiles(function (files) { openAddPhotos(files, p || null); }); }

  // 把照片完整讀進來再存：雲端照片會在這時下載；讀不到就重試
  function readFile(f) {
    var once = function () {
      return new Promise(function (res, rej) {
        var fr = new FileReader(), tm = setTimeout(function () { rej(new Error('timeout')); try { fr.abort(); } catch (e) {} }, 60000);
        fr.onload = function () { clearTimeout(tm); if (fr.result && fr.result.byteLength) res(new Blob([fr.result], { type: f.type || 'image/jpeg' })); else rej(new Error('empty')); };
        fr.onerror = function () { clearTimeout(tm); rej(fr.error || new Error('read')); };
        fr.readAsArrayBuffer(f);
      }).catch(function (e) { throw { acRead: true, name: e && e.name, message: e && e.message }; });
    };
    return once().catch(function (e) { if (e.message === 'timeout') throw e; return wait(600).then(once); });
  }

  function openAddPhotos(files, p) {
    var mk = function (f) { return { file: f, url: '', thumb: null, taken: null, ready: false, bad: false }; };
    var items = files.map(mk), closed = false, saving = false, queue = Promise.resolve();
    var st = { day: p && p.day ? p.day : curDay().id, place: p && p.place ? p.place : '', auto: false, autoDays: null };
    var html = '<div class="jr-previews" data-k="prev"></div>' + pickerHTML('拍攝者') +
      '<div class="jr-label">照片說明（可不填）</div><textarea class="jr-textarea" data-k="note" placeholder="這組照片想說的話：天氣、心情、好吃的…">' + esc(p && p.note ? p.note : '') + '</textarea><div class="jr-hint">一次選多張時，說明只會記一次</div>' +
      '<div class="jr-upmsg" data-k="msg" role="status"></div><div class="jr-actions"><button class="jr-btn primary" data-k="save" type="button">儲存</button></div>' +
      '<div class="jr-hint" style="text-align:center;margin-top:10px;">照片以原始畫質保存在這支手機的瀏覽器裡</div>';
    var sheet = openSheet('新增照片', html, function () { closed = true; items.forEach(function (it) { if (it.url) URL.revokeObjectURL(it.url); }); });
    var pk = bindPicker(sheet, st), saveBtn = sheet.querySelector('[data-k="save"]');

    function drawPrev() {
      var box = sheet.querySelector('[data-k="prev"]');
      // 只顯示小縮圖；直接顯示多張原圖會讓手機記憶體不足而閃退
      box.innerHTML = items.map(function (it) {
        return '<div class="pv' + (it.bad ? ' bad' : '') + '">' + (it.url ? '<img src="' + it.url + '" alt="">' : '<span>' + (it.ready ? '📷' : '⏳') + '</span>') + (it.bad ? '<i>!</i>' : '') + '</div>';
      }).join('') + '<button class="more" type="button" aria-label="再加照片">＋</button>';
      box.querySelector('.more').onclick = function () { if (saving) return; askFiles(function (more) { if (closed || saving) { toast('請等目前這批存完再加'); return; } items = items.concat(more.map(mk)); prepare(); }); };
      if (!saving) saveBtn.textContent = (items.some(function (it) { return it.bad; }) ? '再試一次：' : '儲存 ') + items.length + ' 張照片';
    }
    // 一張一張讀日期、做縮圖
    function prepare() {
      drawPrev();
      items.forEach(function (it) {
        if (it.queued) return; it.queued = true;
        queue = queue.then(function () {
          if (closed && !saving) return;
          return exifDate(it.file).then(function (t) {
            it.exif = !!t; it.taken = t || localStamp(new Date(it.file.lastModified || Date.now()));
            return makeThumb(it.file);
          }).then(function (th) { it.thumb = th; it.ready = true; if (!closed) { if (th) it.url = URL.createObjectURL(th); drawPrev(); } });
        });
      });
      queue = queue.then(function () {
        if (closed || saving) return;
        if (!(p && p.day) && !st.manual) {   // 從景點進來就以景點為準；否則依拍攝日期判斷是第幾天
          var ds = []; items.forEach(function (it) { var id = DATE2DAY[it.taken.slice(0, 10)]; if (id && ds.indexOf(id) < 0) ds.push(id); });
          ds.sort(function (a, b) { return a - b; }); st.autoDays = ds;
          if (ds.length === 1) { st.auto = false; st.day = ds[0]; } else if (ds.length > 1) st.auto = true;
          pk.redraw();
        }
      });
    }
    pk.redraw(); prepare();

    function why(e) {
      if (isQuota(e)) return '手機留給這個網站的空間不足。請先用「分享／匯入」備份，再刪掉一些照片或清出手機空間。';
      if (e && e.acRead) return '讀不到照片檔。如果照片還在雲端（Google 相簿、iCloud），請先連上網路、在相簿裡打開或下載它，再按「再試一次」。';
      return '瀏覽器存檔失敗（' + ((e && (e.name || e.message)) || '原因不明') + '）。請再試一次；還是不行就關掉網頁重開。';
    }
    var noteLeft = true;
    saveBtn.onclick = function () {
      if (saving) return;
      saving = true; saveBtn.disabled = true; saveBtn.textContent = '準備照片中…';
      var msg = sheet.querySelector('[data-k="msg"]'); msg.textContent = '';
      var err = null, ok = 0, dup = 0, full = false, left = [], have = {}, total = 0, savedDays = {}, seq = 0;
      if (navigator.storage && navigator.storage.persist) { try { navigator.storage.persist().catch(function () {}); } catch (e) {} }
      queue.then(function () {
        var note = sheet.querySelector('[data-k="note"]').value.trim(), place = pk.place(), auto = st.auto, day0 = st.day;
        var picked = !!st.manual || !!(p && p.day);   // 從某天的景點加入，就留在那一天
        var list = items.slice(); total = list.length;
        ALL.forEach(function (r) { if (r.fp) have[r.fp] = 1; });
        // 一張一張存：其中一張失敗，其他張照樣存好
        return list.reduce(function (chain, it) {
          return chain.then(function () {
            saveBtn.textContent = '儲存中 ' + (++seq) + ' / ' + total + '…';
            var f = it.file, fp = [f.size, it.taken, f.name].join('|');
            if (have[fp]) { dup++; return; }
            if (full) { it.bad = true; left.push(it); return; }
            return readFile(f).then(function (blob) {
              var now = new Date().toISOString(), day = auto ? (DATE2DAY[it.taken.slice(0, 10)] || curDay().id) : day0;
              var rec = { id: uid('p'), kind: 'photo', fp: fp, day: day, place: place, note: noteLeft ? note : '', author: '', mine: true, exif: !!it.exif, dayPicked: !auto && picked, takenAt: it.taken, addedAt: now, localAddedAt: now, name: f.name, type: f.type || 'image/jpeg', size: f.size, blob: blob, thumb: it.thumb };
              return dbPut([rec]).then(function () { noteLeft = false; have[fp] = 1; ok++; savedDays[effDay(rec)] = 1; });
            }).catch(function (e) { err = e; if (isQuota(e)) full = true; it.bad = true; left.push(it); });
          });
        }, Promise.resolve());
      }).then(function () {
        return reload().then(refresh).catch(function () {});   // 照片已存好，畫面更新失敗不算儲存失敗
      }).then(function () {
        var ds = Object.keys(savedDays), other = ds.length && (ds.length > 1 || +ds[0] !== curDay().id);
        var done = '已儲存 ' + ok + ' 張照片' + (other ? '到 ' + ds.map(function (d) { return 'Day ' + d; }).join('、') : '') + (dup ? '（略過 ' + dup + ' 張重複）' : '');
        saving = false; saveBtn.disabled = false;
        if (!left.length) { sheet.close(); toast(ok ? done : '這些照片已經在相簿裡了'); return; }
        if (closed) { toast((ok ? done + '，' : '') + left.length + ' 張沒存成功，請重新選取'); return; }
        items.forEach(function (it) { if (left.indexOf(it) < 0 && it.url) { URL.revokeObjectURL(it.url); it.url = ''; } });
        items = left;
        msg.textContent = (ok ? done + '。' : '') + '還有 ' + left.length + ' 張沒存成功：' + why(err);
        drawPrev();
      }).catch(function (e) { saving = false; saveBtn.disabled = false; saveBtn.textContent = '再試一次'; msg.textContent = why(e); });
    };
  }

  /* ---------------- 寫見聞（新增／修改） ---------------- */
  function openNote(p, existing) {
    var r = existing || null;
    var st = { day: r ? r.day : (p && p.day) || curDay().id, place: r ? r.place : (p && p.place) || '', auto: false };
    var html = '<div class="jr-label" style="margin-top:4px">見聞與心得</div>' +
      '<textarea class="jr-textarea big" data-k="text" placeholder="今天看到、聽到、吃到什麼？有什麼感覺？\n例如：舊城廣場的聖誕樹好高，熱紅酒杯還可以帶回家…">' + esc(r ? r.text : '') + '</textarea>' +
      '<div class="jr-chips" style="margin-top:10px"><button class="jr-chip' + (r && r.star ? ' on' : '') + '" data-k="star" type="button" style="--day-color:#C9962E">★ 標為重點（旅遊書會特別標示）</button></div>' +
      pickerHTML('記錄者') +
      '<div class="jr-actions">' + (r ? '<button class="jr-btn" data-k="del" type="button">🗑 刪除</button>' : '') + '<button class="jr-btn primary" data-k="save" type="button">' + (r ? '儲存修改' : '儲存見聞') + '</button></div>';
    var sheet = openSheet(r ? '修改見聞' : '寫下見聞', html);
    var pk = bindPicker(sheet, st); pk.redraw();
    var starBtn = sheet.querySelector('[data-k="star"]'); starBtn.onclick = function () { starBtn.classList.toggle('on'); };
    var ta = sheet.querySelector('[data-k="text"]'); if (!r) setTimeout(function () { ta.focus(); }, 250);
    sheet.querySelector('[data-k="save"]').onclick = function () {
      var text = ta.value.trim(); if (!text) { ta.focus(); toast('先寫點什麼吧'); return; }
      var now = new Date().toISOString();
      var rec = r ? Object.assign({}, r, { text: text, day: st.day, place: pk.place(), star: starBtn.classList.contains('on'), editedAt: now, localAddedAt: now })
        : { id: uid('n'), kind: 'note', day: st.day, place: pk.place(), star: starBtn.classList.contains('on'), text: text, author: '', mine: true, takenAt: localStamp(new Date()), addedAt: now, localAddedAt: now };
      dbPut([rec]).then(reload).then(function () { sheet.close(); refresh(); toast(r ? '已更新' : '已記下這段見聞'); }).catch(function () { toast('儲存失敗，請再試一次'); });
    };
    var del = sheet.querySelector('[data-k="del"]');
    if (del) del.onclick = function () {
      if (!del.classList.contains('armed')) { del.classList.add('armed'); del.textContent = '確定刪除？'; return; }
      dbDel(r.id).then(reload).then(function () { sheet.close(); refresh(); toast('已刪除'); });
    };
  }

  // 浮動按鈕：選擇要拍照還是寫見聞
  function openChooser(p) {
    var sheet = openSheet('記錄這一刻', '<div class="jr-choose">' +
      '<button class="jr-bigchoice" data-c="photo" type="button"><span>📷</span><b>拍照／選照片</b><small>原始畫質保存</small></button>' +
      '<button class="jr-bigchoice" data-c="note" type="button"><span>✍️</span><b>寫下見聞</b><small>旅遊書的旁白</small></button></div>' +
      '<div class="jr-hint" style="text-align:center;margin-top:12px;">' + esc(curDay().label + '・' + curDay().short) + '</div>');
    sheet.querySelector('[data-c="photo"]').onclick = function () { sheet.close(); pickPhotos(p); };
    sheet.querySelector('[data-c="note"]').onclick = function () { sheet.close(); setTimeout(function () { openNote(p); }, 220); };
  }

  /* ---------------- 相簿畫面 ---------------- */
  var mount = null, selecting = false, selected = {}, fab = null, selbar = null;

  function dayItems(dayId) { return ALL.filter(function (r) { return effDay(r) === dayId; }).sort(byTime); }
  // 依行程順序分組：景點 → 餐廳 → 飯店 → 其他地點 → 未指定
  function groupsFor(day, items) {
    items = items || dayItems(day.id);
    var groups = [], used = {};
    placesOf(day).forEach(function (pl) { var g = items.filter(function (r) { return r.place === pl.name; }); used[pl.name] = 1; if (g.length) groups.push({ place: pl, items: g }); });
    var others = {}, order = [];
    items.forEach(function (r) { if (r.place && !used[r.place]) { if (!others[r.place]) { others[r.place] = []; order.push(r.place); } others[r.place].push(r); } });
    order.forEach(function (k) { groups.push({ place: { name: k, label: k, kind: 'custom' }, items: others[k] }); });
    var none = items.filter(function (r) { return !r.place; });
    if (none.length) groups.push({ place: { name: '', label: '旅途隨記', kind: 'none' }, items: none });
    return groups;
  }
  function pinHTML(pl) { return '<span class="pin">' + (pl.kind === 'stop' ? pl.n : pl.kind === 'meal' ? '🍽' : pl.kind === 'hotel' ? '🏨' : '📍') + '</span>'; }
  function placeTitle(pl) { return pl.kind === 'stop' || pl.kind === 'custom' || pl.kind === 'none' ? pl.label.replace(/^\d+\. /, '') : pl.name; }
  function thumbHTML(r) {
    return '<button class="jr-thumb' + (selected[r.id] ? ' sel' : '') + '" data-id="' + r.id + '" type="button"><img src="' + tURL(r) + '" alt="" loading="lazy" decoding="async">' +
      ((r.author || (r.mine && author())) ? '<span class="who">' + esc(who(r)) + '</span>' : '') + (r.note ? '<span class="note-dot">✎</span>' : '') + '<span class="jr-check">✓</span></button>';
  }
  function noteHTML(r) {
    return '<button class="jr-note' + (r.star ? ' star' : '') + '" data-nid="' + r.id + '" type="button"><span class="q">' + (r.star ? '<b class="jr-star">★ 重點</b>' : '') + esc(r.text) + '</span><span class="by">— ' + esc(who(r)) + (hhmm(r.takenAt) ? '・' + hhmm(r.takenAt) : '') + '</span></button>';
  }

  function render() {
    if (!mount) return;
    var day = curDay(), items = dayItems(day.id), groups = groupsFor(day, items);
    var np = items.filter(isPhoto).length, nn = items.length - np;
    mount.style.setProperty('--day-color', day.color);
    var h = '<div class="jr-headrow"><div class="section-title"><span class="bead"></span>旅途相簿與見聞</div>' +
      '<div class="jr-stat">今天 <b>' + np + '</b> 張照片・<b>' + nn + '</b> 則見聞</div></div>' +
      '<div class="jr-toolbar"><button class="jr-btn primary" data-act="add" type="button">📷 新增照片</button>' +
      '<button class="jr-btn primary" data-act="note" type="button">✍️ 寫見聞</button>' +
      '<button class="jr-btn gold" data-act="book" type="button">📖 旅遊書</button>' +
      (np ? '<button class="jr-btn" data-act="select" type="button">⬇ 選取下載</button>' : '') +
      '<button class="jr-btn" data-act="share" type="button">🔄 分享／匯入</button></div>';
    if (!items.length) {
      h += '<div class="jr-empty"><div class="ico">🎄</div><h3>' + esc(day.label) + ' 還沒有紀錄</h3>' +
        '<p>走到景點時拍張照、寫幾句見聞。每個人在自己手機記錄，晚上互相分享匯入，回家就能合成一本全家人的旅遊書。</p>' +
        '<div class="jr-toolbar" style="justify-content:center;margin:0"><button class="jr-btn gold" data-act="add" type="button">📷 新增照片</button><button class="jr-btn gold" data-act="note" type="button">✍️ 寫見聞</button></div></div>';
    } else {
      groups.forEach(function (g) {
        var ps = g.items.filter(isPhoto), ns = g.items.filter(isNote);
        h += '<div class="jr-group"><div class="jr-group-title">' + pinHTML(g.place) + '<span>' + esc(placeTitle(g.place)) + '</span><span class="cnt">' + (ps.length ? '📷 ' + ps.length : '') + (ps.length && ns.length ? ' ' : '') + (ns.length ? '✍️ ' + ns.length : '') + '</span>' +
          (g.place.name ? '<button class="add" type="button" data-addplace="' + esc(g.place.name) + '">＋</button>' : '') + '</div>' +
          (ns.length ? '<div class="jr-notes">' + ns.map(noteHTML).join('') + '</div>' : '') +
          (ps.length ? '<div class="jr-grid">' + ps.map(thumbHTML).join('') + '</div>' : '') + '</div>';
      });
    }
    mount.innerHTML = '<section class="jr' + (selecting ? ' selecting' : '') + '">' + h + '</section>';
    badges(day);
    updateSelbar();
  }

  function badges(day) {
    function put(card, name) {
      var old = card.querySelector('.jr-badge'); if (old) old.remove();
      if (!name) return;
      var its = ALL.filter(function (r) { return effDay(r) === day.id && r.place === name; });
      var p = its.filter(isPhoto).length, n = its.length - p;
      if (its.length) { var b = document.createElement('span'); b.className = 'jr-badge'; b.textContent = (p ? '📷 ' + p : '') + (p && n ? '  ' : '') + (n ? '✍️ ' + n : ''); card.appendChild(b); }
    }
    $$('#stopGrid .card.stop').forEach(function (c, i) { put(c, day.stops[i] && day.stops[i].name); });
    $$('#mealGrid .card.meal').forEach(function (c, i) { put(c, day.meals[i] && day.meals[i].name); });
  }

  function onMountClick(e) {
    var t = e.target.closest('button'); if (!t || !mount.contains(t)) return;
    var act = t.dataset.act;
    if (act === 'add') return pickPhotos(null);
    if (act === 'note') return openNote(null);
    if (act === 'book') return openBookSetup();
    if (act === 'share') return openShareSheet();
    if (act === 'select') { selecting = true; selected = {}; render(); return; }
    if (t.dataset.addplace != null) return openChooser({ day: curDay().id, place: t.dataset.addplace });
    if (t.dataset.nid) { var r = ALL.filter(function (x) { return x.id === t.dataset.nid; })[0]; if (r) openNote(null, r); return; }
    if (t.classList.contains('jr-thumb')) {
      var id = t.dataset.id;
      if (selecting) { if (selected[id]) delete selected[id]; else selected[id] = 1; t.classList.toggle('sel', !!selected[id]); updateSelbar(); return; }
      var list = []; groupsFor(curDay()).forEach(function (g) { list = list.concat(g.items.filter(isPhoto)); });
      openLightbox(list, id);
    }
  }

  function updateSelbar() {
    if (!selbar) {
      selbar = document.createElement('div'); selbar.className = 'jr-selbar';
      selbar.innerHTML = '<span class="lbl"></span><button class="all" type="button">全選</button><button class="cancel" type="button">取消</button><button class="go" type="button">⬇ 下載</button>';
      document.body.appendChild(selbar);
      selbar.querySelector('.cancel').onclick = function () { selecting = false; selected = {}; render(); };
      selbar.querySelector('.all').onclick = function () {
        var ps = dayItems(curDay().id).filter(isPhoto), allOn = ps.every(function (r) { return selected[r.id]; });
        selected = {}; if (!allOn) ps.forEach(function (r) { selected[r.id] = 1; }); render();
      };
      selbar.querySelector('.go').onclick = function () {
        var recs = []; groupsFor(curDay()).forEach(function (g) { g.items.forEach(function (r) { if (selected[r.id] && isPhoto(r)) recs.push(r); }); });
        if (!recs.length) { toast('請先點選要下載的照片'); return; }
        saveRecords(recs);
      };
    }
    var k = Object.keys(selected).length, ps = dayItems(curDay().id).filter(isPhoto);
    selbar.querySelector('.lbl').textContent = k ? '已選 ' + k + ' 張' : '點照片來選取';
    selbar.querySelector('.all').textContent = ps.length && ps.every(function (r) { return selected[r.id]; }) ? '全不選' : '全選';
    selbar.querySelector('.go').disabled = !k; selbar.querySelector('.go').style.opacity = k ? 1 : .5;
    selbar.classList.toggle('show', selecting);
    if (fab) fab.classList.toggle('hide', selecting);
  }

  /* ---------------- 大圖瀏覽 ---------------- */
  function openLightbox(list, id) {
    var idx = Math.max(0, list.findIndex(function (r) { return r.id === id; })), cur = null, armT = 0;
    var lb = document.createElement('div'); lb.className = 'jr-lb';
    lb.innerHTML = '<div class="jr-lb-top"><button class="x" type="button" aria-label="關閉">✕</button><div class="count"></div><span style="width:46px"></span></div>' +
      '<div class="jr-lb-stage"><img alt=""><button class="jr-lb-nav prev" type="button" aria-label="上一張">‹</button><button class="jr-lb-nav next" type="button" aria-label="下一張">›</button></div>' +
      '<div class="jr-lb-info"><div class="place"></div><div class="note"></div><div class="meta"></div>' +
      '<div class="jr-lb-actions"><button class="dl" type="button">⬇ 存原圖</button><button class="ed" type="button">✎ 編輯</button><button class="pp" type="button"></button><button class="rm" type="button">🗑</button></div>' +
      (isTouch ? '<div class="jr-lb-tip">在分享選單點「儲存影像」即可存到相簿，畫質與原圖相同</div>' : '') + '</div>';
    document.body.appendChild(lb); document.body.classList.add('jr-lock');
    requestAnimationFrame(function () { lb.classList.add('show'); });
    var img = $('img', lb), rm = $('.rm', lb);
    function show() {
      var r = list[idx]; if (!r) return close();
      if (cur) URL.revokeObjectURL(cur); cur = URL.createObjectURL(r.blob); img.src = cur;
      var d = dayById(effDay(r));
      $('.count', lb).textContent = (idx + 1) + ' / ' + list.length;
      $('.place', lb).textContent = (d ? d.label + '・' : '') + (r.place || '旅途照片');
      $('.note', lb).textContent = r.note || ''; $('.note', lb).style.display = r.note ? '' : 'none';
      $('.meta', lb).textContent = ['📷 ' + who(r) + ' 拍', niceTime(r.takenAt), r.size ? mb(r.size) : ''].filter(Boolean).join('　·　');
      $('.prev', lb).style.visibility = idx > 0 ? '' : 'hidden'; $('.next', lb).style.visibility = idx < list.length - 1 ? '' : 'hidden';
      rm.classList.remove('armed'); rm.textContent = '🗑';
      var pk = peopleKind(r);
      $('.pp', lb).textContent = (r.peopleSet && r.peopleSet !== 'p' ? '' : '自動：') + (pk === 'g' ? '👨‍👩‍👧 合照' : pk === 'p' ? '🧍 獨照' : pk === 's' ? '🏞 風景照' : '❔ 未辨識');
    }
    // 旅遊書裡有主角的照片（合照、獨照）會放大，風景照縮小排在旁邊；可以手動切換：合照 → 獨照 → 風景照
    $('.pp', lb).onclick = function () {
      var r = list[idx], cur2 = peopleKind(r), nextSet = cur2 === 'g' ? 'o' : cur2 === 'p' ? 's' : 'g';
      var nr = Object.assign({}, r, { peopleSet: nextSet, localAddedAt: new Date().toISOString() });
      dbPut([nr]).then(reload).then(function () { list[idx] = nr; show(); refresh(); toast(nextSet === 'g' ? '設為合照：旅遊書裡會放大' : nextSet === 'o' ? '設為獨照：旅遊書裡會放大' : '設為風景照：旅遊書裡放小一點'); }).catch(function () { toast('儲存失敗，請再試一次'); });
    };
    function go(k) { var n = idx + k; if (n < 0 || n >= list.length) return; idx = n; show(); }
    function close() { lb.classList.remove('show'); document.removeEventListener('keydown', key); setTimeout(function () { if (cur) URL.revokeObjectURL(cur); lb.remove(); unlock(); }, 200); }
    function key(e) { if (document.querySelector('.jr-overlay')) return; if (e.key === 'Escape') close(); else if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'ArrowRight') go(1); }
    document.addEventListener('keydown', key);
    $('.x', lb).onclick = close; $('.prev', lb).onclick = function () { go(-1); }; $('.next', lb).onclick = function () { go(1); };
    $('.dl', lb).onclick = function () { saveRecords([list[idx]]); };
    $('.ed', lb).onclick = function () {
      var r = list[idx];
      var st2 = { day: effDay(r), place: r.place || '', auto: false };
      var sh = openSheet('編輯照片', '<div class="jr-label" style="margin-top:4px">照片說明</div><textarea class="jr-textarea" data-k="t" placeholder="這張照片想說的話">' + esc(r.note || '') + '</textarea>' + pickerHTML('') + '<div class="jr-actions"><button class="jr-btn primary" data-k="s" type="button">儲存</button></div>');
      var pk2 = bindPicker(sh, st2); pk2.redraw();
      sh.querySelector('[data-k="s"]').onclick = function () {
        var nr = Object.assign({}, r, { note: sh.querySelector('[data-k="t"]').value.trim(), day: st2.day, place: pk2.place(), dayPicked: r.dayPicked || st2.day !== effDay(r), localAddedAt: new Date().toISOString() });
        dbPut([nr]).then(reload).then(function () { list[idx] = nr; sh.close(); show(); refresh(); toast('已更新'); }).catch(function () { toast('儲存失敗，請再試一次'); });
      };
    };
    rm.onclick = function () {
      if (!rm.classList.contains('armed')) { rm.classList.add('armed'); rm.textContent = '確定刪除？'; clearTimeout(armT); armT = setTimeout(function () { rm.classList.remove('armed'); rm.textContent = '🗑'; }, 3000); return; }
      var r = list[idx];
      dbDel(r.id).then(reload).then(function () {
        forget(r.id); list.splice(idx, 1); if (idx >= list.length) idx = list.length - 1;
        refresh(); toast('已刪除');
        if (!list.length) close(); else show();
      });
    };
    var sx = 0, sy = 0, stage = $('.jr-lb-stage', lb);
    stage.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    stage.addEventListener('touchend', function (e) { var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1); else if (dy > 110 && Math.abs(dy) > Math.abs(dx)) close(); }, { passive: true });
    show();
  }

  /* ---------------- 分享（匯出 JSON）與匯入 ---------------- */
  function blobToDataURL(b) { return new Promise(function (res, rej) { var fr = new FileReader(); fr.onload = function () { res(fr.result); }; fr.onerror = function () { rej(fr.error); }; fr.readAsDataURL(b); }); }
  function dataURLToBlob(s) {
    var i = s.indexOf(','), type = (s.slice(0, i).match(/data:([^;,]+)/) || [])[1] || 'image/jpeg';
    var bin = atob(s.slice(i + 1)), n = bin.length, u = new Uint8Array(n);
    for (var k = 0; k < n; k++) u[k] = bin.charCodeAt(k);
    return new Blob([u], { type: type });
  }
  function metaOf(r) {
    var m = { id: r.id, kind: r.kind || 'photo', day: r.day, place: r.place, author: r.mine ? author() : r.author, takenAt: r.takenAt, addedAt: r.addedAt };
    if (isNote(r)) { m.text = r.text; m.star = !!r.star; if (r.editedAt) m.editedAt = r.editedAt; }
    else { m.fp = r.fp; m.note = r.note; m.name = r.name; m.type = r.type; m.size = r.size; if (r.people) m.people = r.people; if (r.peopleSet) m.peopleSet = r.peopleSet; if (r.exif) m.exif = true; if (r.dayPicked) m.dayPicked = true; if (r.small) m.small = true; }
    return m;
  }
  // 整本一個檔（.acj）：開頭是目錄，後面直接接上照片原檔。照片不轉成文字、也不讀進記憶體，所以幾 GB 也能一次存成一個檔
  var ONE = 'ACJ-ONE1', ONE_HEAD = 24;
  function buildOne(recs, small, prog) {
    var items = [], blobs = [], off = 0, i = 0;
    var add = function (r, b, sm) { var m = metaOf(r); if (b) { m.off = off; m.len = b.size; m.type = b.type || r.type || 'image/jpeg'; if (sm) { m.small = true; m.size = b.size; } off += b.size; blobs.push(b); if (r.thumb && r.thumb.size) { m.toff = off; m.tlen = r.thumb.size; off += r.thumb.size; blobs.push(r.thumb); } } items.push(m); };   // 縮圖也帶著，對方匯入時不用重做
    var end = function () {
      var idx = new Blob([JSON.stringify({ format: FORMAT, version: 3, app: '相約奧捷', exportedAt: new Date().toISOString(), exportedBy: author(), count: items.length, bytes: off, items: items })]);
      return new Blob([ONE + ('000000000000000' + idx.size).slice(-15) + '\n', idx].concat(blobs), { type: 'application/octet-stream' });
    };
    if (!small) { recs.forEach(function (r) { add(r, isPhoto(r) ? r.blob : null); }); return Promise.resolve(end()); }
    return new Promise(function (res, rej) {
      (function next() {
        if (i >= recs.length) { res(end()); return; }
        var r = recs[i++];
        (isPhoto(r) ? shrink(r.blob) : Promise.resolve(null)).then(function (b) {
          add(r, isPhoto(r) ? (b || r.blob) : null, !!b); prog(i, recs.length);
          if (blobs.length > 24) blobs = [new Blob(blobs)];   // 併成一塊，讓瀏覽器移到磁碟
          setTimeout(next, 0);
        }).catch(rej);
      })();
    });
  }
  // 長邊縮到 2400 px；讀不了或沒有變小就回傳 null（用原圖）
  function shrink(blob) {
    return new Promise(function (res) {
      if (blob.size < 700000) { res(null); return; }
      var u = URL.createObjectURL(blob), img = new Image(), over = false;
      var fin = function (b) { if (over) return; over = true; clearTimeout(tm); URL.revokeObjectURL(u); img.onload = img.onerror = null; img.src = ''; res(b && b.size < blob.size * .9 ? b : null); };
      var tm = setTimeout(function () { fin(null); }, 30000);
      img.onload = function () {
        try {
          var k = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
          var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
          c.toBlob(function (b) { c.width = c.height = 0; fin(b); }, 'image/jpeg', 0.84);
        } catch (e) { fin(null); }
      };
      img.onerror = function () { fin(null); };
      img.src = u;
    });
  }
  // 讀出目錄；不是整本檔就回傳 null
  function readOne(file) {
    return file.slice(0, ONE_HEAD).text().then(function (h) {
      if (h.slice(0, ONE.length) !== ONE) return null;
      var n = parseInt(h.slice(ONE.length), 10), base = ONE_HEAD + n;
      if (!(n > 0) || base > file.size) return { broken: true };
      return file.slice(ONE_HEAD, base).text().then(function (t) { var o; try { o = JSON.parse(t); } catch (e) { return { broken: true }; } o.base = base; o.broken = false; o.cut = file.size < base + (o.bytes || 0); return o; });
    });
  }
  // 打包、匯入時讓螢幕保持亮著，避免鎖定後中斷
  function keepAwake() { var w = null, off = false; try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (x) { if (off) x.release(); else w = x; }).catch(function () {}); } catch (e) {} return function () { off = true; if (w) w.release().catch(function () {}); }; }
  function buildExport(recs, prog) {
    var parts = [], head = { format: FORMAT, version: 2, app: '相約奧捷', exportedAt: new Date().toISOString(), exportedBy: author(), count: recs.length };
    parts.push(JSON.stringify(head).slice(0, -1) + ',"items":[');
    var i = 0;
    return new Promise(function (res, rej) {
      (function next() {
        if (i >= recs.length) { parts.push(']}'); res(new Blob(parts, { type: 'application/json' })); return; }
        var r = recs[i], m = JSON.stringify(metaOf(r)).slice(0, -1);
        var done = function (s) {
          parts.push((i ? ',' : '') + s); i++; prog(i, recs.length);
          if (parts.length > 6) parts = [new Blob(parts)];   // 隨時把文字併成 Blob，避免手機記憶體不足閃退
          setTimeout(next, 0);
        };
        if (isNote(r)) done(m + '}');
        else blobToDataURL(r.blob).then(function (data) { done(m + ',"data":"' + data + '"}'); }).catch(rej);
      })();
    });
  }

  // 依天數 → 地點 → 時間整理照片說明（和見聞），每則標上誰寫的、照片檔名（和「存原圖」下載的檔名相同）
  function captionText(opt) {
    var lines = [], n = 0, nP = 0, nN = 0, idx = {};
    photos().forEach(function (r, i) { idx[r.id] = i; });
    var entry = function (r) {
      var t = niceTime(r.takenAt).split(' ')[1] || '';
      if (isNote(r)) { nN++; return '・' + (t ? t + '　' : '') + '【見聞】' + String(r.text || '').trim().replace(/\n+/g, '\n　　') + '（' + who(r) + ' 說）'; }
      var note = String(r.note || '').trim(); nP++;
      return '・' + (t ? t + '　' : '') + (note ? note.replace(/\n+/g, ' ') : '（沒有說明）') + '（' + who(r) + '）\n　　檔名：' + fileName(r, idx[r.id] || 0);
    };
    var want = function (r) { return isNote(r) ? opt.notes : (opt.all || String(r.note || '').trim()); };
    var seen = {};
    var dump = function (title, groups) {
      var body = [];
      groups.forEach(function (g) {
        var es = g.items.filter(want).map(function (r) { seen[r.id] = 1; return entry(r); });
        if (es.length) body.push('▍' + placeTitle(g.place) + '\n' + es.join('\n'));
      });
      if (body.length) { lines.push('━━ ' + title + ' ━━'); lines.push(body.join('\n\n')); lines.push(''); }
    };
    DAYS.forEach(function (d) { dump(d.label + '｜' + dayDate(d) + '　' + d.short, groupsFor(d)); });
    var rest = ALL.filter(function (r) { return !seen[r.id] && want(r) && !dayById(effDay(r)); }).sort(byTime);
    if (rest.length) dump('其他', [{ place: { label: '旅途隨記', kind: 'none' }, items: rest }]);
    n = nP + nN;
    var head = ['相約奧捷・照片文字說明', '匯出時間：' + niceTime(localStamp(new Date())) + '　共 ' + nP + ' 張照片' + (opt.notes ? '、' + nN + ' 則見聞' : ''), ''];
    return { text: head.concat(lines).join('\n').replace(/\n+$/, '') + '\n', n: n };
  }
  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t);
    return new Promise(function (res, rej) {
      var ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) {} ta.remove(); ok ? res() : rej();
    });
  }
  function openShareSheet() {
    var last = lsGet(LS_LAST, '');
    var fresh = ALL.filter(function (r) { return !last || (r.localAddedAt || r.addedAt) > last; });
    var ph = photos(), total = ph.reduce(function (s, r) { return s + (r.size || 0); }, 0);
    var nf = fresh.filter(isPhoto).length, nn = fresh.length - nf;
    var html =
      '<div class="jr-statrow"><div class="jr-statbox"><b>' + ph.length + '</b><span>照片</span></div><div class="jr-statbox"><b>' + (ALL.length - ph.length) + '</b><span>見聞</span></div><div class="jr-statbox"><b>' + mb(total) + '</b><span>原圖大小</span></div></div>' +
      '<div class="jr-card"><h4>📤 分享給家人朋友</h4><p>把照片和見聞<b>存成一個檔案</b>，再用 Quick Share、AirDrop 或雲端硬碟傳給對方，不用一包一包傳。' + (last ? '<br>上次分享：' + niceTime(localStamp(new Date(last))) : '') + '</p>' +
      '<div class="jr-label" style="margin-top:0">你的名字 <span class="jr-req">必填</span></div><input class="jr-input" data-k="me" maxlength="12" placeholder="必填" value="' + esc(author()) + '">' +
      '<div class="jr-hint" style="margin-bottom:12px">會標示在你拍的照片和寫的見聞上（旅遊書裡的「誰拍／誰說」）</div>' +
      '<button class="jr-btn gold block" data-x="fresh" type="button"' + (fresh.length ? '' : ' disabled') + '>🆕 只分享新增的（' + nf + ' 張照片、' + nn + ' 則見聞）</button>' +
      '<button class="jr-btn block" data-x="all" type="button"' + (ALL.length ? '' : ' disabled') + '>📦 分享全部紀錄</button>' +
      '<div data-k="out"></div></div>' +
      '<div class="jr-card"><h4>📝 匯出照片文字說明</h4><p>把照片說明整理成文字檔，依天數和地點排好，每則都標上誰寫的和照片檔名，方便貼到 LINE、筆記或相簿。</p>' +
      '<div class="jr-chips" style="margin-bottom:10px"><button class="jr-chip on" data-k="capnotes" type="button">也包含見聞</button><button class="jr-chip" data-k="capall" type="button">沒寫說明的照片也列出</button></div>' +
      '<button class="jr-btn block" data-x="captxt" type="button"' + (ALL.length ? '' : ' disabled') + '>⬇ 下載文字檔（.txt）</button>' +
      '<button class="jr-btn block" data-x="capcopy" type="button"' + (ALL.length ? '' : ' disabled') + '>📋 複製全部文字</button></div>' +
      '<div class="jr-card"><h4>📥 匯入家人朋友的紀錄</h4><p>選擇收到的檔案（檔名開頭是「奧捷紀錄_」，有好幾個時可以一次全選）。收到的檔案通常在「下載（Download）」；找不到時，在選檔畫面搜尋「奧捷」。匯入時請讓畫面開著。已經有的會自動略過，同一個檔案匯入兩次也不會重複；對方修改過的見聞會更新成新版。</p>' +
      '<button class="jr-btn primary block" data-x="import" type="button">選擇檔案匯入</button><div data-k="in"></div></div>' +
      '<div class="jr-hint" data-k="quota" style="text-align:center;margin-top:14px;"></div>';
    var sheet = openSheet('分享與匯入', html);
    var K = function (k) { return sheet.querySelector('[data-k="' + k + '"]'); };
    if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(function (e) { if (e && e.quota) K('quota').textContent = '這個瀏覽器還能存放約 ' + mb(Math.max(0, e.quota - e.usage)); }).catch(function () {});

    K('me').addEventListener('input', function () { K('me').classList.remove('jr-invalid'); });
    // 照片很多時一次打包會讓手機記憶體不足而閃退，所以分成好幾包（每包約 60 MB），一包一包打包、傳送
    var PACK = 60 * 1048576;
    function doExport(recs, label) {
      var me = K('me').value.trim();
      if (!me) { K('me').classList.add('jr-invalid'); K('me').focus(); toast('請填寫必填欄位'); return; }
      lsSet(LS_AUTHOR, me); refresh();
      var out = K('out'), rs = recs.slice().sort(byTime), ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.platform || '') && navigator.maxTouchPoints > 1);
      var raw = rs.reduce(function (a, r) { return a + (isPhoto(r) ? (r.blob && r.blob.size) || r.size || 0 : 0); }, 0);
      var est = rs.reduce(function (a, r) { return a + (isPhoto(r) ? Math.min((r.blob && r.blob.size) || r.size || 0, 1000000) : 0); }, 0);
      out.innerHTML = '<div class="jr-card jr-ready"><div class="fname">' + esc(label) + '</div>' +
        '<button class="jr-btn primary block" data-one="raw" type="button">📖 整本存成一個檔・原始畫質（' + mb(raw) + '）</button>' +
        '<div class="jr-hint" style="margin-bottom:10px">要印照片書選這個。手機要有同樣大小的剩餘空間。</div>' +
        '<button class="jr-btn block" data-one="small" type="button">🪶 整本存成一個檔・輕量版（最多約 ' + mb(est) + '）</button>' +
        '<div class="jr-hint">照片縮到 2400 像素，手機上看一樣清楚，適合傳雲端硬碟。製作時請讓畫面開著。</div>' +
        '<div data-k="howto"></div>' +
        '<button class="jr-link" data-one="packs" type="button" style="display:block;margin:12px auto 0;background:none;border:0;padding:12px;color:inherit;text-decoration:underline;opacity:.75">還是要分成小包，用 LINE 傳</button></div>';
      var busyOne = false;
      $$('[data-one]', out).forEach(function (btn) {
        var kind = btn.dataset.one, text0 = btn.textContent;
        btn.onclick = function () {
          if (busyOne) { toast('還在製作，請稍等'); return; }
          if (kind === 'packs') { doPacks(recs, label); return; }
          busyOne = true; var awake = keepAwake(); btn.textContent = '製作中…';
          buildOne(rs, kind === 'small', function (k, n) { btn.textContent = '製作中… ' + k + ' / ' + n; }).then(function (blob) {
            awake(); busyOne = false;
            var d0 = new Date(), w = safe(author()), name = '奧捷紀錄_' + (w ? w + '_' : '') + pad(d0.getMonth() + 1) + pad(d0.getDate()) + '-' + pad(d0.getHours()) + pad(d0.getMinutes()) + (kind === 'small' ? '_輕量版' : '_整本') + '.acj';
            var go = function () { downloadFiles([new File([blob], name, { type: 'application/octet-stream' })]); lsSet(LS_LAST, new Date().toISOString()); };
            go(); btn.textContent = '✅ 已開始下載（' + mb(blob.size) + '），再按可重新下載'; btn.onclick = go;
            K('howto').innerHTML = '<div class="jr-hint" style="margin-top:12px;text-align:left;line-height:1.9"><b>等下載完成後，這樣傳給對方：</b><br>' +
              (ios ? '1. 打開「檔案」App →「下載項目」<br>2. 長按「' + esc(name) + '」→「分享」<br>3. 選 AirDrop，或存到雲端硬碟再分享' : '1. 打開「我的檔案」→「下載」<br>2. 長按「' + esc(name) + '」→「分享」<br>3. 對方在旁邊：選 <b>Quick Share</b>。不在旁邊：選「雲端硬碟」再分享') +
              '<br>4. 對方打開這個網站 →「分享／匯入」→ 選這個檔案</div>';
          }).catch(function () { awake(); busyOne = false; btn.textContent = text0; toast('製作失敗，請再按一次'); });
        };
      });
    }
    function doPacks(recs, label) {
      var me = K('me').value.trim();
      if (!me) { K('me').classList.add('jr-invalid'); K('me').focus(); toast('請填寫必填欄位'); return; }
      lsSet(LS_AUTHOR, me); refresh();
      var out = K('out');
      recs = recs.slice().sort(byTime);
      var packs = [], cur = [], size = 0;
      recs.forEach(function (r) { var z = isPhoto(r) ? (r.size || (r.blob && r.blob.size) || 0) * 1.37 : 600; if (cur.length && size + z > PACK) { packs.push(cur); cur = []; size = 0; } cur.push(r); size += z; });
      if (cur.length) packs.push(cur);
      var d0 = new Date(), w = safe(author()), stampName = pad(d0.getMonth() + 1) + pad(d0.getDate()) + '-' + pad(d0.getHours()) + pad(d0.getMinutes());
      var doneSet = {}, busy = false;
      var stamp = function () { if (Object.keys(doneSet).length === packs.length) { lsSet(LS_LAST, new Date().toISOString()); toast('全部 ' + packs.length + ' 包都傳好了！'); } };
      out.innerHTML = '<div class="jr-card jr-ready"><div class="fname">' + esc(label) + '・共 ' + packs.length + ' 包</div>' +
        (packs.length > 1 ? '<p style="margin:0 0 10px">照片比較多，分成 ' + packs.length + ' 個檔案。請一包一包按「傳送」，對方全部匯入就完整了（順序不拘）。</p>' : '') +
        packs.map(function (pk, i) { var nP = pk.filter(isPhoto).length; return '<button class="jr-btn block" data-pack="' + i + '" type="button">📦 第 ' + (i + 1) + ' 包・' + nP + ' 張照片' + (pk.length - nP ? '、' + (pk.length - nP) + ' 則見聞' : '') + '</button>'; }).join('') + '</div>';
      $$('[data-pack]', out).forEach(function (btn) {
        btn.onclick = function () {
          if (busy) { toast('上一包還在打包，請稍等'); return; }
          busy = true;
          var i = +btn.dataset.pack, pk = packs[i];
          btn.disabled = true; btn.textContent = '打包中… 0 / ' + pk.length;
          buildExport(pk, function (k, n) { btn.textContent = '打包中… ' + k + ' / ' + n; }).then(function (blob) {
            busy = false;
            var name = '奧捷紀錄_' + (w ? w + '_' : '') + stampName + (packs.length > 1 ? '_第' + (i + 1) + '包共' + packs.length + '包' : '') + '.json';
            var file = new File([blob], name, { type: 'application/json' });
            var canShare = false; try { canShare = !!(navigator.canShare && navigator.canShare({ files: [file] })); } catch (e) {}
            btn.disabled = false; btn.classList.add('primary');
            btn.textContent = (canShare ? '📨 傳送' : '⬇ 下載') + '第 ' + (i + 1) + ' 包（' + mb(blob.size) + '）';
            var fin = function () { doneSet[i] = 1; btn.classList.remove('primary'); btn.textContent = '✅ 第 ' + (i + 1) + ' 包已完成（再按可重送）'; stamp(); };
            btn.onclick = function () {
              if (canShare) navigator.share({ files: [file], title: '奧捷旅遊紀錄' }).then(fin).catch(function (e) { if (e && e.name === 'AbortError') return; downloadFiles([file]); fin(); toast('已下載，可在「下載」或「檔案」App 找到，再用 LINE 傳出'); });
              else { downloadFiles([file]); fin(); toast('已下載，可在「下載」或「檔案」App 找到，再用 LINE 傳出'); }
            };
          }).catch(function () { busy = false; btn.disabled = false; btn.textContent = '⚠️ 第 ' + (i + 1) + ' 包打包失敗，按一下重試'; });
        };
      });
    }
    sheet.querySelector('[data-x="fresh"]').onclick = function () { doExport(fresh, '新增的 ' + fresh.length + ' 筆'); };
    // 照片文字說明：選項＋下載／複製
    var capOpt = { notes: true, all: false };
    K('capnotes').onclick = function () { capOpt.notes = !capOpt.notes; K('capnotes').classList.toggle('on', capOpt.notes); };
    K('capall').onclick = function () { capOpt.all = !capOpt.all; K('capall').classList.toggle('on', capOpt.all); };
    sheet.querySelector('[data-x="captxt"]').onclick = function () {
      var c = captionText(capOpt); if (!c.n) { toast('還沒有寫任何照片說明'); return; }
      var d0 = new Date(), name = '奧捷照片說明_' + pad(d0.getMonth() + 1) + pad(d0.getDate()) + '-' + pad(d0.getHours()) + pad(d0.getMinutes()) + '.txt';
      var file = new File(['\ufeff' + c.text], name, { type: 'text/plain' });
      var ok = false; try { ok = isTouch && !!(navigator.canShare && navigator.canShare({ files: [file] })); } catch (e) {}
      if (ok) navigator.share({ files: [file], title: '奧捷照片說明' }).catch(function (e) { if (e && e.name === 'AbortError') return; downloadFiles([file]); toast('已下載，可在「下載」或「檔案」App 找到'); });
      else { downloadFiles([file]); toast('已下載 ' + c.n + ' 則說明，可在「下載」或「檔案」App 找到'); }
    };
    sheet.querySelector('[data-x="capcopy"]').onclick = function () {
      var c = captionText(capOpt); if (!c.n) { toast('還沒有寫任何照片說明'); return; }
      copyText(c.text).then(function () { toast('已複製 ' + c.n + ' 則說明，可以直接貼上'); }, function () { toast('複製失敗，請改用下載文字檔'); });
    };
    sheet.querySelector('[data-x="all"]').onclick = function () { doExport(ALL, '全部 ' + ALL.length + ' 筆'); };

    var jin = document.createElement('input'); jin.type = 'file'; jin.multiple = true; jin.accept = '*/*';   // 不限類型：LINE 存下的檔案常不被手機認成 JSON，會變灰選不到；內容在 importFile 檢查
    jin.style.display = 'none'; sheet.appendChild(jin);
    sheet.querySelector('[data-x="import"]').onclick = function () { jin.value = ''; jin.click(); };
    jin.onchange = function () {   // 可以一次選好幾包，依序匯入
      var fs = Array.prototype.slice.call(jin.files || []), box = K('in'), k = 0;
      box.innerHTML = '';
      (function next() {
        if (k >= fs.length) return;
        var f = fs[k++], sub = document.createElement('div'); box.appendChild(sub);
        Promise.resolve(importFile(f, sub)).then(function () { setTimeout(next, 0); }, function () { setTimeout(next, 0); });
      })();
    };
  }

  function importFile(file, box) {
    var err = function (m) { box.innerHTML = '<div class="jr-hint" style="color:var(--red);margin-top:12px;">' + esc(m) + '</div>'; };
    if (/^(image|video|audio)\//.test(file.type || '') || /\.(pdf|zip|apk)$/i.test(file.name || '')) { err('「' + file.name + '」不是紀錄檔。請選檔名開頭是「奧捷紀錄_」的檔案。'); return Promise.resolve(); }
    box.innerHTML = '<div class="jr-hint" style="margin-top:12px;">讀取檔案中…</div><div class="jr-progress"><i></i></div>';
    var awake = keepAwake();
    return reload().then(function () { return readOne(file); }).then(function (one) {
      if (one) return one;
      if (file.size > 400 * 1048576) return null;   // 舊的 JSON 小包不會這麼大
      return file.text().then(function (txt) { try { return JSON.parse(txt); } catch (e) { return null; } });
    }).then(function (obj) {
      if (obj && obj.broken) return err('「' + file.name + '」不完整，可能傳到一半中斷了。請對方再傳一次。');
      var isOne = !!(obj && obj.base), lost = 0;
      var list = obj && obj.format === FORMAT ? (obj.items || obj.photos) : null;
      if (!Array.isArray(list)) return err('這不是「相約奧捷」的紀錄檔，請確認選對檔案。');
      var byId = {}, fps = {}; ALL.forEach(function (r) { byId[r.id] = r; if (r.fp) fps[r.fp] = r; });
      var now = new Date().toISOString(), skip = 0, todo = [];
      list.forEach(function (p) {
        if (!p || !p.id) { skip++; return; }
        var mine = byId[p.id];
        if (p.kind === 'note') {
          if (mine && (mine.editedAt || mine.addedAt || '') >= (p.editedAt || p.addedAt || '')) { skip++; return; }
          todo.push(p);
        } else {
          // 先前匯入的是輕量版，這次收到原圖 → 換成原圖，自己改過的說明保留
          var had = mine || (p.fp && fps[p.fp]) || null;
          if (had && !(had.small && !p.small)) { skip++; return; }
          if (isOne ? !(p.len > 0) : typeof p.data !== 'string') { skip++; return; }
          if (isOne && obj.base + p.off + p.len > file.size) { lost++; return; }
          p.had = had;
          todo.push(p);
        }
      });
      if (!todo.length && lost) return err('檔案不完整，可能傳到一半中斷了。請對方再傳一次。');
      if (!todo.length) { box.innerHTML = '<div class="jr-hint" style="margin-top:12px;">✅ 檔案裡的 ' + list.length + ' 筆紀錄都已經在這裡了。</div>'; return; }
      var i = 0, batch = [], nPh = 0, nNo = 0, nUp = 0, authors = {};
      var dayOf = function (p) { return dayById(+p.day) ? +p.day : (DATE2DAY[String(p.takenAt || '').slice(0, 10)] || DAYS[0].id); };
      var step = function () {
        if (i >= todo.length) return Promise.resolve();
        var p = todo[i++], base = { id: String(p.id), day: dayOf(p), place: String(p.place || ''), author: String(p.author || ''), takenAt: String(p.takenAt || ''), addedAt: String(p.addedAt || now), localAddedAt: now };
        if (p.author) authors[p.author] = 1;
        var bar = $('.jr-progress i', box); if (bar) bar.style.width = (i / todo.length * 100) + '%';
        var hint = $('.jr-hint', box); if (hint) hint.textContent = '匯入中… ' + i + ' / ' + todo.length;
        var after = function () { return (batch.length >= 6 ? (function () { var b = batch; batch = []; return dbPut(b); })() : Promise.resolve()).then(step); };
        if (p.kind === 'note') {
          batch.push(Object.assign(base, { kind: 'note', text: String(p.text || ''), star: !!p.star, editedAt: p.editedAt || '' })); nNo++;
          return after();
        }
        var get;
        if (isOne) get = file.slice(obj.base + p.off, obj.base + p.off + p.len).arrayBuffer().then(function (b) { return new Blob([b], { type: /^image\//.test(p.type || '') ? p.type : 'image/jpeg' }); });
        else { try { get = Promise.resolve(dataURLToBlob(p.data)); } catch (e) { skip++; return step(); } p.data = null; }
        var blob = null;
        return get.then(function (b) { blob = b; if (isOne && p.tlen > 0 && obj.base + p.toff + p.tlen <= file.size) return file.slice(obj.base + p.toff, obj.base + p.toff + p.tlen).arrayBuffer().then(function (t) { return new Blob([t], { type: 'image/jpeg' }); }); return makeThumb(b); }).then(function (th) {
          if (p.had) { batch.push(Object.assign({}, p.had, { blob: blob, size: blob.size, type: blob.type, thumb: th || p.had.thumb, small: false })); nUp++; return after(); }
          batch.push(Object.assign(base, { kind: 'photo', fp: String(p.fp || ''), note: String(p.note || ''), name: String(p.name || ''), type: blob.type, size: blob.size, blob: blob, thumb: th, people: p.people && typeof p.people === 'object' ? Object.assign({ n: +p.people.n || 0, max: +p.people.max || 0, sum: +p.people.sum || 0 }, p.people.g != null ? { g: +p.people.g || 0 } : {}) : undefined, peopleSet: /^[psgo]$/.test(p.peopleSet || '') ? p.peopleSet : undefined, exif: !!p.exif, dayPicked: !!p.dayPicked, small: !!p.small })); nPh++;
          return after();
        });
      };
      return step().then(function () { return batch.length ? dbPut(batch) : null; }).then(reload).then(function () {
        refresh();
        var names = Object.keys(authors).join('、');
        box.innerHTML = '<div class="jr-card jr-ready"><div class="fname">✅ 匯入 ' + nPh + ' 張照片、' + nNo + ' 則見聞' + (nUp ? '，' + nUp + ' 張換成原圖' : '') + (skip ? '（略過 ' + skip + ' 筆重複）' : '') + '</div>' + (lost ? '<p style="margin:0 0 6px;color:var(--red)">檔案不完整，少了 ' + lost + ' 張。請對方再傳一次，匯入時會自動補齊。</p>' : '') + (names ? '<p style="margin:0">記錄者：' + esc(names) + '</p>' : '') + '</div>';
        toast('匯入完成');
      }).catch(function (e) {
        reload().then(refresh);
        err(e && e.name === 'QuotaExceededError' ? '空間不足，只匯入了一部分。' : '匯入中斷，可以再匯入一次補齊（不會重複）。');
      });
    }).catch(function () { err('檔案太大或無法讀取。'); }).then(function () { awake(); });
  }

  /* ---------------- 旅遊書（排版引擎在 book.js） ---------------- */
  function authorsAll() { var o = {}; ALL.forEach(function (r) { o[who(r)] = (o[who(r)] || 0) + 1; }); return Object.keys(o).sort(function (a, b) { return o[b] - o[a]; }); }
  function tripRange() { var a = dayDate(DAYS[0]), b = dayDate(DAYS[DAYS.length - 1]); return TRIP_YEAR + '.' + a.replace('/', '.') + ' – ' + b.replace('/', '.'); }
  function openBookSetup() {
    if (window.BookMaker) return window.BookMaker.open();
    toast('旅遊書元件載入中，請稍後再試');
  }
  /* ---------------- 人物辨識（在手機上執行，照片不會上傳） ---------------- */
  // 用 MediaPipe 物件偵測找出照片裡的「人」，記下人物佔畫面的比例；旅遊書據此把合照、人物照放大
  // 回傳 'g' 合照（兩人以上）、'p' 獨照、's' 風景照、'' 還沒辨識
  function autoKind(q) {
    if (!q) return '';
    if (!(q.max >= 0.07 || (q.n >= 2 && q.sum >= 0.09))) return 's';
    var g = q.g != null ? q.g : (q.n >= 2 && q.sum - q.max >= 0.03 ? 2 : 1);   // 舊資料沒有 g：用其他人加總的大小推估
    return g >= 2 ? 'g' : 'p';
  }
  function peopleKind(r) {
    var ps = r.peopleSet;
    if (ps === 'g' || ps === 's') return ps;
    if (ps === 'o') return 'p';
    var v = VIS[r.id], a = v ? (v.f >= 2 ? 'g' : v.f ? 'p' : 's') : autoKind(r.people);
    if (ps === 'p') return a === 'p' ? 'p' : 'g';   // 舊版手動設的「人物照」
    return a;
  }
  /* 主角與同景辨識：三個小模型都在手機上跑，照片不會上傳。
     「主角」＝夠大的人形裡找得到臉（背景路人、背影、海報、食物不算）；
     「同景」＝畫面特徵很像、又在十分鐘內接連拍的照片。結果另存一份，不改寫照片紀錄。 */
  var VIS = {}, VISV = 2, visDB = null;
  function vdb() { if (!visDB) visDB = new Promise(function (res, rej) { var q = indexedDB.open('acj-vision', 1); q.onupgradeneeded = function () { q.result.createObjectStore('s', { keyPath: 'id' }); }; q.onsuccess = function () { res(q.result); }; q.onerror = function () { rej(q.error); }; }); return visDB; }
  function visPut(list) { return vdb().then(function (d) { return new Promise(function (res) { var t = d.transaction('s', 'readwrite'); list.forEach(function (x) { t.objectStore('s').put(x); }); t.oncomplete = res; t.onerror = t.onabort = res; }); }).catch(function () {}); }
  var visReady = vdb().then(function (d) { return new Promise(function (res) { var q = d.transaction('s').objectStore('s').getAll(); q.onsuccess = function () { q.result.forEach(function (x) { if (x.v === VISV) VIS[x.id] = x; }); res(); }; q.onerror = function () { res(); }; }); }).catch(function () {});
  var MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14', GM = 'https://storage.googleapis.com/mediapipe-models/';
  var detP = null;
  function detector() {
    if (!detP) detP = import(MP + '/vision_bundle.mjs').then(function (m) {
      return m.FilesetResolver.forVisionTasks(MP + '/wasm').then(function (fs) {
        var opt = function (path, x) { return Object.assign({ baseOptions: { modelAssetPath: GM + path }, runningMode: 'IMAGE' }, x); };
        return Promise.all([
          m.ObjectDetector.createFromOptions(fs, opt('object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite', { scoreThreshold: 0.35, maxResults: 12, categoryAllowlist: ['person'] })),
          m.FaceDetector.createFromOptions(fs, opt('face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite', { minDetectionConfidence: 0.4 })),
          m.ImageEmbedder.createFromOptions(fs, opt('image_embedder/mobilenet_v3_small/float32/1/mobilenet_v3_small.tflite', { l2Normalize: true }))
        ]);
      });
    }).then(function (a) { return { body: a[0], face: a[1], emb: a[2] }; }).catch(function (e) { detP = null; throw e; });
    return detP;
  }
  function analyse(V, bm) {   // 一張照片 → { f 主角人數, a 最大人物的面積, sh 清晰度, e 畫面特徵 }
    var W = bm.width, H = bm.height, k = Math.min(1, 480 / Math.max(W, H)), cv = document.createElement('canvas'), w = cv.width = Math.round(W * k), h = cv.height = Math.round(H * k);
    var c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(bm, 0, 0, w, h);
    var box = function (d) { var b = d.boundingBox; return { x: b.originX / w, y: b.originY / h, w: b.width / w, h: b.height / h }; };
    var P = V.body.detect(cv).detections.map(box), F = V.face.detect(cv).detections.map(box);
    P.forEach(function (p) {   // 全身照的臉很小：把上半身放大再找一次
      if (p.w * p.h <= 0.02) return;
      var s = Math.min(p.w * W * 1.3, p.h * H * 0.6), x = (p.x + p.w / 2) * W - s / 2, y = p.y * H - s * 0.12, q = document.createElement('canvas'); q.width = q.height = 192;
      q.getContext('2d').drawImage(bm, x, y, s, s, 0, 0, 192, 192);
      V.face.detect(q).detections.forEach(function (d) { var b = d.boundingBox, z = s / 192; F.push({ x: (x + b.originX * z) / W, y: (y + b.originY * z) / H, w: b.width * z / W, h: b.height * z / H }); });
    });
    // 臉的中央要有膚色：排除雕像、車身圖案
    var skin = function (f) {
      var x = Math.max(0, Math.round((f.x + f.w * 0.25) * w)), y = Math.max(0, Math.round((f.y + f.h * 0.35) * h)), sw = Math.max(1, Math.min(w - x, Math.round(f.w * 0.5 * w))), sh2 = Math.max(1, Math.min(h - y, Math.round(f.h * 0.45 * h))); if (x >= w || y >= h) return false;
      var d = c.getImageData(x, y, sw, sh2).data, n = 0; for (var j = 0; j < d.length; j += 4) { var Y = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2], cr = 0.713 * (d[j] - Y) + 128, cb = 0.564 * (d[j + 2] - Y) + 128; if (cr > 134 && cr < 178 && cb > 85 && cb < 130) n++; }
      return n / (d.length / 4) >= 0.3;
    };
    F = F.filter(skin);
    var faces = [], a = 0;
    P.forEach(function (p) {
      var ar = p.w * p.h; if (ar < 0.03) return;
      F.forEach(function (f) {
        var cx = f.x + f.w / 2, cy = f.y + f.h / 2;
        if (cx < p.x || cx > p.x + p.w || cy < p.y || cy > p.y + p.h * 0.55 || f.h < 0.07 * p.h || f.w > p.w * 1.05 || f.h > p.h) return;
        a = Math.max(a, ar); if (ar < 0.06) return;
        if (!faces.some(function (g) { return Math.abs(g.cx - cx) < Math.max(g.w, f.w) * 0.6 && Math.abs(g.cy - cy) < Math.max(g.h, f.h) * 0.6; })) faces.push({ cx: cx, cy: cy, w: f.w, h: f.h });
      });
    });
    var top = faces.reduce(function (m, f) { return Math.max(m, f.h); }, 0);
    var px = c.getImageData(0, 0, w, h).data, n = 0, s1 = 0, s2 = 0, g = function (i) { return px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11; };
    for (var y2 = 2; y2 < h - 2; y2 += 2) for (var x2 = 2; x2 < w - 2; x2 += 2) { var o = (y2 * w + x2) * 4, l = 4 * g(o) - g(o - 4) - g(o + 4) - g(o - w * 4) - g(o + w * 4); n++; s1 += l; s2 += l * l; }
    var e = V.emb.embed(cv).embeddings[0].floatEmbedding, mx = 1e-9, i; for (i = 0; i < e.length; i++) mx = Math.max(mx, Math.abs(e[i]));
    var q8 = new Int8Array(e.length); for (i = 0; i < e.length; i++) q8[i] = Math.round(e[i] / mx * 127);
    return { v: VISV, f: faces.filter(function (f) { return f.h >= top * 0.4; }).length, a: Math.round(a * 1000) / 1000, sh: Math.round(n ? s2 / n - (s1 / n) * (s1 / n) : 0), e: q8 };
  }
  function detectPeople(recs, onProg) {
    return visReady.then(function () {
      var todo = recs.filter(function (r) { return isPhoto(r) && !VIS[r.id]; });
      if (!todo.length) return 0;
      return detector().then(function (V) {
        var i = 0, done = [], cnt = 0;
        return new Promise(function (res) {
          (function next() {
            if (i >= todo.length) { visPut(done).then(function () { res(cnt); }); return; }
            var r = todo[i++];
            createImageBitmap(r.thumb || r.blob).then(function (bm) {
              var x = analyse(V, bm); x.id = r.id; VIS[r.id] = x; done.push(x); cnt++; if (bm.close) bm.close();
            }).catch(function () {}).then(function () {
              if (onProg) onProg(i, todo.length);
              if (done.length >= 25) { visPut(done); done = []; }   // 邊做邊存，中途離開下次接著做
              setTimeout(next, 0);
            });
          })();
        });
      });
    });
  }
  // 同一個景的重複照片：有主角的全部留下，風景照拿掉；整組都是風景就留最好的一張。回傳 { 不放的 id: 留下的 id }
  function sceneDups(recs) {
    var L = recs.filter(function (r) { return isPhoto(r) && VIS[r.id] && r.takenAt; }).sort(byTime), G = [], out = {};
    var tm = function (r) { return Date.parse(String(r.takenAt).slice(0, 19)) || 0; }, main = function (r) { var k = peopleKind(r); return k === 'g' || k === 'p'; };
    var sim = function (a, b) { var x = VIS[a.id].e, y = VIS[b.id].e, d = 0, p = 0, q = 0; for (var i = 0; i < x.length; i++) { d += x[i] * y[i]; p += x[i] * x[i]; q += y[i] * y[i]; } return d / Math.sqrt(p * q || 1); };
    L.forEach(function (r) {
      var best = null, bs = 0, m = main(r), t = tm(r);
      G.slice(-6).forEach(function (g) {
        var z = g[g.length - 1]; if (t - tm(z) > 600000 || effDay(z) !== effDay(r)) return;
        g.forEach(function (q) { var s = sim(r, q) - (main(q) !== m ? 0.6 : 0.72); if (s >= 0 && (!best || s > bs)) { best = g; bs = s; } });
      });
      if (best) best.push(r); else G.push([r]);
    });
    G.forEach(function (g) {
      if (g.length < 2) return;
      var ms = g.filter(main), keep = ms[0];
      if (!keep) keep = g.slice().sort(function (a, b) { var x = VIS[a.id], y = VIS[b.id]; return ((b.note ? 1 : 0) - (a.note ? 1 : 0)) || (y.a - x.a) || (y.sh - x.sh); })[0];
      g.forEach(function (r) { if (r !== keep && !main(r) && !r.note && !VIS[r.id].keep) out[r.id] = keep.id; });   // 寫了說明、或你指定要放的不拿掉
    });
    return out;
  }
  function keepInBook(id, on) { if (VIS[id]) { VIS[id].keep = on ? 1 : 0; visPut([VIS[id]]); } }

  window.JournalAPI = {
    peopleKind: peopleKind, detectPeople: detectPeople, sceneDups: sceneDups, keepInBook: keepInBook, effDay: effDay,
    items: function () { return ALL; }, groupsFor: groupsFor, placesOf: placesOf, placeTitle: placeTitle,
    isPhoto: isPhoto, isNote: isNote, who: who, byTime: byTime, dayById: dayById, dayDate: dayDate, tripRange: tripRange,
    authorsAll: authorsAll, thumbURL: tURL, saveFiles: saveFiles, toast: toast, openSheet: openSheet, unlock: unlock,
    esc: esc, lsGet: lsGet, lsSet: lsSet, safe: safe, mb: mb
  };

  /* ---------------- 景點介紹視窗裡的紀錄 ---------------- */
  function onModal(title) {
    var body = document.querySelector('#modalOverlay .modal-body'); if (!body) return;
    var box = body.querySelector('.jr-modal'); if (!box) { box = document.createElement('div'); box.className = 'jr-modal'; body.appendChild(box); }
    var day = curDay(), its = ALL.filter(function (r) { return effDay(r) === day.id && r.place === title; }).sort(byTime);
    var ps = its.filter(isPhoto), ns = its.filter(isNote);
    box.style.setProperty('--day-color', day.color);
    box.innerHTML = '<div class="jr-modal-head"><b>📷 我們在這裡的紀錄' + (its.length ? '（' + its.length + '）' : '') + '</b></div>' +
      (ns.length ? '<div class="jr-notes">' + ns.map(noteHTML).join('') + '</div>' : '') +
      (ps.length ? '<div class="jr-strip">' + ps.map(thumbHTML).join('') + '</div>' : '') +
      '<div class="jr-toolbar" style="margin:6px 0 0"><button class="jr-btn ' + (its.length ? '' : 'gold ') + '" type="button" data-m="p">📷 新增照片</button><button class="jr-btn ' + (its.length ? '' : 'gold ') + '" type="button" data-m="n">✍️ 寫見聞</button></div>';
    box.querySelector('[data-m="p"]').onclick = function () { pickPhotos({ day: day.id, place: title }); };
    box.querySelector('[data-m="n"]').onclick = function () { openNote({ day: day.id, place: title }); };
    $$('.jr-thumb', box).forEach(function (b) { b.onclick = function () { openLightbox(ps, b.dataset.id); }; });
    $$('.jr-note', box).forEach(function (b) { b.onclick = function () { openNote(null, ALL.filter(function (x) { return x.id === b.dataset.nid; })[0]); }; });
  }

  /* ---------------- 啟動 ---------------- */
  function refresh() {
    render();
    var ov = document.getElementById('modalOverlay');
    if (ov && ov.classList.contains('show')) { var t = document.getElementById('modalTitle'); if (t) onModal(t.textContent); }
    if (typeof window.onJournalChange === 'function') { try { window.onJournalChange(); } catch (e) {} }
  }
  function init() {
    mount = document.getElementById('journalMount');
    if (!mount) { mount = document.createElement('div'); mount.id = 'journalMount'; var m = document.querySelector('main'); if (m) m.appendChild(mount); }
    mount.addEventListener('click', onMountClick);
    fab = document.createElement('button'); fab.className = 'jr-fab'; fab.type = 'button'; fab.setAttribute('aria-label', '記錄這一刻');
    fab.innerHTML = '<span class="cam">📷</span><span class="txt">記錄這一刻</span>';
    fab.onclick = function () { openChooser(null); };
    document.body.appendChild(fab);
    setInterval(function () { fab.classList.toggle('lift', !!document.querySelector('.acx-install')); }, 1500);
    reload().catch(function () { toast('這個瀏覽器無法儲存紀錄（可能是無痕模式）'); }).then(render);
  }
  window.Journal = {
    onDay: function () { if (selecting) { selecting = false; selected = {}; } render(); },
    onModal: function (t) { try { onModal(t); } catch (e) {} },
    // 從「必看文物」直接新增照片：記在目前這一天、這個景點，說明預先填上文物名稱
    addPhoto: function (p) { pickPhotos({ day: curDay().id, place: p.place, note: p.note || '' }); },
    countPhotos: function (place, notePrefix) {
      return ALL.filter(function (r) { return isPhoto(r) && r.place === place && String(r.note || '').indexOf(notePrefix) === 0; }).length;
    }
  };
  init();
})();
