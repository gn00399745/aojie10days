// 相約奧捷：旅遊書排版引擎（歐洲聖誕雜誌風「奧捷note」）
// 把大家的照片與見聞，自動排成可送印的雜誌風相片書 PDF（含 3mm 出血、300dpi）
// 版面以「直式雜誌頁」為單位設計：文庫本／直式寫真本一頁一個雜誌頁；橫式寫真本一頁放左右兩個雜誌頁（像攤開的雜誌）
// 插畫（雪花、冬青、聖誕星、紙膠帶、條紋、牛皮紙卡）都是程式即時繪製的向量圖，沒有版權問題
(function () {
  'use strict';
  var SERIF = '"Noto Serif TC","Songti TC","STSong","Noto Serif CJK TC","Source Han Serif TC","PMingLiU",serif';
  var SANS = '"PingFang TC","Noto Sans TC","Heiti TC","Noto Sans CJK TC","Microsoft JhengHei",sans-serif';
  var LOGO = '"Pacifico","Snell Roundhand","Brush Script MT",cursive';
  var HAND = '"Caveat","Bradley Hand","Segoe Print",cursive';
  var LAT = '"Josefin Sans","Avenir Next","Helvetica Neue",Arial,sans-serif';
  var BLEED = 3;
  var C = {
    paper: '#FAF8F1', ink: '#272323', soft: '#534E49', olive: '#2F6B45', oliveD: '#1D4A2E', red: '#A8202F',
    kraft: '#EADBC4', kraftD: '#C7AE8A', cream: '#FFF4D6', gold: '#C9A24A', pink: '#F6DADA', mint: '#DCEBDF',
    sand: '#F5EBD3', sky: '#E1EAF2', lav: '#EFE3E3', tape: 'rgba(201,162,74,.5)', tape2: 'rgba(80,140,100,.42)', tape3: 'rgba(200,60,70,.4)'
  };
  var INK = ['#A8202F', '#2F6B45', '#B0802A', '#2E5E86', '#7A3B6E', '#C0582A', '#3E7A6A', '#8A2A3C'];
  var CN = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
  // land：橫式（一頁放兩個雜誌頁）；tt：點點印（TinTint）尺寸，最少 40 頁
  var SIZES = {
    m: { label: '直式寫真本 14.4×19.2 cm', w: 144, h: 192, tt: true },
    a6: { label: '文庫本 A6 10.5×14.8 cm（直式）', w: 105, h: 148 },
    p: { label: '直式寫真本 19.5×26 cm', w: 195, h: 260, tt: true },
    s: { label: '橫式寫真本 19.2×14.4 cm', w: 192, h: 144, land: true, tt: true },
    l: { label: '橫式精裝寫真本 26×19.5 cm', w: 260, h: 195, land: true, tt: true }
  };
  var KIN = '，。、；：？！）」』〉》…—,.!?;:)～', OPEN = '（「『《〈(';

  /* ---------- 小工具 ---------- */
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; }
  function rnd(seed) { var a = Math.floor(hash(seed) * 4294967295); return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  var mctx = document.createElement('canvas').getContext('2d');
  function fontStr(size, fam, wt, k) { return (wt || 400) + ' ' + (size * k) + 'px ' + fam; }
  function wrap(text, size, fam, wt, maxW) {
    mctx.font = fontStr(size, fam, wt, 10);
    var out = [];
    String(text || '').split('\n').forEach(function (par) {
      var line = '';
      Array.from(par).forEach(function (ch) {
        var t = line + ch;
        if (line && mctx.measureText(t).width / 10 > maxW) {
          if (KIN.indexOf(ch) >= 0) { line = t; return; }
          var carry = '', arr = Array.from(line);
          while (arr.length > 1 && OPEN.indexOf(arr[arr.length - 1]) >= 0) carry = arr.pop() + carry;
          for (var k = arr.length - 1; k >= Math.max(1, arr.length - 4); k--) { if (arr[k] === '・' || arr[k] === ' ') { carry = arr.splice(k + 1).join('') + carry; break; } }
          out.push(arr.join('')); line = carry + ch;
        } else line = t;
      });
      out.push(line);
    });
    return out;
  }
  function clamp(lines, n) { if (lines.length <= n) return lines; var l = lines.slice(0, n); l[n - 1] = l[n - 1].replace(/.$/, '') + '…'; return l; }
  function textW(s, size, fam, wt) { mctx.font = fontStr(size, fam, wt, 10); return mctx.measureText(s).width / 10; }

  /* ---------- 畫筆：設計單位（頁寬 = 100）→ 像素 ---------- */
  // geo：{ mmW, mmH（裁切後實際尺寸）, dw, dh（設計單位）} ；pm：每毫米像素
  function Pen(geo, pm) {
    var s = geo.mmW / geo.dw, cv = document.createElement('canvas');
    cv.width = Math.round((geo.mmW + BLEED * 2) * pm); cv.height = Math.round((geo.mmH + BLEED * 2) * pm);
    var c = cv.getContext('2d'), b = BLEED / s;
    var p = { cv: c.canvas, c: c, b: b, ox: 0, rx0: -b, rx1: geo.dw + b, H: geo.dh, W: geo.dw };
    var P = function (u) { return (BLEED + (u + p.ox) * s) * pm; }, PY = function (u) { return (BLEED + u * s) * pm; }, L = function (u) { return u * s * pm; };
    p.P = P; p.PY = PY; p.L = L;
    // 切換到左右某一個雜誌頁（橫式）
    p.region = function (ox, x0, x1) { p.ox = ox; p.rx0 = x0; p.rx1 = x1; };
    p.font = function (size, fam, wt) { c.font = fontStr(size, fam, wt, s * pm); };
    p.rect = function (x, y, w, h, col) { c.fillStyle = col; c.fillRect(P(x), PY(y), L(w), L(h)); };
    p.bg = function (col) { p.rect(p.rx0, -b, p.rx1 - p.rx0, p.H + 2 * b, col); };
    p.rr = function (x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(P(x), PY(y), L(w), L(h), L(r)); else c.rect(P(x), PY(y), L(w), L(h)); };
    p.text = function (str, x, y, size, fam, wt, col, align, spacing) {
      p.font(size, fam, wt); c.fillStyle = col; c.textBaseline = 'alphabetic'; c.textAlign = align || 'left';
      if (spacing) { try { c.letterSpacing = L(spacing) + 'px'; } catch (e) {} }
      c.fillText(str, P(x), PY(y));
      if (spacing) { try { c.letterSpacing = '0px'; } catch (e) {} }
    };
    p.lines = function (lines, x, y, size, lh, fam, wt, col, align) { lines.forEach(function (l, i) { p.text(l, x, y + i * lh, size, fam, wt, col, align); }); return y + lines.length * lh; };
    // 直書：由右至左一欄一欄寫
    p.vtext = function (str, xRight, yTop, size, lh, colH, fam, wt, col) {
      var chars = Array.from(String(str).replace(/（/g, '︵').replace(/）/g, '︶').replace(/「/g, '﹁').replace(/」/g, '﹂').replace(/、/g, '︑').replace(/，/g, '︐').replace(/。/g, '︒').replace(/ー|—/g, '︱'));
      var per = Math.max(1, Math.floor(colH / size / 1.06)), x = xRight;
      p.font(size, fam, wt); c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      chars.forEach(function (ch, i) {
        if (ch === '\n') return;
        var col2 = Math.floor(i / per), row = i % per;
        c.fillText(ch, P(x - col2 * lh), PY(yTop + size * 0.88 + row * size * 1.06));
      });
      return Math.ceil(chars.length / per);
    };
    // 照片：裁切填滿；fit = true 時完整顯示
    // 照片一律完整顯示、絕不裁切；框的比例和照片不同時，空出來的地方用同一張照片的柔焦放大當底
    // 照片一律完整顯示、不裁切、不加柔焦補邊：框比例不同時，旁邊留紙色
    p.img = function (img, x, y, w, h) {
      if (!img) { p.rect(x, y, w, h, '#ECE7DB'); return; }
      var iw = img.width, ih = img.height, k = Math.min(L(w) / iw, L(h) / ih), dw = iw * k, dh = ih * k;
      c.drawImage(img, P(x) + (L(w) - dw) / 2, PY(y) + (L(h) - dh) / 2, dw, dh);
      var kk = L(1); return { x: x + (L(w) - dw) / 2 / kk, y: y + (L(h) - dh) / 2 / kk, w: dw / kk, h: dh / kk };
    };
    // 原本的滿版照片：改成放在版心內（上 8、左右 7、下 10），完整不裁切
    p.imgSafe = function (img, ox, oy, ow, oh, ix, iy, iw2, ih2) {
      var x0 = Math.max(ix, 7), y0 = Math.max(iy, 8), x1 = Math.min(ix + iw2, p.W - 7), y1 = Math.min(iy + ih2, p.H - 10);
      return p.img(img, x0, y0, x1 - x0, y1 - y0);
    };
    p.rot = function (cx, cy, a, fn) { c.save(); c.translate(P(cx), PY(cy)); c.rotate(a); c.translate(-P(cx), -PY(cy)); fn(); c.restore(); };
    p.shadow = function (on, blur, dy) { if (on) { c.shadowColor = 'rgba(60,40,20,.28)'; c.shadowBlur = L(blur || 1.4); c.shadowOffsetY = L(dy == null ? 0.5 : dy); } else { c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetY = 0; } };
    return p;
  }

  /* ---------- 裝飾 ---------- */
  // 粉彩紙膠帶條紋背景（邊緣微微不規則）
  function stripes(p, seed, alpha) {
    var r = rnd(seed), cols = [C.pink, C.mint, C.sand, C.sky, C.lav], y = -p.b, c = p.c;
    p.bg(C.paper);
    c.save(); c.globalAlpha = alpha == null ? 0.55 : alpha;
    while (y < p.H + p.b) {
      var h = 9 + r() * 10, gap = 3 + r() * 7, col = cols[Math.floor(r() * cols.length)];
      c.fillStyle = col; c.beginPath();
      c.moveTo(p.P(p.rx0), p.PY(y));
      for (var x = p.rx0; x <= p.rx1; x += 4) c.lineTo(p.P(x), p.PY(y + (r() - 0.5) * 0.7));
      for (var x2 = p.rx1; x2 >= p.rx0; x2 -= 4) c.lineTo(p.P(x2), p.PY(y + h + (r() - 0.5) * 0.7));
      c.closePath(); c.fill();
      y += h + gap;
    }
    c.restore();
  }
  // 散落的小圓點（像腳印）
  function dots(p, seed, n, x0, y0, x1, y1) {
    var r = rnd(seed + 'd'), c = p.c; c.save(); c.fillStyle = 'rgba(201,162,74,.5)';
    for (var i = 0; i < n; i++) { var x = x0 + r() * (x1 - x0), y = y0 + r() * (y1 - y0); c.beginPath(); c.ellipse(p.P(x), p.PY(y), p.L(0.9 + r() * 0.5), p.L(0.6 + r() * 0.3), r() * 3, 0, Math.PI * 2); c.fill(); }
    c.restore();
  }
  // 雪花（六角放射，取代原本的銀杏）
  function ginkgo(p, x, y, sz, rot, col) {
    p.rot(x, y, rot || 0, function () {
      var c = p.c, R = sz * 0.95; c.strokeStyle = col || '#8FB3CC'; c.lineCap = 'round';
      for (var k = 0; k < 6; k++) {
        var a = k * Math.PI / 3, ca = Math.cos(a), sa = Math.sin(a);
        c.lineWidth = p.L(sz * 0.09);
        c.beginPath(); c.moveTo(p.P(x), p.PY(y)); c.lineTo(p.P(x + ca * R), p.PY(y + sa * R)); c.stroke();
        c.lineWidth = p.L(sz * 0.07);
        [0.45, 0.7].forEach(function (t, j) {
          var bx = x + ca * R * t, by = y + sa * R * t, bl = R * (j ? 0.2 : 0.28);
          [-1, 1].forEach(function (sg) { var b = a + sg * Math.PI / 4; c.beginPath(); c.moveTo(p.P(bx), p.PY(by)); c.lineTo(p.P(bx + Math.cos(b) * bl), p.PY(by + Math.sin(b) * bl)); c.stroke(); });
        });
      }
      c.fillStyle = col || '#8FB3CC'; c.beginPath(); c.arc(p.P(x), p.PY(y), p.L(sz * 0.12), 0, Math.PI * 2); c.fill();
    });
  }
  // 冬青葉＋紅漿果（取代原本的楓葉）
  function maple(p, x, y, sz, rot, col) {
    p.rot(x, y, rot || 0, function () {
      var c = p.c;
      function leaf(ang) {
        c.save(); c.translate(p.P(x), p.PY(y)); c.rotate(ang);
        var L = p.L(sz), W = p.L(sz * 0.34);
        c.fillStyle = col || '#2F6B45'; c.beginPath(); c.moveTo(0, 0);
        var n = 4;
        for (var i = 1; i <= n; i++) { var t = i / n, w = W * Math.sin(Math.PI * Math.min(0.92, t)) * (i % 2 ? 1.15 : 0.75); c.quadraticCurveTo(L * (t - 0.12), -w * 0.5, L * t, -w); if (i < n) c.lineTo(L * (t + 0.02), -w * 0.6); }
        c.lineTo(L * 1.05, 0);
        for (var j = n; j >= 1; j--) { var t2 = j / n, w2 = W * Math.sin(Math.PI * Math.min(0.92, t2)) * (j % 2 ? 1.15 : 0.75); c.lineTo(L * t2, w2); c.quadraticCurveTo(L * (t2 - 0.12), w2 * 0.5, L * (t2 - 0.2), w2 * 0.6); }
        c.closePath(); c.fill();
        c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = p.L(sz * 0.04); c.beginPath(); c.moveTo(0, 0); c.lineTo(L * 0.95, 0); c.stroke();
        c.restore();
      }
      leaf(-Math.PI * 0.85); leaf(-Math.PI * 0.15);
      var bc = '#C62D3A';
      [[0, -0.12], [-0.2, 0.08], [0.2, 0.08]].forEach(function (q) {
        c.fillStyle = bc; c.beginPath(); c.arc(p.P(x + q[0] * sz), p.PY(y + q[1] * sz), p.L(sz * 0.17), 0, Math.PI * 2); c.fill();
        c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.arc(p.P(x + q[0] * sz - sz * 0.05), p.PY(y + q[1] * sz - sz * 0.05), p.L(sz * 0.05), 0, Math.PI * 2); c.fill();
      });
    });
  }
  // 五角聖誕星
  function star(p, x, y, sz, rot, col) {
    p.rot(x, y, rot || 0, function () {
      var c = p.c; c.fillStyle = col || '#D4A843'; c.beginPath();
      for (var i = 0; i < 10; i++) { var r = i % 2 ? sz * 0.42 : sz, a = -Math.PI / 2 + i * Math.PI / 5; var X = p.P(x + Math.cos(a) * r), Y = p.PY(y + Math.sin(a) * r); if (i) c.lineTo(X, Y); else c.moveTo(X, Y); }
      c.closePath(); c.fill();
    });
  }
  function leaves(p, seed, spots) {
    var r = rnd(seed + 'L');
    spots.forEach(function (s) {
      var k = r(), rot = r() * 1.2 - 0.6;
      if (k < 0.4) ginkgo(p, s[0], s[1], s[2] * 0.8, rot, r() < 0.5 ? undefined : '#C9A24A');
      else if (k < 0.75) maple(p, s[0], s[1], s[2], rot);
      else star(p, s[0], s[1], s[2] * 0.7, rot * 0.4);
    });
  }
  // 紙膠帶
  function tape(p, cx, cy, w, rot, col) {
    p.rot(cx, cy, rot, function () {
      var c = p.c, x = cx - w / 2, h = w * 0.32;
      c.fillStyle = col || C.tape; c.beginPath(); c.moveTo(p.P(x), p.PY(cy - h / 2));
      for (var i = 0; i <= 6; i++) c.lineTo(p.P(x + (i % 2 ? 0.5 : 0)), p.PY(cy - h / 2 + i * h / 6));
      c.lineTo(p.P(x + w), p.PY(cy + h / 2));
      for (var j = 6; j >= 0; j--) c.lineTo(p.P(x + w - (j % 2 ? 0.5 : 0)), p.PY(cy - h / 2 + j * h / 6));
      c.closePath(); c.fill();
    });
  }
  // 「奧捷note」刊頭
  function masthead(p, x, y, sz, col, shadow) {
    var c = p.c;
    if (shadow) p.shadow(true, sz * 0.12, sz * 0.03);
    p.text('奧捷', x, y, sz, SERIF, 900, col);
    var w = textW('奧捷', sz, SERIF, 900);
    p.text('note', x + w + sz * 0.08, y - sz * 0.02, sz * 0.82, LOGO, 400, col);
    p.shadow(false);
    return w + sz * 0.08 + textW('note', sz * 0.82, LOGO, 400);
  }
  function smallMast(p, x, y, sz, col) { p.text('奧捷', x, y, sz, SERIF, 900, col); p.text('note', x + textW('奧捷', sz, SERIF, 900) + sz * 0.05, y, sz * 0.8, LOGO, 400, col); }

  /* ---------- 第三版：九扇窗，每座城市各自的風格 ---------- */
  // 拿掉粉彩條紋、紙膠帶、小插圖與柔焦補邊：紙面一律乾淨的米白，照片平放不歪斜
  stripes = function (p) { p.bg(C.paper); };
  dots = function () {}; leaves = function () {}; tape = function () {};
  smallMast = function (p, x, y, sz) { mark(p, x + sz * 0.5, y - sz * 0.35, sz * 0.9); };
  var F = {
    serif: '"Noto Serif TC","Songti TC","STSong",serif',
    sans: '"Noto Sans TC","PingFang TC","Heiti TC","Microsoft JhengHei",sans-serif',
    kai: '"LXGW WenKai TC","Kaiti TC","BiauKai","STKaiti",serif',
    bodoni: '"Bodoni Moda","Didot","Bodoni 72",serif',
    corm: '"Cormorant Garamond","Garamond","Times New Roman",serif',
    fraun: '"Fraunces","Georgia",serif',
    josef: '"Josefin Sans","Futura","Avenir Next",sans-serif',
    archivo: '"Archivo Black","Arial Black",sans-serif',
    barlow: '"Barlow Condensed","Avenir Next Condensed","Arial Narrow",sans-serif'
  };
  // col：[主墨, 輔色1, 輔色2, 輔色3]；sky：封面窗格的天空
  var TH = {
    home: { col: ['#183556', '#BF3927', '#87ACC2', '#C89842'], zh: '桃園', la: 'Taoyuan', sky: '#1D3B63' },
    praha: { col: ['#092E24', '#896323', '#E8C477', '#B7C1AA'], zh: '布拉格', la: 'Praha', sky: '#0F3A2E' },
    karlovy: { col: ['#105653', '#8DB9AE', '#D59182', '#B7883C'], zh: '溫泉小鎮', la: 'Karlovy Vary', sky: '#D3E6DF' },
    plzen: { col: ['#193B27', '#B52920', '#D09B41', '#889253'], zh: '皮爾森', la: 'Plzeň', sky: '#F1E5C7' },
    krumlov: { col: ['#102C75', '#BC2727', '#527BB4', '#BDD4E7'], zh: '庫倫洛夫', la: 'Český Krumlov', sky: '#DCE8F4' },
    alps: { col: ['#073F49', '#17818A', '#AFCDDF', '#C63022'], zh: '國王湖', la: 'Königssee', sky: '#D3E6EE' },
    salzburg: { col: ['#781D30', '#AC5B59', '#BD8A37', '#E4C6A8'], zh: '薩爾茲堡', la: 'Salzburg', sky: '#7A2234' },
    hallstatt: { col: ['#415273', '#929DC2', '#C8C4DC', '#D39C54'], zh: '哈爾斯塔特', la: 'Hallstatt', sky: '#D9D3EA' },
    wien: { col: ['#141312', '#BE2019', '#AC7824', '#D1B987'], zh: '維也納', la: 'Wien', sky: '#8C1C17' }
  };
  var ORDER = ['home', 'praha', 'karlovy', 'plzen', 'krumlov', 'alps', 'salzburg', 'hallstatt', 'wien'];
  // 每天可能出現的城市（依行程先後）；同名地點（兩座舊城廣場、聖維特／聖維塔）靠這個分辨
  var DAYCITY = { 1: ['home'], 2: ['praha'], 3: ['praha'], 4: ['karlovy'], 5: ['karlovy', 'plzen', 'krumlov'], 6: ['krumlov', 'alps', 'salzburg'], 7: ['salzburg', 'hallstatt', 'wien'], 8: ['wien'], 9: ['wien', 'home'], 10: ['home'] };
  var KEYS = {
    home: /桃園|Taoyuan|TPE|溫暖的家/i,
    praha: /布拉格|Praha|Prague|Ambassador|高堡|Vyšehrad|天文鐘|泰恩|Týn|聖維特|黃金小巷|查理|伏爾塔瓦|遊船|瓦茨拉夫|烤鴨|舊城廣場/i,
    karlovy: /卡羅維|Karlovy|瑪利安斯凱|Mariánsk|溫泉|迴廊|豬腳|Morris/i,
    plzen: /皮爾森|Plzeň|Plzen|Pilsner|百威|Budvar|Budějovic|啤酒/i,
    krumlov: /庫倫洛夫|Krumlov|CK|彩繪塔|聖維塔|舊城廣場|古城|Svornosti/i,
    alps: /國王湖|Königssee|Koenigssee|鹽礦|Berchtesgaden|巴爾多祿茂|Bartholom|烤雞/i,
    salzburg: /薩爾茲堡|Salzburg|米拉貝爾|Mirabell|莫札特|Mozart|格特萊德|Getreide|Amadeo/i,
    hallstatt: /哈爾斯塔特|哈修塔特|Hallstatt|湖區|鱒魚/i,
    wien: /維也納|Wien|Vienna|潘朵芙|Parndorf|Outlet|熊布朗|Schönbrunn|百水|Hundertwasser|史蒂芬|Stephans|霍夫堡|Hofburg|歌劇院|Oper|市政廳|卡爾教堂|肋排|Senator|平安夜/i
  };
  var T = TH.praha, BASE = { olive: C.olive, oliveD: C.oliveD, red: C.red };
  function useTheme(key) {
    T = TH[key] || TH.praha;
    C.olive = T.col[0]; C.oliveD = T.col[0]; C.red = key === 'praha' || key === 'hallstatt' ? '#A8202F' : T.col[1];
  }
  function hexA(hex, a) { var n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  var ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  function tripYear() { return String(window.JournalAPI.tripRange()).slice(0, 4); }
  function dmy(d, sep) { var s = window.JournalAPI.dayDate(d).split('/'); if (s.length < 2) return ''; sep = sep == null ? '  ' : sep; return s[1] + sep + ROMAN[+s[0]] + sep + tripYear(); }
  function fitSize(str, fam, wt, max, w) { var tw = textW(str, max, fam, wt); return tw > w ? max * w / tw : max; }
  // 地標插畫（images/book/*.webp，透明底）
  // 小圖（images/book/s/）會先存進手機；載入失敗會重試，再不行改用另一種尺寸，並記下缺了哪張，絕不默默留白
  var ARTP = {}, ARTI = {}, artMiss = {};
  function artTry(url, n) {
    var ctl = window.AbortController ? new AbortController() : null, t = setTimeout(function () { if (ctl) ctl.abort(); }, 20000);
    return fetch(url + (n ? '?r=' + n + '-' + Date.now() : ''), ctl ? { signal: ctl.signal } : {}).then(function (r) { if (!r.ok) throw new Error('http'); return r.blob(); }).then(function (b) {
      return new Promise(function (res, rej) {
        var u = URL.createObjectURL(b), im = new Image();
        im.onload = function () {
          try {   // 確認真的畫得出來（記憶體不足時會載入成功卻是空的）
            var cv = document.createElement('canvas'); cv.width = 24; cv.height = 16; var x = cv.getContext('2d'); x.drawImage(im, 0, 0, 24, 16);
            var d = x.getImageData(0, 0, 24, 16).data, a = 0; for (var i = 3; i < d.length; i += 4) a += d[i];
            if (a > 2000) return res(im);
          } catch (e) {}
          URL.revokeObjectURL(u); rej(new Error('blank'));
        };
        im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('decode')); };
        im.src = u;
      });
    }).then(function (im) { clearTimeout(t); return im; }, function (e) {
      clearTimeout(t);
      if (n >= 2) throw e;
      return new Promise(function (r) { setTimeout(r, 500 * (n + 1)); }).then(function () { return artTry(url, n + 1); });
    });
  }
  function loadArt(key, hi) {
    var big = 'images/book/' + key + '.webp', small = 'images/book/s/' + key + '.webp', id = key + (hi ? '@' : '');
    if (!ARTP[id]) ARTP[id] = artTry(hi ? big : small, 0).catch(function () { return artTry(hi ? small : big, 0); }).then(function (im) { delete artMiss[key]; return im; }, function () { delete ARTP[id]; artMiss[key] = 1; return null; });
    return ARTP[id].then(function (im) { if (im) ARTI[key] = im; else if (ARTI[key]) delete artMiss[key]; return im; });
  }
  function art(p, key, x, y, w, h, va) {
    var im = ARTI[key]; if (!im) return null;
    var ar = im.width / im.height, aw = Math.min(w, h * ar), ah = aw / ar, ax = x + (w - aw) / 2, ay = va === 't' ? y : va === 'c' ? y + (h - ah) / 2 : y + h - ah;
    var c = p.c; c.save(); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(im, p.P(ax), p.PY(ay), p.L(aw), p.L(ah)); c.restore();
    return { x: ax, y: ay, w: aw, h: ah };
  }
  function ln(p, x1, y1, x2, y2, col, w) { var c = p.c; c.beginPath(); c.moveTo(p.P(x1), p.PY(y1)); c.lineTo(p.P(x2), p.PY(y2)); c.strokeStyle = col; c.lineWidth = p.L(w || 0.2); c.stroke(); }
  function circ(p, x, y, r, fill, stroke, w) { var c = p.c; c.beginPath(); c.arc(p.P(x), p.PY(y), p.L(r), 0, Math.PI * 2); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = p.L(w || 0.2); c.stroke(); } }
  function star4(p, cx, cy, r, col, pts, inner) {
    pts = pts || 4; inner = inner || 0.3; var c = p.c; c.beginPath();
    for (var i = 0; i < pts * 2; i++) { var a = -Math.PI / 2 + i * Math.PI / pts, rr = i % 2 ? r * inner : r; c.lineTo(p.P(cx + Math.cos(a) * rr), p.PY(cy + Math.sin(a) * rr)); }
    c.closePath(); c.fillStyle = col; c.fill();
  }
  function candle(p, cx, by, s, col, body) {
    var c = p.c;
    p.rect(cx - s * 0.32, by - s * 2.1, s * 0.64, s * 1.8, body || '#F4E7C6');
    c.strokeStyle = col; c.lineWidth = p.L(s * 0.08); c.strokeRect(p.P(cx - s * 0.32), p.PY(by - s * 2.1), p.L(s * 0.64), p.L(s * 1.8));
    c.beginPath(); c.ellipse(p.P(cx), p.PY(by - s * 2.55), p.L(s * 0.2), p.L(s * 0.42), 0, 0, Math.PI * 2); c.fillStyle = col; c.fill();
    ln(p, cx - s * 0.75, by - s * 0.25, cx + s * 0.75, by - s * 0.25, col, s * 0.12);
  }
  function holly(p, x, y, s) {
    var c = p.c;
    [[-0.6, -0.5], [0.6, 0.5]].forEach(function (a) { c.save(); c.translate(p.P(x + a[0] * s * 1.1), p.PY(y)); c.rotate(a[1]); c.beginPath(); c.ellipse(0, 0, p.L(s * 1.1), p.L(s * 0.45), 0, 0, Math.PI * 2); c.fillStyle = '#2F5E3A'; c.fill(); c.restore(); });
    circ(p, x - s * 0.25, y + s * 0.45, s * 0.32, '#B8282C'); circ(p, x + s * 0.3, y + s * 0.5, s * 0.32, '#B8282C'); circ(p, x, y + s * 0.85, s * 0.32, '#B8282C');
  }
  // 各章的小標記：照片頁標題旁只放這一個小東西
  function mark(p, x, y, s, key) {
    key = key || (T === TH.home ? 'home' : ORDER.filter(function (k) { return TH[k] === T; })[0]);
    var c = p.c, k = T.col;
    if (key === 'praha') { c.beginPath(); c.moveTo(p.P(x - s * 0.5), p.PY(y + s * 0.7)); c.lineTo(p.P(x - s * 0.5), p.PY(y)); c.arc(p.P(x), p.PY(y), p.L(s * 0.5), Math.PI, 0); c.lineTo(p.P(x + s * 0.5), p.PY(y + s * 0.7)); c.strokeStyle = '#9A7330'; c.lineWidth = p.L(0.22); c.stroke(); star4(p, x, y - s * 0.05, s * 0.22, '#9A7330'); }
    else if (key === 'wien') { for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++) if ((i + j) % 2 === 0 || (i === 2 && j === 2)) p.rect(x - s * 0.5 + i * s / 3, y - s * 0.5 + j * s / 3, s / 3, s / 3, i === 2 && j === 2 ? k[1] : k[0]); }
    else if (key === 'krumlov') { circ(p, x, y, s * 0.5, null, k[1], 0.2); circ(p, x, y, s * 0.36, null, k[1], 0.1); star4(p, x, y, s * 0.18, k[1], 5, 0.45); }
    else if (key === 'karlovy') { for (var q = -1; q <= 1; q++) p.rect(x + q * s * 0.3 - s * 0.06, y - s * 0.45, s * 0.12, s * 0.9, k[0]); p.rect(x - s * 0.5, y - s * 0.55, s, s * 0.1, k[3]); }
    else if (key === 'plzen') { circ(p, x, y, s * 0.5, k[1], k[2], 0.15); circ(p, x, y, s * 0.2, k[2]); }
    else if (key === 'alps') { c.beginPath(); c.moveTo(p.P(x - s * 0.6), p.PY(y + s * 0.2)); c.lineTo(p.P(x - s * 0.1), p.PY(y - s * 0.5)); c.lineTo(p.P(x + s * 0.2), p.PY(y - s * 0.1)); c.lineTo(p.P(x + s * 0.35), p.PY(y - s * 0.3)); c.lineTo(p.P(x + s * 0.6), p.PY(y + s * 0.2)); c.strokeStyle = k[0]; c.lineWidth = p.L(0.22); c.stroke(); ln(p, x - s * 0.5, y + s * 0.45, x + s * 0.5, y + s * 0.45, k[1], 0.2); }
    else if (key === 'salzburg') { for (var t = 0; t < 3; t++) ln(p, x - s * 0.6, y - s * 0.3 + t * s * 0.3, x + s * 0.6, y - s * 0.3 + t * s * 0.3, k[2], 0.1); star4(p, x + s * 0.2, y, s * 0.3, k[0], 5, 0.45); }
    else if (key === 'hallstatt') { ln(p, x - s * 0.7, y + s * 0.2, x + s * 0.7, y + s * 0.2, k[0], 0.15); circ(p, x + s * 0.3, y - s * 0.2, s * 0.14, k[3]); }
    else star4(p, x, y, s * 0.5, k[3] || '#C89842');
  }

  /* ---------- 九章章首（直式設計，頁寬 100；H = 頁高） ---------- */
  function stamp(p, x, y, w, h, key, bg, ink) {
    var c = p.c;
    p.shadow(true, 0.6, 0.2); p.rect(x, y, w, h, '#FFFFFF'); p.shadow(false);
    for (var u = x + 0.6; u <= x + w; u += 1.2) { circ(p, u, y, 0.32, C.paper); circ(p, u, y + h, 0.32, C.paper); }
    for (var v = y + 0.6; v <= y + h; v += 1.2) { circ(p, x, v, 0.32, C.paper); circ(p, x + w, v, 0.32, C.paper); }
    var ix = x + 1.5, iy = y + 1.5, iw = w - 3, ih = h - 3, im = ARTI[key];
    c.save(); c.beginPath(); c.rect(p.P(ix), p.PY(iy), p.L(iw), p.L(ih)); c.clip(); p.rect(ix, iy, iw, ih, bg);
    if (im) { var ar = im.width / im.height, dh = ih * 1.05, dw = dh * ar; c.drawImage(im, p.P(ix + iw * 0.5 - dw * 0.58), p.PY(iy + ih - dh), p.L(dw), p.L(dh)); }
    c.restore();
    c.strokeStyle = ink; c.lineWidth = p.L(0.2); c.strokeRect(p.P(ix), p.PY(iy), p.L(iw), p.L(ih));
  }
  function postmark(p, x, y, r, col, l1, l2) {
    p.rot(x, y, -0.16, function () {
      circ(p, x, y, r, null, col, 0.28); circ(p, x, y, r - 1.1, null, col, 0.12);
      p.text(l1, x, y - 1, r * 0.3, F.sans, 700, col, 'center', 0.2);
      p.text(l2, x, y + r * 0.42, r * 0.34, F.fraun, 600, col, 'center');
    });
    var c = p.c; c.strokeStyle = col; c.lineWidth = p.L(0.2);
    for (var k = 0; k < 3; k++) { c.beginPath(); for (var u = 0; u <= 10; u += 0.25) { var xx = x - r - 11 + u, yy = y - 1.5 + k * 1.5 + Math.sin(u * 1.4) * 0.45; if (u === 0) c.moveTo(p.P(xx), p.PY(yy)); else c.lineTo(p.P(xx), p.PY(yy)); } c.stroke(); }
  }
  function flourish(p, x, y, sx) {
    var c = p.c, gold = '#B7883C', P = p.P, PY = p.PY;
    c.save(); c.lineCap = 'round';
    c.strokeStyle = gold; c.lineWidth = p.L(0.35); c.beginPath(); c.moveTo(P(x), PY(y + 34)); c.bezierCurveTo(P(x), PY(y + 12), P(x + sx * 4), PY(y + 3), P(x + sx * 17), PY(y + 2)); c.stroke();
    c.beginPath(); c.arc(P(x + sx * 17), PY(y + 4.2), p.L(2.2), -Math.PI / 2, sx > 0 ? Math.PI * 0.6 : Math.PI * 0.4, sx < 0); c.stroke();
    c.strokeStyle = '#8DB9AE'; c.lineWidth = p.L(0.7); c.beginPath(); c.moveTo(P(x + sx * 2.2), PY(y + 27)); c.bezierCurveTo(P(x + sx * 2.2), PY(y + 11), P(x + sx * 8), PY(y + 5.5), P(x + sx * 22), PY(y + 6.5)); c.stroke();
    c.restore();
    [[9, 9.5], [10.7, 8.4], [9.8, 11.2], [12, 10.4]].forEach(function (b) { circ(p, x + sx * b[0], y + b[1], 0.85, '#C0525A'); });
    c.beginPath(); c.moveTo(P(x + sx * 4.5), PY(y + 15)); c.quadraticCurveTo(P(x + sx * 5.6), PY(y + 17.5), P(x + sx * 4.5), PY(y + 18.4)); c.quadraticCurveTo(P(x + sx * 3.4), PY(y + 17.5), P(x + sx * 4.5), PY(y + 15)); c.fillStyle = 'rgba(183,136,60,.35)'; c.fill(); c.strokeStyle = gold; c.lineWidth = p.L(0.15); c.stroke();
  }
  function hop(p, x, y, s) {
    var c = p.c;
    for (var i = 0; i < 4; i++) { c.beginPath(); c.ellipse(p.P(x), p.PY(y - s * 0.6 + i * s * 0.42), p.L(s * (0.55 - i * 0.08)), p.L(s * 0.32), 0, 0, Math.PI * 2); c.fillStyle = '#9AA65A'; c.fill(); c.strokeStyle = '#5E6B2E'; c.lineWidth = p.L(0.12); c.stroke(); }
    ln(p, x, y - s * 1.1, x, y - s * 0.75, '#5E6B2E', 0.2);
  }
  function lyre(p, x, y, col) {
    var c = p.c; c.save(); c.strokeStyle = col; c.lineWidth = p.L(0.28);
    c.beginPath(); c.arc(p.P(x), p.PY(y), p.L(5.2), 0, Math.PI * 2); c.stroke();
    c.lineWidth = p.L(0.38); c.beginPath(); c.moveTo(p.P(x - 2.4), p.PY(y - 3)); c.quadraticCurveTo(p.P(x - 3.5), p.PY(y + 2.6), p.P(x), p.PY(y + 3)); c.quadraticCurveTo(p.P(x + 3.5), p.PY(y + 2.6), p.P(x + 2.4), p.PY(y - 3)); c.stroke();
    c.beginPath(); c.moveTo(p.P(x - 2.7), p.PY(y - 2.2)); c.lineTo(p.P(x + 2.7), p.PY(y - 2.2)); c.stroke();
    c.lineWidth = p.L(0.12); for (var i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(p.P(x + i * 0.9), p.PY(y - 2.2)); c.lineTo(p.P(x + i * 0.9), p.PY(y + 2.5)); c.stroke(); }
    c.restore(); ln(p, x, y - 5.2, x, y - 9, col, 0.25);
  }
  var OPENER = {
    praha: function (p, d, H) {
      var c = p.c, gold = '#9A7330', pine = T.col[0], R = 41, cy = 8 + R, bot = H - 13;
      c.beginPath(); c.moveTo(p.P(44), p.PY(bot)); c.lineTo(p.P(9), p.PY(bot)); c.lineTo(p.P(9), p.PY(cy)); c.arc(p.P(50), p.PY(cy), p.L(R), Math.PI, 0); c.lineTo(p.P(91), p.PY(bot)); c.lineTo(p.P(56), p.PY(bot));
      c.strokeStyle = gold; c.lineWidth = p.L(0.25); c.stroke();
      star4(p, 50, 16, 3.2, gold); star4(p, 50, 16, 1.6, gold, 4, 0.3);
      p.text(pad2(d.id), 50, 40, 22, F.bodoni, 600, gold, 'center');
      p.text(dmy(d), 50, 47, 3.1, F.sans, 500, gold, 'center', 0.5);
      ln(p, 30, 50.5, 70, 50.5, gold, 0.12); star4(p, 50, 50.5, 0.9, gold, 4, 0.5);
      p.text('Praha', 50, 63, 12, F.bodoni, 'italic 600', pine, 'center');
      p.text(T.zh, 50, 72.5, 7.6, F.serif, 900, pine, 'center', 0.8);
      art(p, 'praha', 13, 75, 74, bot - 5 - 75, 'b');
      candle(p, 50, bot + 0.6, 1.7, gold);
    },
    wien: function (p, d, H) {
      var red = T.col[1], blk = T.col[0], gold = T.col[2], dn = pad2(d.id), nw = textW(dn, 24, F.josef, 700);
      p.text(dn, 7, 27, 24, F.josef, 700, red);
      p.text(dmy(d, '. ').replace(/ (\d{4})$/, ' $1'), 7 + nw + 3, 20, 4, F.josef, 700, blk);
      p.text('WIEN', 7, 47, fitSize('WIEN', F.archivo, 400, 22, 64), F.archivo, 400, blk);
      ln(p, 76.5, 8, 76.5, 52, blk, 0.35);
      p.vtext('維也納', 88, 8, 11.5, 12, 44, F.sans, 900, blk);
      for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++) p.rect(7 + i * 1.6, 52 + j * 1.6, 1.6, 1.6, i === 2 && j === 2 ? red : (i + j) % 2 ? C.paper : blk);
      star4(p, 16.5, 54.4, 2.3, gold, 8, 0.45);
      art(p, 'wien', 7, 59, 86, H - 59 - 13, 'b');
    },
    krumlov: function (p, d, H) {
      var blue = T.col[0], red = T.col[1], dn = pad2(d.id), nw = textW(dn, 20, F.fraun, 'italic 800'), s = window.JournalAPI.dayDate(d).split('/');
      p.text(dn, 7, 25, 20, F.fraun, 'italic 800', blue);
      p.text(dmy(d, '.'), 7 + nw + 3, 18.5, 3.1, F.sans, 500, red, 'left', 0.3);
      stamp(p, 70, 6, 23, 28, 'krumlov', T.col[3], blue);
      postmark(p, 66.5, 30, 6.8, red, 'ČESKÝ KRUMLOV', s[1] + '.' + ROMAN[+s[0]] + '.' + tripYear().slice(2));
      p.text('Český Krumlov', 7, 49, fitSize('Český Krumlov', F.fraun, 'italic 800', 13, 86), F.fraun, 'italic 800', blue);
      p.text(T.zh, 7, 60, 9, F.kai, 700, blue, 'left', 0.8);
      art(p, 'krumlov', 7, 63, 86, H - 63 - 13, 'b');
    },
    karlovy: function (p, d, H) {
      var teal = T.col[0], gold = T.col[3];
      flourish(p, 7, 5, 1); flourish(p, 93, 5, -1);
      p.text(pad2(d.id), 50, 26, 15, F.corm, 600, gold, 'center');
      p.text(dmy(d), 50, 32, 2.9, F.sans, 500, gold, 'center', 0.6);
      ln(p, 38, 35.5, 62, 35.5, gold, 0.12);
      p.text('Karlovy Vary', 50, 48, fitSize('Karlovy Vary', F.corm, 'italic 600', 14.5, 74), F.corm, 'italic 600', teal, 'center');
      ln(p, 22, 53.6, 31, 53.6, teal, 0.12); ln(p, 69, 53.6, 78, 53.6, teal, 0.12);
      p.text('Mariánské Lázně', 50, 55, 5, F.corm, 'italic 600', teal, 'center');
      p.text(T.zh, 50, 65, 7.6, F.serif, 700, teal, 'center', 0.9);
      art(p, 'karlovy', 6, 68, 88, H - 68 - 12, 'b');
    },
    plzen: function (p, d, H, pg) {
      var g = T.col[0], red = T.col[1], gold = T.col[2], c = p.c, cy = 50, rx = 41, ry = 44, e = function (a, b, f, s, w) { c.beginPath(); c.ellipse(p.P(50), p.PY(cy), p.L(a), p.L(b), 0, 0, Math.PI * 2); if (f) { c.fillStyle = f; c.fill(); } if (s) { c.strokeStyle = s; c.lineWidth = p.L(w); c.stroke(); } };
      e(rx, ry, g); e(rx - 0.8, ry - 0.8, null, gold, 0.18); e(rx - 3, ry - 3, '#FBF6E8'); e(rx - 4.2, ry - 4.2, null, gold, 0.18);
      hop(p, 8.5, cy - 2, 2.4); hop(p, 91.5, cy - 2, 2.4);
      circ(p, 50, cy - ry + 1, 5, red, gold, 0.35);
      p.text(pad2(d.id), 50, cy - ry + 2.8, 5, F.fraun, 900, '#FFFFFF', 'center');
      p.text(dmy(d), 50, cy - ry + 12, 3.2, F.fraun, 600, g, 'center', 0.2);
      p.text('PLZEŇ', 50, cy - ry + 26, fitSize('PLZEŇ', F.fraun, 900, 14, 56), F.fraun, 900, g, 'center');
      p.text(T.zh, 50, cy - ry + 35, 7, F.serif, 900, g, 'center', 0.8);
      art(p, 'plzen', 17, cy - ry + 37, 66, 42, 'c');
      p.text('— 1842 —', 50, cy + ry - 6.5, 3.4, F.fraun, 600, gold, 'center', 0.3);
      if (pg.budvar) {
        p.text('午餐・捷克百威', 50, cy + ry + 10, 6.2, F.serif, 900, red, 'center', 0.4);
        p.text('Budějovický Budvar', 50, cy + ry + 15.5, 4, F.fraun, 'italic 700', red, 'center');
      }
    },
    alps: function (p, d, H) {
      var dk = T.col[0], red = T.col[3], dn = pad2(d.id), nw = textW(dn, 12, F.barlow, 'italic 800');
      p.text(dn, 7, 17, 12, F.barlow, 'italic 800', red);
      p.text(dmy(d, ' '), 7 + nw + 2, 13, 4.4, F.barlow, 700, dk);
      ln(p, 7 + nw + 2, 15, 70, 15, red, 0.45);
      p.text('KÖNIGSSEE', 7, 32, fitSize('KÖNIGSSEE', F.barlow, 900, 15, 86), F.barlow, 900, dk);
      p.text(T.zh, 7, 43, 9, F.sans, 900, dk, 'left', 0.4);
      art(p, 'alps', 7, 45, 86, H - 45 - 36, 'c');
      var by = H - 33; p.rect(7, by, 86, 19, dk);
      ln(p, 11, by + 6, 17, by + 13, '#FFFFFF', 0.6); ln(p, 17, by + 6, 11, by + 13, '#FFFFFF', 0.6);
      p.rect(10, by + 5, 3, 1.6, '#FFFFFF'); p.rect(15, by + 5, 3, 1.6, '#FFFFFF');
      p.text('貝希特斯加登鹽礦', 21, by + 9, 4.6, F.sans, 900, '#FFFFFF', 'left', 0.2);
      p.text('Salzbergwerk Berchtesgaden', 21, by + 14, 3, F.barlow, 'italic 600', '#FFFFFF');
    },
    salzburg: function (p, d, H) {
      var w = T.col[0], gold = T.col[2], c = p.c;
      c.strokeStyle = w; c.lineWidth = p.L(0.3); c.strokeRect(p.P(7), p.PY(6), p.L(86), p.L(H - 19)); c.lineWidth = p.L(0.12); c.strokeRect(p.P(8.2), p.PY(7.2), p.L(83.6), p.L(H - 21.4));
      lyre(p, 50, 20, gold);
      p.text('Salzburg', 50, 41, fitSize('Salzburg', F.corm, 'italic 600', 17, 76), F.corm, 'italic 600', w, 'center');
      p.text(T.zh, 50, 50, 6, F.serif, 600, w, 'center', 1.4);
      ln(p, 18, 54.3, 30, 54.3, w, 0.12); ln(p, 70, 54.3, 82, 54.3, w, 0.12);
      p.text('ADVENT IN SALZBURG', 50, 55.2, 2.4, F.sans, 500, w, 'center', 0.9);
      p.text(pad2(d.id), 50, 64.5, 8, F.corm, 'italic 600', w, 'center');
      p.text(dmy(d), 50, 69, 2.7, F.sans, 500, w, 'center', 0.5);
      for (var i = 0; i < 5; i++) ln(p, 26, 71.6 + i * 0.55, 74, 71.6 + i * 0.55, gold, 0.1);
      star4(p, 76.5, 72.7, 1.4, gold, 5, 0.45);
      art(p, 'salzburg', 10, 76, 80, H - 76 - 16, 'b');
    },
    hallstatt: function (p, d, H) {
      var ink = T.col[0], lav = T.col[1], amb = T.col[3], c = p.c, dn = pad2(d.id);
      p.text(dn, 50, 25, 15, F.bodoni, 400, lav, 'center');
      c.save(); c.beginPath(); c.rect(0, p.PY(25.4), c.canvas.width, p.L(4.2)); c.clip(); c.globalAlpha = 0.22;
      c.translate(0, p.PY(25.4) * 2); c.scale(1, -1); p.text(dn, 50, 25, 15, F.bodoni, 400, lav, 'center'); c.restore();
      ln(p, 38, 25.6, 62, 25.6, lav, 0.1);
      p.text(dmy(d), 50, 36, 3, F.sans, 500, ink, 'center', 0.9);
      p.text('Hallstatt', 50, 51, fitSize('Hallstatt', F.bodoni, 400, 15.5, 80), F.bodoni, 400, ink, 'center');
      p.text(T.zh, 50, 59, 5.5, F.serif, 500, ink, 'center', 1.3);
      star4(p, 82, 15, 1.8, amb);
      art(p, 'hallstatt', 4, 61, 92, H - 61 - 11, 'b');
    },
    home: function (p, d, H, pg) {
      var arr = !!pg.arrival, nav = T.col[0], red = T.col[1], sky = T.col[2], gold = T.col[3], hc = arr ? red : nav, c = p.c;
      var x0 = 8, y0 = 6, w = 84, h = H - 20, ny = y0 + h - 27;
      p.rect(x0, y0, w, h, '#F4EFE2'); c.strokeStyle = nav; c.lineWidth = p.L(0.25); c.strokeRect(p.P(x0), p.PY(y0), p.L(w), p.L(h));
      p.rect(x0, y0, w, 11, hc);
      [x0, x0 + w].forEach(function (nx) { circ(p, nx, ny, 2.2, C.paper); c.beginPath(); c.arc(p.P(nx), p.PY(ny), p.L(2.2), nx === x0 ? -Math.PI / 2 : Math.PI / 2, nx === x0 ? Math.PI / 2 : Math.PI * 1.5); c.strokeStyle = nav; c.lineWidth = p.L(0.25); c.stroke(); });
      p.text(pad2(d.id), x0 + 4, y0 + 8.3, 6, F.fraun, 700, '#FFFFFF');
      ln(p, x0 + 14, y0 + 2.6, x0 + 14, y0 + 8.6, 'rgba(255,255,255,.8)', 0.2);
      p.text(dmy(d, ' '), x0 + w - 4, y0 + 8, 4.4, F.fraun, 600, '#FFFFFF', 'right', 0.2);
      ln(p, x0 + 3, y0 + 12.8, x0 + w - 3, y0 + 12.8, sky, 0.4);
      var route = arr ? 'VIE → TPE' : 'TPE → VIE';
      p.text(route, 50, y0 + 27, fitSize(route, F.archivo, 400, 13, w - 12), F.archivo, 400, nav, 'center');
      ln(p, x0 + 5, y0 + 31, 46, y0 + 31, sky, 0.35); ln(p, x0 + 5, y0 + 32, 46, y0 + 32, sky, 0.35);
      ln(p, 54, y0 + 31, x0 + w - 5, y0 + 31, sky, 0.35); ln(p, 54, y0 + 32, x0 + w - 5, y0 + 32, sky, 0.35);
      star4(p, 50, y0 + 31.5, 2.4, gold, 5, 0.45);
      p.text(arr ? '回到桃園' : '桃園出發', 50, y0 + 42, 7.6, F.sans, 900, nav, 'center', 0.8);
      art(p, 'home', x0 + 5, y0 + 45, w - 10, ny - 3 - (y0 + 45), 'c');
      for (var u = x0 + 4; u <= x0 + w - 4; u += 1.1) circ(p, u, ny, 0.17, nav);
      if (arr) {
        p.text('聖誕快樂', 46, ny + 15, 8, F.kai, 700, red, 'center', 0.5);
        p.text('ARRIVAL', x0 + w - 4, ny + 19, 2.6, F.fraun, 'italic 600', nav, 'right', 0.5);
      } else {
        holly(p, 30, ny + 12.5, 2.1);
        p.text('DEPARTURE', 55, ny + 14, 3.4, F.fraun, 'italic 600', nav, 'center', 0.8);
        ln(p, x0 + 4, ny + 13, 24, ny + 13, sky, 0.35); ln(p, 74, ny + 13, x0 + w - 4, ny + 13, sky, 0.35);
      }
    }
  };
  // 章首頁（直式整頁；橫式時左邊放縮小的章首、右邊列出這一章去了哪些地方）
  function drawOpen(p, bk, pg) {
    var H = bk.H, c = p.c, A = window.JournalAPI;
    p.bg(C.paper);
    if (!bk.size.land) { OPENER[pg.city](p, pg.day, H, pg); return; }
    var vh = 133.33, k = H / vh * 0.94, ox = 5, oy = (H - vh * k) / 2;
    c.save(); c.translate(p.P(ox) - k * p.P(0), p.PY(oy) - k * p.PY(0)); c.scale(k, k); OPENER[pg.city](p, pg.day, vh, pg); c.restore();
    var x = ox + 100 * k + 7, w = bk.PW - x - 7, y = 24;
    p.text((pg.day.label || '').toUpperCase() + '　' + A.dayDate(pg.day), x, y, 2.8, F.sans, 700, T.col[0], 'left', 0.3);
    ln(p, x, y + 2.5, x + w, y + 2.5, T.col[0], 0.2); y += 10;
    (pg.places || []).slice(0, 9).forEach(function (t) {
      mark(p, x + 1.5, y - 1.3, 2.4);
      p.text(clamp(wrap(t, 3.4, F.sans, 500, w - 6), 1)[0], x + 5, y, 3.4, F.sans, 500, C.ink); y += 6.4;
    });
  }

  /* ---------- 封面：九扇窗 ---------- */
  function archPath(p, x, y, w, h) { var c = p.c, r = w / 2; c.beginPath(); c.moveTo(p.P(x), p.PY(y + h)); c.lineTo(p.P(x), p.PY(y + r)); c.arc(p.P(x + r), p.PY(y + r), p.L(r), Math.PI, 0); c.lineTo(p.P(x + w), p.PY(y + h)); c.closePath(); }
  function dateSpan() { var A = window.JournalAPI, a = A.dayDate(DAYS[0]).split('/'), b = A.dayDate(DAYS[DAYS.length - 1]).split('/'); return a[1] + ' — ' + b[1] + '　' + ROMAN[+b[0]] + '　' + tripYear(); }
  function drawCover(p, bk, o, img, Wc) {
    var H = bk.H, c = p.c, gold = '#E2BE6E', land = Wc > H * 1.1;
    p.bg('#082E21');
    var rs = rnd('linen'); c.save(); c.globalAlpha = 0.05; c.strokeStyle = '#FFFFFF'; c.lineWidth = p.L(0.08);
    for (var i = 0; i < 160; i++) { var yy = rs() * H; c.beginPath(); c.moveTo(p.P(p.rx0), p.PY(yy)); c.lineTo(p.P(p.rx1), p.PY(yy + (rs() - 0.5))); c.stroke(); }
    c.restore();
    var gx, gy, gw, gh;
    if (!land) {
      var ts = fitSize(o.title, F.serif, 900, 9.6, 86); p.text(o.title, Wc / 2, 15, ts, F.serif, 900, gold, 'center', ts * 0.05);
      gx = 6; gy = 20; gw = 88; gh = H - 36;
      p.text(dateSpan(), Wc / 2, H - 7.5, 4, F.bodoni, 400, gold, 'center', 0.6);
    } else {
      gh = H - 16; gw = Math.min(Wc * 0.6, gh * 0.95); gx = Wc - 7 - gw; gy = 8;
      var tw = gx - 14, tl = wrap(o.title, 8, F.serif, 900, tw);
      if (tl.length > 3) tl = clamp(wrap(o.title, 6, F.serif, 900, tw), 3);
      var tsz = tl.length > 3 ? 6 : 8;
      tl.forEach(function (l, k) { p.text(l, 7, 26 + k * tsz * 1.3, tsz, F.serif, 900, gold, 'left', 0.4); });
      p.text(dateSpan(), 7, H - 9, fitSize(dateSpan(), F.bodoni, 400, 3.6, tw - 4), F.bodoni, 400, gold, 'left', 0.3);
    }
    if (img) {   // 自己選的封面照片：放在金框裡，完整不裁切
      var k0 = Math.min(gw / img.width, gh / img.height), iw = img.width * k0, ih = img.height * k0, ix = gx + (gw - iw) / 2, iy = gy + (gh - ih) / 2;
      p.img(img, ix, iy, iw, ih); c.strokeStyle = gold; c.lineWidth = p.L(0.4); c.strokeRect(p.P(ix - 1), p.PY(iy - 1), p.L(iw + 2), p.L(ih + 2));
      return;
    }
    var gap = 1.6, cw = (gw - 2 * gap) / 3, ch = (gh - 2 * gap) / 3;
    ORDER.forEach(function (key, n) {
      var x = gx + (n % 3) * (cw + gap), y = gy + Math.floor(n / 3) * (ch + gap);
      c.save(); archPath(p, x, y, cw, ch); c.clip();
      var g = c.createLinearGradient(0, p.PY(y), 0, p.PY(y + ch)); g.addColorStop(0, TH[key].sky); g.addColorStop(1, hexA(TH[key].sky, 0.75));
      p.rect(x, y, cw, ch, '#FBF6EA'); c.fillStyle = g; c.fillRect(p.P(x), p.PY(y), p.L(cw), p.L(ch));
      var dark = /^#(0|1|7|8)/.test(TH[key].sky);
      if (dark) { var r2 = rnd('st' + key); for (var s = 0; s < 14; s++) circ(p, x + r2() * cw, y + r2() * ch * 0.45, 0.12 + r2() * 0.18, 'rgba(255,240,200,.75)'); }
      art(p, key, x - cw * 0.1, y + ch * 0.18, cw * 1.2, ch * 0.84, 'b');
      c.restore();
      archPath(p, x, y, cw, ch); c.strokeStyle = gold; c.lineWidth = p.L(0.45); c.stroke();
      archPath(p, x + 0.7, y + 0.7, cw - 1.4, ch - 1.4); c.strokeStyle = hexA('#E2BE6E', 0.45); c.lineWidth = p.L(0.12); c.stroke();
    });
    for (var a = 1; a <= 2; a++) for (var b = 1; b <= 2; b++) star4(p, gx + a * (cw + gap) - gap / 2, gy + b * (ch + gap) - gap / 2, 1.5, gold, 4, 0.3);
  }

  // 扉頁：照片完整放在版心，下方是標語
  function drawInside(p, bk, o, img) {
    var H = bk.H, PW = bk.PW, land = bk.size.land, pine = TH.praha.col[0], gold = '#9A7330';
    p.bg(C.paper);
    var lines = String(o.slogan || DEF_SLOGAN).replace(/([，、])/g, '$1\u0001').split('\u0001').filter(Boolean);
    if (!land) {
      if (img) { var k = Math.min(86 / img.width, (H * 0.6) / img.height), iw = img.width * k, ih = img.height * k; p.img(img, 7 + (86 - iw) / 2, 8 + (H * 0.6 - ih) / 2, iw, ih); }
      var y = 8 + H * 0.6 + 14;
      star4(p, 50, y - 7, 1.6, gold);
      lines.forEach(function (l) { clamp(wrap(l, 4.4, F.serif, 700, 80), 2).forEach(function (s) { p.text(s, 50, y, 4.4, F.serif, 700, pine, 'center', 0.3); y += 6.6; }); });
      p.text('Frohe Weihnachten · Veselé Vánoce', 50, Math.min(H - 12, y + 4), 3.6, F.corm, 'italic 600', gold, 'center');
    } else {
      var bw = PW * 0.58;
      if (img) { var k2 = Math.min((bw - 7) / img.width, (H - 16) / img.height), iw2 = img.width * k2, ih2 = img.height * k2; p.img(img, 7 + (bw - 7 - iw2) / 2, 8 + (H - 16 - ih2) / 2, iw2, ih2); }
      var x = bw + 8, w = PW - x - 8, y2 = H * 0.36;
      star4(p, x + w / 2, y2 - 8, 1.6, gold);
      lines.forEach(function (l) { clamp(wrap(l, 4.2, F.serif, 700, w), 3).forEach(function (s) { p.text(s, x + w / 2, y2, 4.2, F.serif, 700, pine, 'center', 0.3); y2 += 6.4; }); });
      p.text('Frohe Weihnachten · Veselé Vánoce', x + w / 2, y2 + 5, 3.2, F.corm, 'italic 600', gold, 'center');
    }
  }

  // 封底：松綠布面中央一枚行李吊牌（燭光、冷杉、小飛機）
  function drawEnd(p, bk, o, imgs) {
    var H = bk.H, PW = bk.PW, c = p.c, A = window.JournalAPI, gold = '#E2BE6E';
    p.bg('#082E21');
    var rs = rnd('linen2'); c.save(); c.globalAlpha = 0.05; c.strokeStyle = '#FFFFFF'; c.lineWidth = p.L(0.08);
    for (var i = 0; i < 160; i++) { var yy = rs() * H; c.beginPath(); c.moveTo(p.P(p.rx0), p.PY(yy)); c.lineTo(p.P(p.rx1), p.PY(yy + (rs() - 0.5))); c.stroke(); }
    c.restore();
    var cx = PW / 2;
    if (imgs[0]) {
      var bw = Math.min(70, PW - 30), bh = H - 46, k = Math.min(bw / imgs[0].width, bh / imgs[0].height), iw = imgs[0].width * k, ih = imgs[0].height * k, ix = cx - iw / 2, iy = 16 + (bh - ih) / 2;
      p.img(imgs[0], ix, iy, iw, ih); c.strokeStyle = gold; c.lineWidth = p.L(0.4); c.strokeRect(p.P(ix - 1), p.PY(iy - 1), p.L(iw + 2), p.L(ih + 2));
    } else {
      var tw = 24, th = 37, tx = cx - tw / 2, ty = H * 0.5 - th / 2, cut = 5;
      var tag = function (inset) { c.beginPath(); c.moveTo(p.P(tx + cut + inset), p.PY(ty + inset)); c.lineTo(p.P(tx + tw - cut - inset), p.PY(ty + inset)); c.lineTo(p.P(tx + tw - inset), p.PY(ty + cut + inset)); c.lineTo(p.P(tx + tw - inset), p.PY(ty + th - inset)); c.lineTo(p.P(tx + inset), p.PY(ty + th - inset)); c.lineTo(p.P(tx + inset), p.PY(ty + cut + inset)); c.closePath(); };
      tag(0); c.fillStyle = '#0B3A2A'; c.fill(); c.strokeStyle = gold; c.lineWidth = p.L(0.4); c.stroke();
      tag(1.2); c.lineWidth = p.L(0.14); c.stroke();
      circ(p, cx, ty + 4, 1.3, '#082E21', gold, 0.3);
      c.strokeStyle = gold; c.lineWidth = p.L(0.35); c.beginPath(); c.moveTo(p.P(cx), p.PY(ty + 2.7)); c.bezierCurveTo(p.P(cx - 2), p.PY(ty - 4), p.P(cx - 9), p.PY(ty - 6), p.P(cx - 11), p.PY(ty - 3)); c.stroke();
      c.beginPath(); c.moveTo(p.P(cx), p.PY(ty + 2.7)); c.bezierCurveTo(p.P(cx + 2), p.PY(ty - 4), p.P(cx + 9), p.PY(ty - 6), p.P(cx + 11), p.PY(ty - 3)); c.stroke();
      c.beginPath(); c.ellipse(p.P(cx - 3), p.PY(ty - 2.5), p.L(3), p.L(1.4), -0.3, 0, Math.PI * 2); c.stroke(); c.beginPath(); c.ellipse(p.P(cx + 3), p.PY(ty - 2.5), p.L(3), p.L(1.4), 0.3, 0, Math.PI * 2); c.stroke();
      // 小飛機
      c.save(); c.translate(p.P(cx + 3), p.PY(ty + 10)); c.rotate(-0.18); c.fillStyle = gold;
      c.beginPath(); c.ellipse(0, 0, p.L(3.2), p.L(0.45), 0, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.moveTo(p.L(0.4), 0); c.lineTo(p.L(-1.2), p.L(2)); c.lineTo(p.L(-1.8), p.L(2)); c.lineTo(p.L(-0.8), 0); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(p.L(-2.4), 0); c.lineTo(p.L(-3.1), p.L(-1.1)); c.lineTo(p.L(-3.4), p.L(-1.1)); c.lineTo(p.L(-3), 0); c.closePath(); c.fill();
      c.restore();
      // 燭光與冷杉
      var g = c.createRadialGradient(p.P(cx), p.PY(ty + 21), 0, p.P(cx), p.PY(ty + 21), p.L(7)); g.addColorStop(0, 'rgba(255,220,140,.35)'); g.addColorStop(1, 'rgba(255,220,140,0)');
      c.fillStyle = g; c.fillRect(p.P(tx), p.PY(ty + 12), p.L(tw), p.L(18));
      candle(p, cx, ty + 31, 2.6, gold, '#F4E7C6');
      [[-1, 0.35], [1, -0.35]].forEach(function (s) {
        c.strokeStyle = '#6E9A6A'; c.lineWidth = p.L(0.25);
        var bx = cx + s[0] * 2, by = ty + 30.5; c.beginPath(); c.moveTo(p.P(bx), p.PY(by)); c.lineTo(p.P(bx + s[0] * 8), p.PY(by - 3)); c.stroke();
        for (var n = 1; n <= 6; n++) { var px = bx + s[0] * n * 1.2, py = by - n * 0.42; c.beginPath(); c.moveTo(p.P(px), p.PY(py)); c.lineTo(p.P(px + s[0] * 0.8), p.PY(py - 1.2)); c.moveTo(p.P(px), p.PY(py)); c.lineTo(p.P(px + s[0] * 0.9), p.PY(py + 0.9)); c.stroke(); }
      });
      circ(p, cx - 4.2, ty + 30.2, 0.55, '#C23A32'); circ(p, cx - 3.3, ty + 30.8, 0.55, '#C23A32'); circ(p, cx + 3.9, ty + 30.4, 0.55, '#C23A32');
    }
    p.text(o.title, cx, H - 17, fitSize(o.title, F.serif, 900, 4.4, PW - 20), F.serif, 900, gold, 'center', 0.3);
    p.text(dateSpan(), cx, H - 12, 2.8, F.bodoni, 400, gold, 'center', 0.4);
    p.text('Made with 相約奧捷', cx, H - 7, 2.2, F.josef, 400, hexA('#E2BE6E', 0.7), 'center', 0.3);
  }

  function folio(p, n) {   // 頁碼：左頁在左下、右頁在右下
    if (n == null) return;
    var y = p.H - 6.2, num = (n < 10 ? '0' : '') + n;
    if (p.rightPage) p.text(num, p.W - 7, y, 2.45, F.sans, 500, C.soft, 'right', 0.2);
    else p.text(num, 7, y, 2.45, F.sans, 500, C.soft, 'left', 0.2);
  }

  /* ---------- 照片框、便條卡 ---------- */
  var colorOf = {};
  function who(r) { return window.JournalAPI.who(r); }
  function attrCol(r) { return colorOf[who(r)] || C.red; }
  var PF = 1.3, CAP = 6.2;      // 拍立得邊框、下緣說明高度
  // 照片說明：同一段文字只出現一次；放得下一行的寫在照片上，太長的改成「照片說明」卡片放在文字區，完整顯示
  // 照片說明：同一段文字只寫一次；照片上只標小號碼，完整說明統一寫在頁面最下方
  var capMode = {}, capNo = {};
  function capText(r) { return capMode[r.id] === 'show' ? String(r.note || '').trim() : ''; }
  var CS = 2.45, CL = 3.7;
  function capEntryLines(r, w) { return wrap(capText(r) + '（' + who(r) + '）', CS, SANS, 400, w - 6); }
  function capBlockH(recs, w) { var n = 0; recs.forEach(function (r) { if (capText(r)) n += capEntryLines(r, w).length; }); return n ? n * CL + 3.2 : 0; }
  // 為這一頁有說明的照片編號
  function numberCaps(recs) { capNo = {}; var k = 0; recs.forEach(function (r) { if (r && capText(r) && !capNo[r.id]) capNo[r.id] = ++k; }); return recs.filter(function (r) { return r && capNo[r.id]; }).sort(function (a, b) { return capNo[a.id] - capNo[b.id]; }); }
  function badge(p, n, x, y) {
    var c = p.c; c.fillStyle = C.olive; c.beginPath(); c.arc(p.P(x), p.PY(y), p.L(1.6), 0, Math.PI * 2); c.fill();
    p.text(String(n), x, y + 0.75, 2.1, F.sans, 700, '#FFFFFF', 'center');
  }
  // 頁面底部的說明區
  function drawCapBlock(p, list, x, w, yBottom) {
    if (!list.length) return;
    var h = capBlockH(list, w), y = yBottom - h + 2.6;
    p.rect(x, y - 2.4, w, 0.15, hexA(C.olive, 0.45));
    list.forEach(function (r) {
      var ls = capEntryLines(r, w);
      badge(p, capNo[r.id], x + 1.9, y + CL * 0.55 - 1.3);
      ls.forEach(function (l, i) {
        var last = i === ls.length - 1, attr = '（' + who(r) + '）';
        if (last && l.slice(-attr.length) === attr) {
          var body = l.slice(0, l.length - attr.length);
          p.text(body, x + 5, y + 1.6, CS, SANS, 400, C.soft);
          p.text(attr, x + 5 + textW(body, CS, SANS, 400), y + 1.6, CS * 0.92, SANS, 700, attrCol(r));
        } else p.text(l, x + 5, y + 1.6, CS, SANS, 400, C.soft);
        y += CL;
      });
    });
  }
  // 拍立得：白框＋下緣寫說明與「誰拍」，可傾斜、貼紙膠帶
  // 照片：平放、無框、無陰影；說明編號放在照片左下方
  function polaroid(p, img, r, x, y, w, h) {
    p.img(img, x, y, w, h);
    if (capNo[r.id]) badge(p, capNo[r.id], x + 1.6, y + h + 2.8);
  }
  // 便條卡（牛皮紙；重點見聞改成奶油黃＋紅色「重點」章）
  var NS = 2.75, NL = 4.15;
  function noteGeom(r, w, lines) { return 7.2 + lines.length * NL + 5.4; }
  function card(p, it, x, y, w, h) {
    var r = it.r, star = r.star, ink = C.olive;
    p.rect(x, y, w, h, r.infoBox ? hexA(ink, 0.05) : star ? hexA(C.red, 0.06) : hexA(ink, 0.035));
    p.rect(x, y, w, 0.35, star ? C.red : ink);
    var label = it.cont ? '（續）' : (it.label || 'Memo');
    p.text(label, x + 3, y + 5.6, 2.5, F.sans, 700, star ? C.red : ink, 'left', 0.3);
    if (star && !it.cont) star4(p, x + w - 3.5, y + 4.4, 1.5, C.red, 5, 0.45);
    p.lines(it.lines, x + 3, y + 7.4 + NL * 0.82, NS, NL, SANS, 400, C.ink);
    if (it.attr && !r.infoBox) p.text('— ' + who(r), x + w - 3, y + h - 2.1, 2.3, F.sans, 500, attrCol(r), 'right');
  }
  // 地點標題：大號碼＋地點名稱＋虛線
  function placeHead(p, it, x, y, w) {
    var pl = it.pl, ink = C.olive, tx = x;
    if (pl.kind === 'stop') { p.text(pad2(pl.n), x, y + 8.2, 6.4, F.bodoni, 400, ink); tx = x + 3 + textW(pad2(pl.n), 6.4, F.bodoni, 400); }
    else { mark(p, x + 2, y + 5.8, 3); tx = x + 6; }
    var name = clamp(wrap(pl.label, 4.4, F.serif, 900, x + w - tx - 2), 1)[0];
    p.text(name, tx, y + 7.6, 4.4, F.serif, 900, C.ink);
    var kick = pl.kind === 'stop' ? 'STOP ' + pl.n : pl.kind === 'meal' ? 'GOURMET' : pl.kind === 'hotel' ? 'HOTEL' : 'MEMO';
    p.text(kick, tx + 0.1, y + 2.6, 2.1, F.josef, 700, ink, 'left', 0.5);
    var lx = tx + textW(name, 4.4, F.serif, 900) + 2.5;
    if (lx < x + w - 4) ln(p, lx, y + 6.3, x + w, y + 6.3, hexA(ink, 0.5), 0.15);
  }

  /* ---------- 排版：瀑布流（N 欄），依時間把地點標題、照片、見聞排進頁面 ---------- */
  var GAP = 4.2;
  // spec：{ x0 欄區左緣, w 欄區寬, cols 欄數, gut 欄距 }
  function colW(spec) { return (spec.w - spec.gut * (spec.cols - 1)) / spec.cols; }
  function infoOf(day, name) {
    var hit = day.stops.filter(function (s) { return s.name === name; })[0] || day.meals.filter(function (m) { return m.name === name; })[0];
    if (!hit || !hit.desc) return '';
    var t = String(hit.desc).replace(/【[^】]*】/g, '').trim(), out = '';
    t.replace(/([。！？])/g, '$1\u0001').split('\u0001').some(function (sen) { if ((out + sen).length > 70 && out) return true; out += sen; return false; });
    return out.length > 74 ? out.slice(0, 72) + '…' : out;
  }
  function photoItem(r, ar, span, spec) {
    ar = ar || 1.33;
    var w = span === 'all' ? spec.w : colW(spec), iw = w - 2 * PF, ih = iw / ar;
    if (span === 'all' && ih > iw * 0.75) { ih = iw * 0.75; iw = ih * ar; }   // 橫跨兩欄時太高就等比縮小，不裁切
    return { t: 'photo', r: r, ar: ar, span: span, iw: iw, ih: ih, h: ih + PF + CAP, dx: (w - 2 * PF - iw) / 2 };
  }
  function noteItem(r, span, spec) {
    var w = span === 'all' ? spec.w : colW(spec), lines = wrap(r.text, NS, SANS, 400, w - 6);
    return { t: 'note', r: r, span: span, w: w, all: lines };
  }
  function paginate(items, firstTop, H, spec, nextTop, firstCapH) {
    var pages = [], q = items.slice(), cur = null, N = spec.cols, cw = colW(spec);
    var Y1 = function () { return H - 9 - cur.capH; };
    // 有說明的照片，頁尾要多留說明的空間
    var capAdd = function (r) { if (!capText(r)) return 0; return capEntryLines(r, spec.w).length * CL + (cur.capH ? 0 : 3.2); };
    var cx = function (i) { return spec.x0 + i * (cw + spec.gut); };
    var maxY = function () { return Math.max.apply(null, cur.col); };
    var minI = function () { var m = 0; for (var i = 1; i < N; i++) if (cur.col[i] < cur.col[m]) m = i; return m; };
    function newPage(top) { cur = { items: [], col: [], top: top, heads: [], capH: pages.length ? 0 : (firstCapH || 0) }; for (var i = 0; i < N; i++) cur.col.push(top); pages.push(cur); }
    function setAll(y) { for (var i = 0; i < N; i++) cur.col[i] = y; }
    newPage(firstTop);
    var guard = 0;
    while (q.length && guard++ < 6000) {
      var it = q[0];
      if (it.t === 'head') {
        var yH = maxY(), nxt = q[1], need = 11 + (nxt ? Math.min(30, nxt.h || 30) : 0);
        if (yH + need > Y1() && cur.items.length) { newPage(nextTop); continue; }
        cur.items.push({ k: 'head', it: it, x: spec.x0, y: yH, w: spec.w }); cur.heads.push(it.pl.name + '|' + it.pl.label); setAll(yH + 11.5); q.shift(); continue;
      }
      if (it.t === 'photo') {
        var add = capAdd(it.r); cur.capH += add;
        if (it.span === 'all') {
          var yS = maxY();
          if (yS + it.h > Y1()) {
            if (yS + it.h * 0.75 <= Y1() && it.ih > 30) { var f = (Y1() - yS - PF - CAP) / it.ih; it.ih *= f; it.iw *= f; it.dx = (spec.w - 2 * PF - it.iw) / 2; it.h = it.ih + PF + CAP; }
            else { if (!cur.items.length || N === 1) { cur.capH -= add; Object.assign(it, photoItem(it.r, it.ar, 1, spec)); } else newPage(nextTop); continue; }
          }
          cur.items.push({ k: 'photo', it: it, x: spec.x0 + PF + (it.dx || 0), y: yS + PF, w: it.iw, h: it.ih }); setAll(yS + it.h + GAP); q.shift(); continue;
        }
        var ci = minI();
        if (cur.col[ci] + it.h > Y1()) {
          var room = Y1() - cur.col[ci];
          if (room >= 30) { var nih = room - PF - CAP; if (nih < it.ih) { it.ih = nih; it.iw = nih * it.ar; it.dx = (cw - 2 * PF - it.iw) / 2; it.h = room; } }
          else { newPage(nextTop); continue; }
        }
        cur.items.push({ k: 'photo', it: it, x: cx(ci) + PF + (it.dx || 0), y: cur.col[ci] + PF, w: it.iw, h: it.ih }); cur.col[ci] += it.h + GAP; q.shift(); continue;
      }
      if (it.t === 'note') {
        var lines = it.rest || it.all, w = it.w;
        var put = function (x, y, ls, attr, rot) {
          var h = noteGeom(it.r, w, ls) - (attr ? 0 : 3.9);
          cur.items.push({ k: 'note', it: { r: it.r, lines: ls, attr: attr, cont: !!it.rest, label: it.label, rot: rot }, x: x, y: y, w: w, h: h });
          return h;
        };
        if (it.span === 'all') {
          var yN = maxY(), fitN = Math.floor((Y1() - yN - 12.6) / NL);
          if (fitN >= lines.length) { setAll(yN + put(spec.x0, yN, lines, true, 0) + GAP); q.shift(); continue; }
          if (fitN >= 3) { put(spec.x0, yN, lines.slice(0, fitN), false, 0); it.rest = lines.slice(fitN); }
          newPage(nextTop); continue;
        }
        // 找能完整放下的欄；都放不下就放在最空的欄並截斷到下一頁
        var best = -1;
        for (var k = 0, order = cur.col.map(function (v, i) { return i; }).sort(function (a, b) { return cur.col[a] - cur.col[b]; }); k < order.length; k++) {
          if (Math.floor((Y1() - cur.col[order[k]] - 12.6) / NL) >= lines.length) { best = order[k]; break; }
        }
        var rot = (hash(it.r.id + 'r') - 0.5) * 0.05;
        if (best >= 0) { cur.col[best] += put(cx(best), cur.col[best], lines, true, rot) + GAP; q.shift(); continue; }
        var cn = minI(), fit = Math.floor((Y1() - cur.col[cn] - 12.6) / NL);
        if (fit >= 3) { cur.col[cn] += put(cx(cn), cur.col[cn], lines.slice(0, fit), false, rot) + GAP; it.rest = lines.slice(fit); }
        newPage(nextTop); continue;
      }
      q.shift();
    }
    pages.forEach(function (pg) { pg.end = pg.col.slice(); pg.spec = spec; });
    return pages;
  }

  /* ---------- 拼版：依照片比例把多張照片排滿一個區域（像雜誌的滿版照片牆） ---------- */
  // 依照片原始比例分行排滿區域（不裁切）：試遍分行方式，挑最能填滿區域、人物照又夠大的排法；整體等比縮放，置中
  function layoutRows(ars, pe, X, Y, Wd, Hd, g) {
    var n = ars.length, best = null, idx = ars.map(function (a, i) { return i; });
    var orders = [idx];
    var limit = n <= 10 ? (1 << (n - 1)) : 0;
    var tryRows = function (rows, oi) {
      if (rows.length > (n > 10 ? 6 : 4)) return;
      var hs = rows.map(function (rw) { return (Wd - g * (rw.length - 1)) / rw.reduce(function (a, i) { return a + ars[i]; }, 0); });
      var sumH = hs.reduce(function (a, b) { return a + b; }, 0), s = Math.min(1, (Hd - g * (rows.length - 1)) / sumH);
      var used = 0, pa = 0, sa = 0, amax = 0, amin = 1e9;
      rows.forEach(function (rw, ri) { rw.forEach(function (i) { var a = (hs[ri] * s * ars[i]) * (hs[ri] * s) / (Wd * Hd); used += a; if (pe[i]) pa += a; else { sa += a; if (a > amax) amax = a; if (a < amin) amin = a; } }); });
      // 大小差太多（一張超大、其他很小）會很難看，加上懲罰；人物照例外
      var spread = amax > 0 && amin < 1e9 ? Math.log(amax / amin) : 0;
      // 人物照放大，但不要大到其他照片變成小郵票：人物照平均面積最多約風景照的 3 倍
      var np = pe.filter(Boolean).length, ns = n - np;
      if (np && ns && sa > 0) { var ratio = (pa / np) / (sa / ns); if (ratio > 3) spread += Math.log(ratio / 3) * 3; }
      var score = -used * 3 - pa * 2 + sa * 0.4 + spread * 0.35 + oi * 0.03 + rows.filter(function (rw) { return rw.length > 4; }).length * 0.6;
      if (!best || score < best.score) best = { score: score, rows: rows, hs: hs, s: s };
    };
    orders.forEach(function (ord, oi) {
      if (limit) {
        for (var mask = 0; mask < limit; mask++) {
          var rows = [[ord[0]]];
          for (var j = 1; j < n; j++) { if (mask & (1 << (j - 1))) rows.push([]); rows[rows.length - 1].push(ord[j]); }
          tryRows(rows, oi);
        }
      } else {
        // 照片很多時：依寬高比總和平均分行（每行高度接近），試 2～6 行
        var tot = ord.reduce(function (a, i) { return a + ars[i]; }, 0);
        for (var r = 2; r <= 6; r++) {
          var rws = [[]], acc = 0, tgt = tot / r;
          ord.forEach(function (i, j) { if (rws[rws.length - 1].length && acc + ars[i] / 2 > tgt * rws.length && rws.length < r && n - j >= r - rws.length) rws.push([]); rws[rws.length - 1].push(i); acc += ars[i]; });
          tryRows(rws, oi);
        }
      }
    });
    var totalH = best.hs.reduce(function (a, b) { return a + b * best.s; }, 0) + g * (best.rows.length - 1);
    var y = Y + Math.max(0, (Hd - totalH) / 2), tiles = [];
    best.rows.forEach(function (rw, ri) {
      var h = best.hs[ri] * best.s, rowW = rw.reduce(function (a, i) { return a + ars[i] * h; }, 0) + g * (rw.length - 1), x = X + (Wd - rowW) / 2;
      rw.forEach(function (i) { var w = ars[i] * h; tiles[i] = { x: x, y: y, w: w, h: h }; x += w + g; });
      y += h + g;
    });
    tiles.score = best.score;
    return tiles;
  }
  // 同時試「分行」與「分欄」兩種排法（直式照片多時分欄比較好看），挑分數好的
  function layoutBest(ars, pe, X, Y, Wd, Hd, g) {
    var a = layoutRows(ars, pe, X, Y, Wd, Hd, g);
    var bt = layoutRows(ars.map(function (v) { return 1 / v; }), pe, Y, X, Hd, Wd, g);
    var b = bt.map(function (t) { return { x: t.y, y: t.x, w: t.h, h: t.w }; }); b.score = bt.score;
    return a.score <= b.score ? a : b;
  }
  function justify(ars, X, Y, Wd, Hd, g) { return layoutBest(ars, ars.map(function () { return false; }), X, Y, Wd, Hd, g); }
  // 照片牆上的說明：照片下緣漸層＋白字（說明（誰 拍））
  function tileCaption(p, r, t, withPlace) {   // 照片上只放說明編號，不放誰拍的浮水印
    if (capNo[r.id]) badge(p, capNo[r.id], t.x + 2.6, t.y + 2.6);
  }

  // 有主角的照片（合照、獨照）放大；風景照縮小，排在旁邊
  function pkind(r) { return window.JournalAPI.peopleKind ? window.JournalAPI.peopleKind(r) : ''; }
  function isPeople(r) { var k = pkind(r); return k === 'g' || k === 'p'; }
  function pRank(r) { var k = pkind(r); return k === 'g' ? 2 : k === 'p' ? 1 : 0; }
  // 有人物的照片給大格、風景照給小格：試遍各種分行方式與順序，挑「人物照面積最大、風景照較小、裁切最少」的排法
  function justifyW(recs, X, Y, Wd, Hd, g) {
    return layoutBest(recs.map(function (r) { return dims[r.id] || 1.33; }), recs.map(isPeople), X, Y, Wd, Hd, g);
  }
  function mosaic(p, recs, imgs, X, Y, Wd, Hd, withPlace) {
    var tiles = justifyW(recs, X, Y, Wd, Hd, 1.3);
    recs.forEach(function (r, i) { var t = tiles[i]; p.img(imgs[r.id], t.x, t.y, t.w, t.h); tileCaption(p, r, t, withPlace); });
  }
  // 依「份量」分頁：人物照算比較多份，所以同一頁放的張數少、照片大；風景、食物照算一份，一頁可以擠多張
  function chunkW(list, cap, wf) {
    var tot = list.reduce(function (a, r) { return a + wf(r); }, 0), k = Math.max(1, Math.ceil(tot / cap)), per = tot / k, out = [[]], acc = 0;
    list.forEach(function (r) { var w = wf(r); if (out[out.length - 1].length && acc + w / 2 > per * out.length && out.length < k) out.push([]); out[out.length - 1].push(r); acc += w; });
    return out;
  }
  function chunkPhotos(list, cap) {
    var n = list.length, k = Math.ceil(n / cap), out = [], per = Math.ceil(n / k);
    for (var i = 0; i < n; i += per) out.push(list.slice(i, i + per));
    return out;
  }

  /* ---------- 直式內頁：滿版拼圖＋動態分頁 ----------
     每頁由幾個「地點區塊」組成：標題、全寬的旅遊重點、照片拼圖。
     拼圖用「切割樹」（一層橫排、一層直排交替）精算，照片不裁切、邊緣對齊；
     再用動態規劃決定每頁放哪幾張，讓整段的留白最少、照片大小最勻稱。 */
  var MG = 1.4, MW = 86, MX = 7, SHAPES = {};
  function shapes(n, dir) {   // n 張照片、依時間順序的所有切法；dir 0=上下疊、1=左右排
    var key = n + '|' + dir; if (SHAPES[key]) return SHAPES[key];
    var out = [], other = 1 - dir;
    (function rec(left, kids) {
      if (!left) { if (kids.length > 1) out.push({ d: dir, k: kids }); return; }
      for (var m = 1; m <= left; m++) { if (m === n) continue; (m === 1 ? [0] : shapes(m, other)).forEach(function (sh) { rec(left - m, kids.concat([sh])); }); }
    })(n, []);
    return SHAPES[key] = out;
  }
  // 高度是寬度的一次式：h = a·w + b
  function affine(sh, ars, ptr) {
    if (!sh) return { a: 1 / ars[ptr.i++], b: 0, k: null, d: 0 };
    var ks = sh.k.map(function (c) { return affine(c, ars, ptr); }), gg = MG * (ks.length - 1), a = 0, b = 0;
    if (!sh.d) { ks.forEach(function (n) { a += n.a; b += n.b; }); b += gg; }
    else { var S = 0, T2 = 0; ks.forEach(function (n) { S += 1 / n.a; T2 += n.b / n.a; }); a = 1 / S; b = (T2 - gg) / S; }
    return { a: a, b: b, k: ks, d: sh.d };
  }
  function placeTree(n, x, y, w, out) {
    var h = n.a * w + n.b;
    if (!n.k) { out.push({ x: x, y: y, w: w, h: n.r ? w * n.r : h }); return; }
    n.k.forEach(function (c) {
      if (!n.d) { placeTree(c, x, y, w, out); y += c.a * w + c.b + MG; }
      else { var cw = (h - c.b) / c.a; placeTree(c, x, y, cw, out); x += cw + MG; }
    });
  }
  // 一組照片在全寬時，各種高度下最好看的拼法
  var MENU = {};   // 相同比例的組合只算一次（手機照片多半是 3:4、4:3）
  function mosaicMenu(recs) {
    var key = recs.map(function (r) { return Math.round((dims[r.id] || 1.33) * 1000) + (isPeople(r) ? 'P' : 's'); }).join(' ');
    return MENU[key] || (MENU[key] = mosaicMenu1(recs));
  }
  function mosaicMenu1(recs) {
    var n = recs.length, ars0 = recs.map(function (r) { return dims[r.id] || 1.33; }), pe0 = recs.map(isPeople), best = {}, ars = ars0, idx = recs.map(function (r, i) { return i; });
    // 有主角、有風景混在一起時，也試試把風景照集中排在旁邊
    var A1 = idx.filter(function (i) { return pe0[i]; }), B1 = idx.filter(function (i) { return !pe0[i]; }), orders = [idx], sh0 = n === 1 ? [0] : shapes(n, 0).concat(shapes(n, 1)), seen = {};
    seen[idx.join()] = 1;
    if (A1.length && B1.length) [A1.concat(B1), B1.concat(A1)].forEach(function (o) { if (!seen[o.join()]) { seen[o.join()] = 1; orders.push(o); } });
    orders.forEach(function (od) {
      var ar1 = od.map(function (i) { return ars0[i]; }), pe = od.map(function (i) { return pe0[i]; });
      sh0.forEach(function (sh) {
        var t = affine(sh, ar1, { i: 0 }), h = t.a * MW + t.b; if (!(h > 12 && h < 150)) return;   // 比一頁還高很多的不用細算
        var ts = []; placeTree(t, 0, 0, MW, ts);
        var q = 0, pa = 0, pn = 0, sa = 0, sn = 0, mn2 = 1e9, px = 0, pm = 1e9, sx = 0, sm = 1e9;
        for (var i = 0; i < n; i++) {
          var m = Math.min(ts[i].w, ts[i].h), ar = ts[i].w * ts[i].h, need = pe[i] ? 30 : pn || A1.length ? 17 : 24; if (!(m > 8)) return; mn2 = Math.min(mn2, m);
          if (m < need) q += (need - m) * (need - m) * 0.006;
          if (pe[i]) { pa += ar; pn++; px = Math.max(px, ar); pm = Math.min(pm, ar); } else { sa += ar; sn++; sx = Math.max(sx, ar); sm = Math.min(sm, ar); }
        }
        if (pn > 1) q += Math.max(0, Math.log(px / pm) - 0.7) * 0.35;
        if (sn > 1) q += Math.max(0, Math.log(sx / sm) - 0.9) * 0.3;
        if (pn && sn) { var ra = (pa / pn) / (sa / sn), rm = pm / sx; if (ra < 2.2) q += (2.2 - ra) * 0.55; if (rm < 1.15) q += (1.15 - rm) * 0.5; }   // 主角平均要大兩倍以上，最小的主角照也要比最大的風景照大
        var bk = Math.round(h / 1.5); if (!best[bk] || q < best[bk].q) best[bk] = { h: h, q: q, t: t, f: 1, m: mn2, o: od };
      });
    });
    // 單張照片可以自己縮窄置中，不必拖著同頁其他照片一起變小
    if (n === 1) { var t1 = affine(0, ars, { i: 0 }); [0.86, 0.72, 0.6, 0.5, 0.42].forEach(function (f) { var h = t1.a * MW * f, m = Math.min(MW * f, h); if (h > 20 && m > 20) best['f' + f] = { h: h, q: (1 - f) * 0.35 + (m < 25 ? (25 - m) * (25 - m) * 0.006 : 0), t: { a: t1.a * f, b: 0, k: null, d: 0, r: t1.a }, f: f, m: m }; }); }
    return Object.keys(best).map(function (k) { return best[k]; }).sort(function (a, b) { return a.q - b.q; });
  }
  // 幾個拼圖共用高度 Hm：挑出總高最接近、最好看的組合；太高就一起等比縮窄並置中
  function fitMenus(menus, Hm) {
    var best = null, cap = menus.length === 1 ? 999 : menus.length === 2 ? 40 : 14;
    (function rec(i, a, b, q, pick) {
      if (i === menus.length) {
        var w = Math.min(MW, (Hm - b) / a), h = a * w + b; if (w < 30) return;
        var used = pick.reduce(function (z, m) { return z + w * m.f * (m.t.a * w + m.t.b); }, 0), waste = 1 - used / (MW * Hm), c = q + waste * 7 + (w < MW * 0.86 ? (0.86 - w / MW) * 3 : 0);
        if (w < MW) pick.forEach(function (m) { var ms = m.m * w / MW; if (ms < 25) c += (25 - ms) * (25 - ms) * 0.006 - (m.m < 25 ? (25 - m.m) * (25 - m.m) * 0.006 : 0); });
        if (!best || c < best.c) best = { c: c, w: w, h: h, pick: pick, waste: waste };
        return;
      }
      for (var k = 0; k < menus[i].length && k < cap; k++) { var m = menus[i][k]; if (best && q + m.q > best.c) break; rec(i + 1, a + m.t.a, b + m.t.b, q + m.q, pick.concat([m])); }
    })(0, 0, 0, 0, []);
    return best;
  }
  function stripOf(text) {   // 旅遊重點：全寬一條，左邊標籤、右邊內文
    var ls = wrap(text, 2.75, SANS, 400, MW - 21); return { lines: ls, h: Math.max(8.2, 4 + ls.length * 4.15) };
  }
  // gs：[{ pl, info, notes, photos }]；first：{ hero, rows }（每日第一頁）；food：美食頁
  function flow(gs, H, o) {
    var U = [], memo = {}, TOP = 14, topOf = function (i) { return o.food && !i ? 29 : TOP; }, BOT = H - 11, maxN = 7, pageC = o.pageC || 0.95;
    gs.forEach(function (g, gi) {
      g.strip = g.info ? stripOf(g.info) : null;
      g.cards = g.notes.map(function (r) { return { r: r, lines: wrap(r.text, NS, SANS, 400, MW - 6), attr: true, label: r.capCard ? '照片說明' : r.star ? '重點見聞' : 'Memo' }; });
      g.th = 11.5 + (g.strip ? g.strip.h + 2.6 : 0) + g.cards.reduce(function (a, c) { return a + noteGeom(c.r, MW, c.lines) + 2.6; }, 0);
      if (!g.photos.length) U.push({ g: gi, r: null, s: true });
      g.photos.forEach(function (r, k) { U.push({ g: gi, r: r, s: !k, k: k }); });
    });
    function menuOf(i, j) { var k = i + '-' + j; return memo[k] || (memo[k] = mosaicMenu(U.slice(i, j).map(function (u) { return u.r; }))); }
    function blocksOf(i, j) { var bs = []; for (var k = i; k < j; k++) { var b = bs[bs.length - 1]; if (!b || b.g !== U[k].g) bs.push(b = { g: U[k].g, i: k, j: k + 1, s: U[k].s, n: U[k].r ? 1 : 0 }); else { b.j = k + 1; b.n++; } } return bs; }
    function tryPage(i, j, top, extraRecs, cont) {
      var bs = blocksOf(i, j); if (cont) { if (!bs[0].n) return null; bs[0].s = false; } if (bs.length > 3) return null;
      var fixed = 0, recs = (extraRecs || []).slice();
      if (bs.some(function (b) { return b.n > maxN; })) return null;
      bs.forEach(function (b, k) { fixed += (b.s ? gs[b.g].th : 0) + (k ? 4.5 : 0); for (var q = b.i; q < b.j; q++) if (U[q].r) recs.push(U[q].r); });
      var Hm = BOT - capBlockH(recs, MW) - top - fixed, ph = bs.filter(function (b) { return b.n; });
      if (!ph.length) return Hm < 0 ? null : { c: pageC + Hm / (BOT - 14) * 5, bs: bs, fit: null, Hm: Hm };
      if (Hm < 22 * ph.length) return null;
      var f = fitMenus(ph.map(function (b) { return menuOf(b.i, b.j); }), Hm); if (!f) return null;
      return { c: pageC + f.c * Hm / (BOT - 14) + (bs.length > 2 ? 0.15 : 0), bs: bs, fit: f, Hm: Hm };
    }
    // 每日第一頁：橫幅照片滿寬、標題在下；直幅照片靠左、標題與行程在右
    function firstPages() {
      var h = o.first.hero, ar = h ? dims[h.id] || 1.5 : 0, out = [];
      var th = 12 + (o.first.rows - 1) * 4.2 + 9;
      if (!h) return [{ hh: 0, hw: 0, top: 8 + th, w: 0 }];
      if (ar >= 1.05) [1, 0.92, 0.84, 0.76, 0.68, 0.6].forEach(function (k) { var w = MW * k, hh = w / ar; if (hh <= 90) out.push({ hh: hh, hw: w, top: 8 + hh + 6 + th, w: (1 - k) * 3 }); });
      else [56, 52, 48, 44, 40, 36].forEach(function (w) { var hh = w / ar; if (hh <= 98 && hh > 44) out.push({ hh: hh, hw: w, side: true, top: 8 + hh + 5, w: Math.abs(w - 50) * 0.012 }); });
      return out;
    }
    var N = U.length, F = new Array(N + 1), pages = [];
    F[N] = { c: 0 };
    for (var i = N - 1; i >= 0; i--) {
      var best = null;
      for (var j = i + 1; j <= Math.min(N, i + 9); j++) { var t = tryPage(i, j, topOf(i)); if (t && F[j] && (!best || t.c + F[j].c < best.c)) best = { c: t.c + F[j].c, j: j, pg: t }; }
      F[i] = best;
    }
    var at = 0;
    if (o.first) {
      var bf = null, G0 = null;
      // 第一頁也可以只放主圖＋第一站的標題與重點，照片從下一頁開始
      if (N && U[0].r) for (var j0 = 1; j0 <= Math.min(N, 9); j0++) { var t0 = tryPage(0, j0, TOP, null, true); if (t0 && F[j0] && (!G0 || t0.c + F[j0].c < G0.c)) G0 = { c: t0.c + F[j0].c, j: j0, pg: t0 }; }
      firstPages().forEach(function (v) {
        for (var j = 0; j <= Math.min(N, 7); j++) {
          var room = BOT - v.top, t = j ? tryPage(0, j, v.top, o.first.hero ? [o.first.hero] : []) : { c: pageC + Math.max(0, room) / (BOT - 14) * 7 + (N ? 0.2 : 0), bs: [], fit: null, Hm: room };
          if (!t || !F[j] || room < 0) continue;
          var c = t.c + v.w + F[j].c; if (!bf || c < bf.c) bf = { c: c, j: j, pg: t, v: v };
        }
        var left = BOT - v.top - (N ? gs[0].th : 0) - (o.first.hero ? capBlockH([o.first.hero], MW) : 0);
        if (G0 && left >= 0) { var c2 = pageC + 0.25 + left / (BOT - 14) * 7 + v.w + G0.c; if (!bf || c2 < bf.c) bf = { c: c2, j: G0.j, pg: { bs: [{ g: 0, i: 0, j: 0, s: true, n: 0 }], fit: null, Hm: left }, v: v, next: G0.pg }; }
      });
      if (!bf) bf = { j: 0, pg: { bs: [], fit: null, Hm: 0 }, v: firstPages().pop() };
      pages.push(emit(bf.pg, bf.v.top, bf.v)); if (bf.next) pages.push(emit(bf.next, TOP, null)); at = bf.j;
    }
    if (o.tail) {   // 文字頁剩下的空間直接接照片；放不下才另起一頁
      var tTop = Math.max.apply(null, o.tail.items.map(function (e) { return e.y + (e.h || 11.5); })) + 3, bt = null;
      for (var a = 1; a <= Math.min(N, 9); a++) [tTop, TOP].forEach(function (tp) {
        var t = tryPage(0, a, tp, null, true), c; if (!t || !F[a]) return;
        c = t.c + F[a].c + (tp === TOP ? pageC + (BOT - tTop) / (BOT - 14) * 5 : 0); if (!bt || c < bt.c) bt = { c: c, j: a, pg: t, top: tp };
      });
      if (bt) {
        var lt = emit(bt.pg, bt.top, null);
        if (bt.top === TOP) pages.push(o.tail, lt); else { lt.items = o.tail.items.concat(lt.items); lt.heads = o.tail.heads.concat(lt.heads); lt.cont = o.tail.cont || lt.cont; pages.push(lt); }
        at = bt.j;
      } else pages.push(o.tail);
    }
    while (at < N) { var f = F[at]; if (!f) break; var fp = emit(f.pg, topOf(at), null); fp.big = o.food && !at; pages.push(fp); at = f.j; }
    return pages;
    function emit(pg, top, v) {
      var items = [], y = top, m = 0, heads = [], last = '', cont = '';
      // 剩下的一點高度平均分到區塊之間，不全部堆在頁尾
      var slack = pg.fit ? Math.max(0, pg.Hm - pg.fit.h) : 0, sp = pg.bs.length > 1 ? Math.min(6, slack / pg.bs.length) : 0;
      pg.bs.forEach(function (b, k) {
        var g = gs[b.g]; if (k) y += 4.5 + sp; last = g.pl.label;
        if (b.s) {
          items.push({ k: 'head', it: { pl: g.pl }, x: MX, y: y, w: MW }); heads.push(g.pl.name + '|' + g.pl.label); y += 11.5;
          if (g.strip) { items.push({ k: 'strip', it: g.strip, x: MX, y: y, w: MW, h: g.strip.h }); y += g.strip.h + 2.6; }
          g.cards.forEach(function (c) { var h = noteGeom(c.r, MW, c.lines); items.push({ k: 'note', it: c, x: MX, y: y, w: MW, h: h }); y += h + 2.6; });
        } else if (!k) cont = g.pl.label;
        if (b.n) {
          var ts = [], w = pg.fit.w, od = pg.fit.pick[m].o, t = pg.fit.pick[m++].t; var bw = w * pg.fit.pick[m - 1].f; placeTree(t, MX + (MW - bw) / 2, y, bw, ts);
          ts.forEach(function (q, z) { items.push({ k: 'photo', it: { r: U[b.i + (od ? od[z] : z)].r }, x: q.x, y: q.y, w: q.w, h: q.h }); });
          y += t.a * w + t.b;
        }
      });
      return { items: items, heads: heads, cont: cont, v: v };
    }
  }

  /* ---------- 組書 ---------- */
  var dims = {};
  function preloadDims(recs) {
    return Promise.all(recs.map(function (r) {
      if (dims[r.id]) return null;
      return loadImg(r, false).then(function (im) { if (im) { dims[r.id] = im.width / im.height; if (im.close) im.close(); } });
    }));
  }
  function stopsLine(day) { return day.stops.map(function (s) { return s.name.replace(/（.*?）/g, ''); }).join('→'); }
  function build(o) {
    var A = window.JournalAPI, size = SIZES[o.size];
    var items = A.items().filter(function (r) { return o.authors.indexOf(A.who(r)) >= 0 && !(o.skip && o.skip[r.id]); });
    var photos = items.filter(A.isPhoto).sort(A.byTime);
    var maxP = o.maxPages || 0;   // 不限頁數：照片維持大張；要控制頁數時才傳 maxPages
    return preloadDims(photos.concat([o.coverBlob ? { id: '__cover', blob: o.coverBlob } : null, o.backBlob ? { id: '__back', blob: o.backBlob } : null, o.insideBlob ? { id: '__inside', blob: o.insideBlob } : null].filter(Boolean))).then(function () {
      // 頁數超過上限時，一級一級把風景、食物照縮小、一頁多放幾張（人物照維持大張）
      var bk = null;
      for (var D = 0; D <= 5; D++) { bk = compose(D); bk.dense = D; if (!maxP || bk.interior <= maxP) break; }
      return bk;
    });
    function compose(D) {
      var wallCap = [6, 8, 10, 12, 14, 16][D], foodCap = [6, 8, 10, 12, 14, 16][D], pw = D ? 2.2 : 1;
      var lsideCap = [5, 6, 7, 8, 9, 10][D], lwallCap = [7, 9, 11, 13, 15, 17][D];
      var inlineN = D <= 1 ? 2 : D <= 3 ? 1 : 0;
      var wf = function (r) { return isPeople(r) ? pw : 1; };
      capMode = {};
      var PW = size.land ? 100 * size.w / size.h : 100, H = size.land ? 100 : 100 * size.h / size.w;
      var used = {};
      var cover = o.coverBlob ? { id: '__cover', blob: o.coverBlob } : null, back = o.backBlob ? { id: '__back', blob: o.backBlob } : null;
      var pick = function (pred) { var r = photos.filter(function (x) { return !used[x.id] && (!pred || pred(x)); })[0] || null; if (r) used[r.id] = 1; return r; };
      var land = function (r) { return (dims[r.id] || 1.3) >= 1.15; }, tall = function (r) { return (dims[r.id] || 1) < 0.95; };
      var L = [{ t: 'cover', photo: cover }];
      L.push({ t: 'inside', photo: o.insideBlob ? { id: '__inside', blob: o.insideBlob } : (size.land ? (pick(function (r) { return isPeople(r) && land(r); }) || pick(land) || pick()) : (pick(function (r) { return isPeople(r) && tall(r); }) || pick(tall) || pick())) });
      var toc = { t: 'toc', photos: [] }; L.push(toc);
      var lastCity = null, homeBack = false;
      DAYS.forEach(function (day) {
        var its = items.filter(function (r) { return (A.effDay ? A.effDay(r) : r.day) === day.id; }).sort(A.byTime);
        if (!its.length) return;
        var dayPhotos = its.filter(A.isPhoto);
        // 每個地點歸到一座城市（一天可能換兩、三座城），依行程先後排成「城市段落」
        var al = DAYCITY[day.id] || ['wien'];
        var tOf = function (r) { return Date.parse(String(r.takenAt || r.addedAt || '').slice(0, 19)) || 0; };
        var raw = A.groupsFor(day, its).map(function (g, gi) {
          var nm = (g.place.name || '') + ' ' + (A.placeTitle(g.place) || ''), ct = null;
          for (var q = 0; q < al.length; q++) if (KEYS[al[q]].test(nm)) { ct = al[q]; break; }
          if (!ct && al.length === 1) ct = al[0];
          var ts = g.items.map(tOf).filter(Boolean).sort(function (a, b) { return a - b; });
          return { g: g, city: ct, t0: ts[0] || 0, gi: gi };
        });
        raw.forEach(function (x) {
          if (x.city) return;
          var best = null, bd = Infinity;
          raw.forEach(function (y) { if (y === x || !y.city || !x.t0 || !y.t0) return; var dd = Math.abs(x.t0 - y.t0); if (dd < bd) { bd = dd; best = y; } });
          x.city = best ? best.city : al[0];
        });
        raw.sort(function (a, b) { return (al.indexOf(a.city) - al.indexOf(b.city)) || (a.gi - b.gi); });
        var recCity = {}; raw.forEach(function (x) { x.g.items.forEach(function (r) { recCity[r.id] = x.city; }); });
        var c0 = raw.length ? raw[0].city : al[0];
        var free = dayPhotos.filter(function (r) { return !used[r.id] && (recCity[r.id] || c0) === c0; });
        if (!free.length) free = dayPhotos.filter(function (r) { return !used[r.id]; });
        var heroOk = function (r) { return size.land ? (dims[r.id] || 1) < 1.6 : land(r); };
        var hero = free.filter(function (r) { return isPeople(r) && heroOk(r); })[0] || free.filter(isPeople)[0] || free.filter(function (r) { return size.land ? true : land(r); })[0] || free[0] || null;
        if (hero) used[hero.id] = 1;
        var mealNames = []; DAYS.forEach(function (dd) { dd.meals.forEach(function (m) { mealNames.push(m.name); }); });
        var mealPh = dayPhotos.filter(function (r) { return !used[r.id] && mealNames.indexOf(r.place) >= 0; });
        var foodPages = [];
        var fcity = function (ch) { return recCity[ch[0].id] || c0; };
        if (!size.land) {   // 直式：同一座城的餐廳連著排；不到四張就留在當天行程裡
          al.forEach(function (ct) {
            var part = mealPh.filter(function (r) { return (recCity[r.id] || c0) === ct; }).sort(A.byTime); if (part.length < 4) return;
            var fg = [], by = {}; part.forEach(function (r) { if (!by[r.place]) { by[r.place] = { pl: { kind: 'meal', name: r.place, label: r.place }, info: '', notes: [], photos: [] }; fg.push(by[r.place]); } by[r.place].photos.push(r); used[r.id] = 1; });
            foodPages.push({ t: 'mix', food: true, day: day, city: ct, gs: fg });
          });
        } else if (D && mealPh.length >= 2) {   // 要省頁數：同一座城的餐廳合在一起排
          al.forEach(function (ct) {
            var part = mealPh.filter(function (r) { return (recCity[r.id] || c0) === ct; }); if (!part.length) return;
            chunkW(part, foodCap, wf).forEach(function (ch) { var nm = []; ch.forEach(function (r) { if (nm.indexOf(r.place) < 0) nm.push(r.place); }); foodPages.push({ t: 'food', day: day, city: ct, place: nm.join('・'), photos: ch }); });
          });
          mealPh.forEach(function (r) { used[r.id] = 1; });
        } else if (mealPh.length >= 4) {   // 依餐廳分頁，標題寫餐廳名稱
          var byRest = [], seenR = {};
          mealPh.forEach(function (r) { var k = r.place || ''; if (!seenR[k]) { seenR[k] = []; byRest.push(k); } seenR[k].push(r); });
          byRest.forEach(function (k) { chunkPhotos(seenR[k], foodCap).forEach(function (ch) { foodPages.push({ t: 'food', day: day, city: fcity(ch), place: k, photos: ch }); }); });
          mealPh.forEach(function (r) { used[r.id] = 1; });
        }
        var seenCap = {};
        its.filter(A.isPhoto).forEach(function (r) {
          var t = String(r.note || '').trim();
          if (!t || seenCap[t]) { capMode[r.id] = 'hide'; return; }
          seenCap[t] = 1;
          capMode[r.id] = 'show';
        });
        var groups = raw.map(function (x) {
          var g = x.g;
          return { city: x.city, pl: { name: g.place.name, label: A.placeTitle(g.place), kind: g.place.kind, n: g.place.n }, info: g.place.name ? infoOf(day, g.place.name) : '',
            photos: g.items.filter(function (r) { return A.isPhoto(r) && !used[r.id]; }),
            notes: g.items.filter(A.isNote) };
        }).filter(function (g) { return g.photos.length || g.notes.length; });
        var segs = [];
        groups.forEach(function (g) { var sg = segs[segs.length - 1]; if (!sg || sg.city !== g.city) segs.push(sg = { city: g.city, gs: [] }); sg.gs.push(g); });
        foodPages.forEach(function (fp) { if (!segs.some(function (sg) { return sg.city === fp.city; })) segs.push({ city: fp.city, gs: [] }); });
        if (!segs.some(function (sg) { return sg.city === c0; }) && (hero || !segs.length)) segs.push({ city: c0, gs: [] });
        segs.sort(function (a, b) { return al.indexOf(a.city) - al.indexOf(b.city); });
        var textSeq = function (g, spec, inlineN) {
          var s = [{ t: 'head', pl: g.pl, h: 11 }];
          if (g.info) s.push(Object.assign(noteItem({ id: 'info-' + day.id + g.pl.name, text: g.info, infoBox: true }, spec.cols > 1 && !g.photos.length ? 'all' : 1, spec), { label: '旅遊重點' }));
          var inl = g.photos.slice().sort(function (a, b) { return (pRank(b) - pRank(a)) || A.byTime(a, b); }).filter(function (r) { return D < 3 || pRank(r); }).slice(0, inlineN);
          g.rest = g.photos.filter(function (r) { return inl.indexOf(r) < 0; });
          inl.concat(g.notes).sort(A.byTime).forEach(function (r, k) {
            if (A.isPhoto(r)) { var span = (spec.cols > 1 && (dims[r.id] || 1.3) >= 1.15 && (isPeople(r) || (!D && k === 0 && g.photos.length >= 2))) ? 'all' : 1; s.push(photoItem(r, dims[r.id], span, spec)); }
            else { var long = spec.cols > 1 && Array.from(r.text).length > 150; var ni = noteItem(r, long ? 'all' : 1, spec); ni.label = r.capCard ? '照片說明' : r.star ? '重點見聞' : 'Memo'; s.push(ni); }
          });
          return s;
        };
        segs.forEach(function (seg, si) {
          var city = seg.city, arrival = city === 'home' && day.id >= 9;
          // 換城（或回到桃園）時先放一頁章首
          if (city !== lastCity || (arrival && !homeBack)) {
            L.push({ t: 'open', day: day, city: city, arrival: arrival, budvar: its.some(function (r) { return /百威|Budvar/i.test(r.place || ''); }), places: seg.gs.map(function (g) { return g.pl.label; }) });
            lastCity = city; if (arrival) homeBack = true;
          }
          var first = si === 0;
          if (!size.land) {
            // 直式：滿版拼圖。文字特別長的地點先用文字頁排完，照片再接著排
            var spec1 = { x0: 7, w: 86, cols: 1, gut: 0 }, parts = [[]];
            seg.gs.forEach(function (g) {
              var long = g.notes.reduce(function (a, r) { return a + noteGeom(r, 86, wrap(r.text, NS, SANS, 400, 80)) + 2.6; }, 0) > 52;
              if (!long) { parts[parts.length - 1].push(g); return; }
              var ph = g.photos; parts.push({ text: textSeq(Object.assign({}, g, { photos: [] }), spec1, 0) });
              parts.push(ph.length ? [{ pl: g.pl, info: '', notes: [], photos: ph, cont: true }] : []);
            });
            var pc = [0.95, 1.2, 1.5, 1.9, 2.4, 3][D];
            var tail = null;
            parts.forEach(function (pt, k) {
              var isF = first && k === 0;
              if (pt.text) {
                var tp = paginate(pt.text, 14, H, spec1, 14), nx = parts[k + 1]; if (nx && nx.length) tail = tp.pop();
                tp.forEach(function (pg) { L.push({ t: 'day', day: day, city: city, first: false, lay: pg }); }); return;
              }
              if (!pt.length && !(isF && (hero || seg.gs.length))) return;   // 這天只有章首、沒有其他紀錄：不留一頁空白
              var tl = tail; tail = null;
              flow(pt, H, { pageC: pc, tail: tl, first: isF ? { hero: hero, rows: clamp(wrap(stopsLine(day), 3, SANS, 600, 86), 2).length } : null }).forEach(function (lay, z) { L.push({ t: 'mix', day: day, city: city, first: isF && z === 0, hero: isF && z === 0 ? hero : null, lay: lay }); });
            });
          } else {
            // 橫式：開場頁＝照片＋標題與行程；之後每頁＝左側文字欄＋右側照片牆
            if (first) L.push({ t: 'lopen', day: day, city: city, hero: hero });
            var side = { x0: 7, w: 38, cols: 1, gut: 0 }, wide = { x0: 7, w: PW - 14, cols: 3, gut: 4 };
            var chunk = null, chunks = [];
            var est = function (g) { return 12 + (g.info ? 20 : 0) + g.notes.reduce(function (a, r) { return a + noteGeom(r, 38, wrap(r.text, NS, SANS, 400, 32)) + GAP; }, 0); };
            seg.gs.forEach(function (g) {
              var h = est(g);
              if (!chunk || (g.photos.length && chunk.ph.length) || chunk.h + h > H - 14) { chunk = { gs: [], ph: [], h: 0 }; chunks.push(chunk); }   // 每個有照片的地點自成一頁
              chunk.gs.push(g); chunk.h += h; chunk.ph = chunk.ph.concat(g.photos);
            });
            chunks.forEach(function (ch) {
              var seq2 = []; ch.gs.forEach(function (g) { seq2 = seq2.concat(textSeq(g, side, 0)); });
              if (!ch.ph.length) { paginate(ch.gs.reduce(function (a, g) { return a.concat(textSeq(g, wide, 2)); }, []), 14, H, wide, 14).forEach(function (pg) { L.push({ t: 'ltext', day: day, city: city, lay: pg }); }); return; }
              var pgs = paginate(seq2, 14, H, side, 18), byKey = {};
              ch.gs.forEach(function (g) { byKey[g.pl.name + '|' + g.pl.label] = g; });
              var pending = [], phPlace = (ch.gs.filter(function (g) { return g.photos.length; })[0] || ch.gs[0]).pl.label;
              pgs.forEach(function (pg) {
                var own = [];
                pg.heads.forEach(function (key) { var g = byKey[key]; if (g) own = own.concat(g.photos); });
                if (!own.length) { own = pending; pending = []; }
                else if (pending.length) { chunkW(pending, lwallCap, wf).forEach(function (pp) { L.push({ t: 'wall', day: day, city: city, place: phPlace, photos: pp }); }); pending = []; }
                var take = chunkW(own, lsideCap, wf)[0] || [];
                L.push({ t: 'lside', day: day, city: city, lay: pg, photos: take, cont: !pg.heads.length ? phPlace : '' });
                pending = own.slice(take.length);
              });
              if (pending.length) chunkW(pending, lwallCap, wf).forEach(function (pp) { L.push({ t: 'wall', day: day, city: city, place: phPlace, photos: pp }); });
            });
          }
          foodPages.forEach(function (fp) {
            if (fp.city !== city) return;
            if (!fp.gs) { L.push(fp); return; }
            flow(fp.gs, H, { food: true, pageC: [0.95, 1.2, 1.5, 1.9, 2.4, 3][D] }).forEach(function (lay) { L.push({ t: 'mix', food: true, day: day, city: city, lay: lay }); });
          });
        });
      });
      // 目錄照片：從有主角的照片裡，旅程前中後各挑一張
      var tp = photos.filter(isPeople); if (tp.length < 3) tp = photos;
      toc.photos = tp.length < 4 ? tp.slice(0, 3) : [0.2, 0.5, 0.85].map(function (k) { return tp[Math.floor(k * tp.length)]; });
      var end = { t: 'end', photo: back, photos: [] };
      var interior = L.length - 1 + 1;
      var target = o.pad ? Math.max(size.tt ? 40 : 8, Math.ceil(interior / 8) * 8) : interior, mi = 0;
      if (maxP && target > maxP) target = Math.max(interior, maxP);
      while (interior++ < target) L.push({ t: 'memo', i: mi++ });
      L.push(end);
      L.forEach(function (pg, i) { pg.n = i; });
      var dayStart = {}; L.forEach(function (pg) { if (pg.day && dayStart[pg.day.id] == null) dayStart[pg.day.id] = pg.n; });
      var sheets = L.map(function (pg, i) { return { n: i, pages: [pg] }; });
      return { L: L, sheets: sheets, H: H, PW: PW, size: size, items: items, photos: photos, dayStart: dayStart, interior: L.length - 1 };
    }
  }

  /* ---------- 各種頁面 ---------- */
  function loadImg(r, hi) {
    if (!r) return Promise.resolve(null);
    var blob = hi ? r.blob : (r.thumb || r.blob);
    var viaImg = function () { return new Promise(function (res) { var u = URL.createObjectURL(blob), im = new Image(); im.onload = function () { res(im); setTimeout(function () { URL.revokeObjectURL(u); }, 0); }; im.onerror = function () { URL.revokeObjectURL(u); res(null); }; im.src = u; }); };
    if (window.createImageBitmap) return createImageBitmap(blob).catch(viaImg);
    return viaImg();
  }
  function dayDateLabel(day) { var m = String(day.title || '').match(/^([^ ]*?（.）)/); return m ? m[1] : window.JournalAPI.dayDate(day); }
  function grad(p, y0, y1, a0, a1) {
    var c = p.c, g = c.createLinearGradient(0, p.PY(y0), 0, p.PY(y1));
    g.addColorStop(0, 'rgba(25,15,8,' + a0 + ')'); g.addColorStop(1, 'rgba(25,15,8,' + a1 + ')');
    c.fillStyle = g; c.fillRect(p.P(p.rx0), p.PY(y0), p.L(p.rx1 - p.rx0), p.L(y1 - y0));
  }

  // 目錄（直式：右側照片欄；橫式：右半邊照片牆）
  function drawToc(p, bk, o, imgs, pg) {
    var H = bk.H, PW = bk.PW, A = window.JournalAPI, c = p.c, landL = bk.size.land;
    p.bg(C.paper);
    var pine = C.olive, gold = '#9A7330';
    var cy = landL ? 10 : 13;
    p.text('CONTENTS', 7, cy, 2.6, F.josef, 700, pine, 'left', 1);
    star4(p, 7 + textW('CONTENTS', 2.6, F.josef, 700) + 9.5, cy - 0.9, 1.1, gold);
    var credits = ['發行　' + o.authors.join('、'), '製作　相約奧捷 App', '出刊　' + A.tripRange().slice(0, 4) + '.' + A.dayDate(DAYS[DAYS.length - 1]).split('/')[0]];
    if (!landL) credits.forEach(function (t, i) { p.text(clamp(wrap(t, 2.1, F.sans, 400, 30), 1)[0], 93, 13 + i * 3.4, 2.1, F.sans, 400, C.soft, 'right'); });
    var map = {}; pg.photos.forEach(function (r, i) { map[r.id] = imgs[i]; });
    if (landL) { if (pg.photos.length) mosaic(p, pg.photos, map, 72, 8, PW - 79, H - 18, true); }
    else {
      var colX = 67, cw = 26, top = 34, bottom = H - 12, n = imgs.length || 1, py = top;
      var hs = pg.photos.map(function (r) { return cw / (dims[r.id] || 1.33); }), k = Math.min(1, (bottom - top - (n - 1) * 2) / (hs.reduce(function (a, b) { return a + b; }, 0) || 1));
      imgs.forEach(function (im, i) { p.img(im, colX + cw * (1 - k), py, cw * k, hs[i] * k); py += hs[i] * k + 2; });
    }
    var y = landL ? 18 : 22, tsz = landL ? 5.6 : 6.8;
    var tl = clamp(wrap(o.title, tsz, F.serif, 900, landL ? 60 : 56), 2);
    tl.forEach(function (l, i) { p.text(l, 7, y + i * tsz * 1.2, tsz, F.serif, 900, pine, 'left', 0.3); }); y += (tl.length - 1) * tsz * 1.2 + 5.6;
    if (o.sub) { p.text(clamp(wrap(o.sub, 3, F.sans, 500, 56), 1)[0], 7.2, y, 3, F.sans, 500, C.soft); y += 4.6; }
    if (landL) { p.text(clamp(wrap(credits.join('　'), 2.1, F.sans, 400, 60), 1)[0], 7.2, y - 0.4, 2.1, F.sans, 400, C.soft); y += 3; }
    var days = DAYS.filter(function (d) { return bk.dayStart[d.id] != null; });
    var avail = H - (landL ? 16 : 22) - y, step = Math.min(landL ? 9 : 13, Math.max(landL ? 4.8 : 6.6, landL ? avail / Math.max(1, days.length + 2.2) : (H - 22 - y - (Math.ceil(o.authors.length / 2) - 1) * 5.5) / Math.max(1, days.length)));
    y += 4;
    days.forEach(function (d) {
      var n = bk.dayStart[d.id], num = (n < 10 ? '0' : '') + n, cities = [];
      bk.L.forEach(function (q) { if (q.day === d && q.city && cities.indexOf(q.city) < 0) cities.push(q.city); });
      p.text(num, 7, y + 0.6, 2.6, F.josef, 700, C.soft);
      var sx = 14; cities.forEach(function (ct) { p.rect(sx, y - 2.6, 1.5, 3.4, TH[ct].col[0]); sx += 2.2; });
      sx += 1;
      var sub = A.dayDate(d) + '　' + cities.map(function (ct) { return TH[ct].la; }).join(' · ');
      if (landL) {
        p.text(d.short, sx, y + 0.6, fitSize(d.short, F.serif, 900, 3.4, 43 - sx), F.serif, 900, C.ink);
        p.text(sub, 68, y + 0.4, fitSize(sub, F.sans, 400, 2, 23.5), F.sans, 400, C.soft, 'right');
      } else {
        p.text(clamp(wrap(d.short, 3.7, F.serif, 900, 63 - sx), 1)[0], sx, y + 0.5, 3.7, F.serif, 900, C.ink);
        p.text(sub, sx + 0.2, y + 3.4, fitSize(sub, F.sans, 400, 2, 62.5 - sx), F.sans, 400, C.soft);
      }
      y += step;
    });
    p.text('MEMBERS', 7, y + 1, 2.2, F.josef, 700, pine, 'left', 0.8); y += 6;
    o.authors.forEach(function (nme, i) {
      var its = bk.items.filter(function (r) { return A.who(r) === nme; }), ph = its.filter(A.isPhoto).length;
      var per = landL ? 3 : 2, xx = 7 + (i % per) * (landL ? 21 : 29), yy = y + Math.floor(i / per) * 5.5;
      c.fillStyle = colorOf[nme] || C.red; c.beginPath(); c.arc(p.P(xx + 1.2), p.PY(yy - 1), p.L(1.2), 0, Math.PI * 2); c.fill();
      p.text(nme + (landL ? ' ' : '　') + ph + '照・' + (its.length - ph) + '記', xx + 3.5, yy, 2.2, SANS, 400, C.ink);
    });
    folio(p, pg.n);
  }

  // 每頁上方的小標
  function topBar(p, d, extra) {
    var PW = p.W, lab = d.label.toUpperCase(), x = 7, la = T.la;
    p.text(lab, x, 9, 2.5, F.josef, 700, C.olive, 'left', 0.5);
    var lx = x + textW(lab, 2.5, F.josef, 700) + Array.from(lab).length * 0.5 + 2.5, law = textW(la, 3, F.corm, 'italic 600');
    var t = d.short + (extra ? '｜' + extra : '');
    p.text(clamp(wrap(t, 2.9, F.sans, 700, PW - 7 - lx - law - 6), 1)[0], lx, 9.1, 2.9, F.sans, 700, C.ink);
    p.text(la, PW - 7, 9.2, 3, F.corm, 'italic 600', C.olive, 'right');
    p.rect(x, 10.6, PW - 14, 0.18, C.olive);
  }
  function drawItems(p, pg, imgs) {
    pg.lay.items.forEach(function (e) {
      if (e.k === 'head') placeHead(p, e.it, e.x, e.y, e.w);
      else if (e.k === 'photo') {
        polaroid(p, imgs[e.it.r.id], e.it.r, e.x, e.y, e.w, e.h);
      } else if (e.k === 'note') { e.it.rot = 0; card(p, e.it, e.x, e.y, e.w, e.h); }
    });
    var sp = pg.lay.spec, cw = colW(sp), y1 = p.H - 9;
    pg.lay.end.forEach(function (e, ci) { if (y1 - e > 16) leaves(p, 'g' + pg.n + ci, [[sp.x0 + ci * (cw + sp.gut) + cw * 0.3, e + 8, 4], [sp.x0 + ci * (cw + sp.gut) + cw * 0.7, e + 12, 3]]); });
  }

  // 直式每日頁：第一頁上方大照片與標題，下方兩欄拼貼
  function drawDay(p, bk, pg, imgs) {
    var H = bk.H, d = pg.day;
    p.bg(C.paper);
    if (pg.first) {
      var hh = pg.heroH, y0 = 8;
      if (pg.hero && hh) {
        var ar = dims[pg.hero.id] || 1.5, iw = Math.min(86, hh * ar), ih = iw / ar;
        p.img(imgs.hero, 7 + (86 - iw) / 2, 8 + (hh - ih), iw, ih);
        y0 = 8 + hh + 6;
      }
      p.text(d.label.toUpperCase() + '　' + dayDateLabel(d), 7, y0 + 3, 2.5, F.josef, 700, C.olive, 'left', 0.4);
      p.text(T.la, 93, y0 + 3.2, 3.4, F.corm, 'italic 600', C.olive, 'right');
      p.text(clamp(wrap(d.short, 6.4, F.serif, 900, 86), 1)[0], 7, y0 + 11, 6.4, F.serif, 900, C.olive);
      p.lines(clamp(wrap(stopsLine(d), 3, SANS, 600, 86), 2), 7, y0 + 16, 3, 4.2, SANS, 500, C.soft);
    } else {   // 續頁：頁首寫上這頁接續的地點
      var f0 = pg.lay.items[0], pl0 = f0 && f0.k !== 'head' && f0.it && f0.it.r ? f0.it.r.place : '';
      topBar(p, d, pl0 ? pl0 + '（續）' : '');
    }
    var list = numberCaps([pg.first ? pg.hero : null].concat(pg.lay.items.filter(function (e) { return e.k === 'photo'; }).map(function (e) { return e.it.r; })));
    if (pg.first && pg.hero && capNo[pg.hero.id]) badge(p, capNo[pg.hero.id], 7 + (86 - Math.min(86, pg.heroH * (dims[pg.hero.id] || 1.5))) / 2 + 1.6, 8 + pg.heroH + 2.8);
    drawItems(p, pg, imgs);
    drawCapBlock(p, list, pg.lay.spec.x0, pg.lay.spec.w, H - 8);
    folio(p, pg.n);
  }

  // 直式內頁（滿版拼圖）
  function drawMix(p, bk, pg, imgs) {
    var H = bk.H, d = pg.day, lay = pg.lay, v = lay.v;
    p.bg(C.paper);
    if (pg.first) {
      var hx = 7, hh = v.hh, y0 = 8 + hh + (hh ? 6 : 0);
      if (pg.hero && hh) p.img(imgs.hero, hx = v.side ? 7 : 7 + (86 - v.hw) / 2, 8, v.hw, hh);
      if (v.side) {   // 標題與行程放在照片右側
        var tx = 7 + v.hw + 5, tw = 93 - tx, ty = 8;
        p.text(d.label.toUpperCase(), tx, ty + 2.4, 2.8, F.josef, 700, C.olive, 'left', 0.5);
        p.text(dayDateLabel(d), tx, ty + 6.8, 2.5, F.sans, 500, C.soft);
        var tl = clamp(wrap(d.short, 5.6, F.serif, 900, tw), 4); p.lines(tl, tx, ty + 15, 5.6, 7, F.serif, 900, C.olive); ty += 15 + (tl.length - 1) * 7 + 5.5;
        p.text(T.la, tx, ty, 3.4, F.corm, 'italic 600', C.olive); ty += 3.4; ln(p, tx, ty, tx + tw, ty, hexA(C.olive, 0.5), 0.15); ty += 5.2;
        d.stops.some(function (st) {
          var ls = clamp(wrap(st.name.replace(/（.*?）/g, ''), 2.7, SANS, 500, tw - 3.4), 2); if (ty + ls.length * 3.7 > 8 + hh + 1) return true;
          circ(p, tx + 0.8, ty - 0.95, 0.55, C.olive); p.lines(ls, tx + 3.4, ty, 2.7, 3.7, SANS, 500, C.ink); ty += ls.length * 3.7 + 1.5; return false;
        });
      } else {
        p.text(d.label.toUpperCase() + '　' + dayDateLabel(d), 7, y0 + 3, 2.5, F.josef, 700, C.olive, 'left', 0.4);
        p.text(T.la, 93, y0 + 3.2, 3.4, F.corm, 'italic 600', C.olive, 'right');
        p.text(clamp(wrap(d.short, 6.4, F.serif, 900, 86), 1)[0], 7, y0 + 11, 6.4, F.serif, 900, C.olive);
        p.lines(clamp(wrap(stopsLine(d), 3, SANS, 600, 86), 2), 7, y0 + 16, 3, 4.2, SANS, 500, C.soft);
      }
    } else if (pg.food && lay.big) {
      p.text('GOURMET', 7, 13, 2.5, F.josef, 700, C.olive, 'left', 0.6);
      p.text('旅途美食', 7, 21.5, 6.4, F.serif, 900, C.olive);
      p.text(clamp(wrap(d.label + '｜' + (lay.cont || d.short), 2.8, F.sans, 500, 50), 1)[0], 93, 21.3, 2.8, F.sans, 500, C.soft, 'right');
      p.text(T.la, 93, 13.2, 3.2, F.corm, 'italic 600', C.olive, 'right');
      p.rect(7, 24.5, 86, 0.18, C.olive);
    } else topBar(p, d, lay.cont);
    var ph = lay.items.filter(function (e) { return e.k === 'photo'; }), list = numberCaps([pg.first ? pg.hero : null].concat(ph.map(function (e) { return e.it.r; })));
    if (pg.first && pg.hero && capNo[pg.hero.id]) badge(p, capNo[pg.hero.id], hx + 2.6, 10.6);
    lay.items.forEach(function (e) {
      if (e.k === 'head') placeHead(p, e.it, e.x, e.y, e.w);
      else if (e.k === 'strip') {
        p.rect(e.x, e.y, e.w, e.h, hexA(C.olive, 0.05)); p.rect(e.x, e.y, 0.5, e.h, C.olive);
        p.text('旅遊重點', e.x + 3, e.y + 5.1, 2.5, F.sans, 700, C.olive, 'left', 0.2);
        p.lines(e.it.lines, e.x + 18, e.y + 5.1, 2.75, 4.15, SANS, 400, C.ink);
      } else if (e.k === 'note') card(p, e.it, e.x, e.y, e.w, e.h);
      else { p.img(imgs[e.it.r.id], e.x, e.y, e.w, e.h); tileCaption(p, e.it.r, e, false); }
    });
    drawCapBlock(p, list, 7, 86, H - 9);
    folio(p, pg.n);
  }

  // 照片牆：整頁排滿照片（兩種方向共用）
  function drawWall(p, bk, pg, imgs) {
    var H = bk.H, PW = bk.PW;
    p.bg(C.paper);
    topBar(p, pg.day, pg.place);
    var list = numberCaps(pg.photos), ch = capBlockH(list, PW - 14);
    mosaic(p, pg.photos, imgs, 7, 14, PW - 14, H - 26 - ch, !pg.place);
    drawCapBlock(p, list, 7, PW - 14, H - 10);
    folio(p, pg.n);
  }

  // 橫式開場頁：直式或接近方形的照片放左邊滿高；橫幅照片放上方滿寬，標題與行程在下方（照片都不裁切）
  function drawLOpen(p, bk, pg, imgs) {
    var H = bk.H, PW = bk.PW, d = pg.day, c = p.c, ar0 = pg.hero ? (dims[pg.hero.id] || 0.8) : 0.8;
    stripes(p, 'lo' + d.id, 0.5);
    var rows = d.stops.map(function (s, i) { return { n: i + 1, t: s.name, sub: s.stay || '' }; });
    var timeline = function (x, y, w, yMax, cols) {
      var per = Math.ceil(rows.length / cols), cw = (w - (cols - 1) * 5) / cols;
      var lh = Math.min(6.2, (yMax - y) / Math.max(1, per + (cols === 1 ? d.meals.length * 0.7 : 0)));
      for (var ci = 0; ci < cols; ci++) {
        var part = rows.slice(ci * per, ci * per + per), x0 = x + ci * (cw + 5);
        if (part.length > 1) p.rect(x0 + 2.1, y - 1.2, 0.35, (part.length - 1) * lh, C.olive);
        part.forEach(function (r, i) {
          var yy = y + i * lh;
          c.fillStyle = C.olive; c.beginPath(); c.arc(p.P(x0 + 2.3), p.PY(yy - 1.2), p.L(1.9), 0, Math.PI * 2); c.fill();
          p.text(String(r.n), x0 + 2.3, yy - 0.3, 2.2, LAT, 700, '#FFFFFF', 'center');
          var subW = r.sub ? textW(r.sub, 2.1, SANS, 400) + 2 : 0;
          p.text(clamp(wrap(r.t, 3, SANS, 600, cw - 7 - subW), 1)[0], x0 + 6, yy, 3, SANS, 600, C.ink);
          if (r.sub) p.text(r.sub, x0 + cw, yy, 2.1, SANS, 400, C.soft, 'right');
        });
      }
      return y + per * lh + 1;
    };
    var meals = function (x, y, lh) { d.meals.forEach(function (m, i) { mark(p, x + 2.3, y + i * lh - 1.2, 2); p.text(m.type + '｜' + m.name, x + 6, y + i * lh, 2.4, SANS, 400, C.soft); }); };
    if (ar0 >= 1.3) {
      var hh = Math.min(H * 0.6, PW / ar0);
      var hl = numberCaps([pg.hero]);
      if (imgs.hero) { var hr = p.imgSafe(imgs.hero, p.rx0, -p.b, p.rx1 - p.rx0, hh + p.b, 0, 0, PW, hh); if (hr) tileCaption(p, pg.hero, hr, false); }
      drawCapBlock(p, hl, 6, 46, H - 8);
      p.rect(p.rx0, hh, p.rx1 - p.rx0, 0.6, C.olive);
      var y = hh + 9;
      p.text(d.label.toUpperCase(), 6, y, 4.2, LAT, 700, C.olive, 'left', 0.6);
      p.text(dayDateLabel(d), 6, y + 5.5, 2.8, SANS, 700, C.ink);
      if (hl.length) p.text(d.short, 6, y + 13.5, fitSize(d.short, SERIF, 900, 5.6, 44), SERIF, 900, C.ink);
      else p.lines(clamp(wrap(d.short, 5.6, SERIF, 900, 44), 2), 6, y + 13.5, 5.6, 6.6, SERIF, 900, C.ink);
      var tx = 56; p.text('今日行程', tx, y - 1, 2.8, SANS, 700, C.olive);
      var yEnd = timeline(tx, y + 4.5, PW - tx - 6, H - 14, rows.length > 4 ? 2 : 1);
      meals(tx, Math.min(yEnd + 2, H - 12), 4);
    } else {
      var sx = PW * 0.58;
      var hl2 = numberCaps([pg.hero]);
      if (imgs.hero) { var hr2 = p.imgSafe(imgs.hero, -p.b, -p.b, sx + p.b, H + 2 * p.b, 0, 0, sx, H); if (hr2) tileCaption(p, pg.hero, hr2, false); }
      else { p.rect(-p.b, -p.b, sx + p.b, H + 2 * p.b, '#E7DCC2'); leaves(p, 'lh' + d.id, [[20, 30, 8], [50, 55, 10], [30, 80, 7]]); }
      drawCapBlock(p, hl2, sx + 6, PW - sx - 12, H - 8);
      p.rect(sx, -p.b, 0.6, H + 2 * p.b, C.olive);
      var x = sx + 6, w = PW - x - 6, y2 = 13;
      smallMast(p, x, y2, 3.4, C.olive);
      p.text(d.label.toUpperCase(), x, y2 + 9, 4.2, LAT, 700, C.olive, 'left', 0.6);
      p.text(dayDateLabel(d), x + textW(d.label.toUpperCase(), 4.2, LAT, 700) + 3, y2 + 9, 2.8, SANS, 700, C.ink);
      var tl = clamp(wrap(d.short, 6.2, SERIF, 900, w), 2);
      tl.forEach(function (l, i) { p.text(l, x, y2 + 18 + i * 7.4, 6.2, SERIF, 900, C.ink); });
      y2 += 18 + (tl.length - 1) * 7.4 + 8;
      p.text('今日行程', x, y2, 2.8, SANS, 700, C.olive); y2 += 5;
      var ye = timeline(x, y2, w, H - 20, 1);
      meals(x, ye, 4.3);
    }
    folio(p, pg.n);
  }

  // 橫式內頁：左側文字欄（地點、重點、見聞），右側照片牆
  function drawLSide(p, bk, pg, imgs) {
    var H = bk.H, PW = bk.PW;
    stripes(p, 'ls' + pg.n, 0.45);
    p.text(pg.day.label.toUpperCase(), 7, 9, 2.5, F.josef, 700, C.olive, 'left', 0.5);
    p.text(clamp(wrap(pg.day.short, 2.8, F.sans, 700, 24), 1)[0], 7 + textW(pg.day.label.toUpperCase(), 2.5, F.josef, 700) + 4, 9.1, 2.8, F.sans, 700, C.ink);
    p.rect(7, 10.6, 38, 0.18, C.olive);
    if (pg.cont) p.text(clamp(wrap(pg.cont + '（續）', 3.6, F.serif, 900, 38), 1)[0], 7, 17, 3.6, F.serif, 900, C.ink);
    drawItems(p, pg, imgs);
    if (pg.photos.length) {
      
      var list = numberCaps(pg.photos), ch = capBlockH(list, PW - 57);
      mosaic(p, pg.photos, imgs, 50, 8, PW - 57, H - 18 - ch, true);
      drawCapBlock(p, list, 50, PW - 57, H - 10);
    }
    else leaves(p, 'lsx' + pg.n, [[80, 40, 8], [105, 70, 6]]);
    p.rightPage = false; folio(p, pg.n);
  }
  function drawLText(p, bk, pg, imgs) {
    stripes(p, 'lt' + pg.n, 0.45);
    topBar(p, pg.day);
    drawItems(p, pg, imgs);
    folio(p, pg.n);
  }

  // 美食頁：格紋底＋相框格子（直式 2 欄、橫式 3 欄）
  function drawFood(p, bk, pg, imgs) {
    var H = bk.H, PW = bk.PW, c = p.c, cols = bk.size.land ? 3 : 2;
    p.bg(C.paper);
    p.text('GOURMET', 7, 13, 2.5, F.josef, 700, C.olive, 'left', 0.6);
    p.text('旅途美食', 7, 21.5, 6.4, F.serif, 900, C.olive);
    p.text(clamp(wrap(pg.day.label + '｜' + (pg.place || pg.day.short), 2.8, F.sans, 500, PW - 50), 1)[0], PW - 7, 21.3, 2.8, F.sans, 500, C.soft, 'right');
    p.text(T.la, PW - 7, 13.2, 3.2, F.corm, 'italic 600', C.olive, 'right');
    p.rect(7, 24.5, PW - 14, 0.18, C.olive);
    // 依照片原始比例排成相框牆（依拍攝時間排列、不裁切），說明寫在照片下緣
    var list = pg.photos.slice().sort(window.JournalAPI.byTime);
    var caps = numberCaps(list), ch = capBlockH(caps, PW - 14);
    var tiles = justify(list.map(function (r) { return dims[r.id] || 1.33; }), 7, 29, PW - 14, H - 41 - ch, 2.4);
    list.forEach(function (r, i) {
      var t = tiles[i];
      p.img(imgs[r.id], t.x, t.y, t.w, t.h);
      tileCaption(p, r, t, true);
    });
    drawCapBlock(p, caps, 7, PW - 14, H - 10);
    folio(p, pg.n);
  }

  function drawMemo(p, bk, pg) {
    var H = bk.H, PW = bk.PW, c = p.c;
    stripes(p, 'memo' + pg.i, 0.35);
    if (pg.i % 2 === 0) {
      p.text('Memo', 8, 18, 7, F.corm, 'italic 600', C.olive); p.text('旅途筆記', 25, 17.6, 4.4, F.serif, 900, C.ink);
      p.text('____ 年 ____ 月 ____ 日', PW - 8, 17, 2.6, SANS, 400, C.soft, 'right');
      c.save(); c.setLineDash([p.L(0.5), p.L(1.1)]); c.strokeStyle = 'rgba(83,78,73,.4)'; c.lineWidth = p.L(0.25);
      for (var y = 30; y <= H - 14; y += 8) { c.beginPath(); c.moveTo(p.P(8), p.PY(y)); c.lineTo(p.P(PW - 8), p.PY(y)); c.stroke(); }
      c.restore(); leaves(p, 'mm' + pg.i, [[PW - 14, H - 16, 4]]);
    } else {
      p.text('Tickets', 8, 18, 7, F.corm, 'italic 600', C.olive); p.text('貼票根的地方', 28, 17.6, 4.4, F.serif, 900, C.ink);
      p.text('門票、車票、明信片、收據…', 8.5, 24, 2.6, SANS, 400, C.soft);
      c.save(); c.setLineDash([p.L(1), p.L(1)]); c.strokeStyle = 'rgba(83,78,73,.45)'; c.lineWidth = p.L(0.3);
      var hw = (PW - 20) / 2, bh = (H - 44) / 3;
      [[8, 30, hw, bh], [12 + hw, 30, hw, bh * 1.4], [8, 34 + bh, hw, bh * 1.4], [12 + hw, 34 + bh * 1.4, hw, bh], [8, 38 + bh * 2.4, PW - 16, H - 12 - (38 + bh * 2.4)]].forEach(function (q) { c.strokeRect(p.P(q[0]), p.PY(q[1]), p.L(q[2]), p.L(q[3])); });
      c.restore();
      tape(p, 14, 30, 10, -0.4, C.tape); tape(p, PW - 14, 30, 10, 0.4, C.tape2);
    }
    folio(p, pg.n);
  }

  /* ---------- 輸出一頁 ---------- */
  function pageRecs(pg) {
    if (pg.t === 'cover' || pg.t === 'inside' || pg.t === 'end') return pg.photo ? [pg.photo] : [];
    if (pg.t === 'toc' || pg.t === 'food' || pg.t === 'wall') return pg.photos;
    var rs = [];
    if (pg.lay) rs = pg.lay.items.filter(function (e) { return e.k === 'photo'; }).map(function (e) { return e.it.r; });
    if (pg.t === 'lside') rs = rs.concat(pg.photos);
    if (pg.hero) rs.push(pg.hero);
    return rs;
  }
  function render(bk, sheet, o, pm, hi) {
    var size = bk.size, pg = sheet.pages[0];
    var p = Pen({ mmW: size.w, mmH: size.h, dw: bk.PW, dh: bk.H }, pm);
    p.W = bk.PW; p.region(0, -p.b, bk.PW + p.b); p.rightPage = pg.n % 2 === 1; capNo = {};
    var recs = pageRecs(pg), artKeys = pg.t === 'cover' && !pg.photo ? ORDER : pg.t === 'open' ? [pg.city] : [];
    useTheme(pg.city || 'praha');
    return Promise.all(artKeys.map(function (k) { return loadArt(k, hi || pg.t === 'open'); })).then(function () {
      if (hi && artKeys.some(function (k) { return !ARTI[k]; })) throw new Error('art');
      return Promise.all(recs.map(function (r) { return loadImg(r, hi); })); }).then(function (imgs) {
      var map = {}; recs.forEach(function (r, i) { map[r.id] = imgs[i]; });
      if (pg.hero) map.hero = map[pg.hero.id];
      if (pg.t === 'cover') drawCover(p, bk, o, imgs[0], bk.PW);
      else if (pg.t === 'inside') drawInside(p, bk, o, imgs[0]);
      else if (pg.t === 'toc') drawToc(p, bk, o, imgs, pg);
      else if (pg.t === 'open') drawOpen(p, bk, pg);
      else if (pg.t === 'mix') drawMix(p, bk, pg, map);
      else if (pg.t === 'day') drawDay(p, bk, pg, map);
      else if (pg.t === 'wall') drawWall(p, bk, pg, map);
      else if (pg.t === 'lopen') drawLOpen(p, bk, pg, map);
      else if (pg.t === 'lside') drawLSide(p, bk, pg, map);
      else if (pg.t === 'ltext') drawLText(p, bk, pg, map);
      else if (pg.t === 'food') drawFood(p, bk, pg, map);
      else if (pg.t === 'memo') drawMemo(p, bk, pg);
      else if (pg.t === 'end') drawEnd(p, bk, o, imgs);
      imgs.forEach(function (im) { if (im && im.close) im.close(); });
      return p.cv;
    });
  }

  /* ---------- 字型（Google Fonts；沒網路時改用系統字型） ---------- */
  var fontsReady = null;
  var FONT_CSS = 'https://fonts.googleapis.com/css2?family=Noto+Serif+TC:wght@500;600;700;900&family=Noto+Sans+TC:wght@400;500;700;900&family=LXGW+WenKai+TC:wght@700&family=Bodoni+Moda:ital,wght@0,400;0,600;1,600&family=Cormorant+Garamond:ital,wght@0,600;1,600&family=Fraunces:ital,wght@0,600;0,700;0,900;1,700;1,800&family=Josefin+Sans:wght@400;500;700&family=Archivo+Black&family=Barlow+Condensed:ital,wght@0,700;0,900;1,600;1,800&display=swap';
  function ensureFonts(text) {
    if (!fontsReady) {
      fontsReady = new Promise(function (res) {
        if (!document.fonts || !document.fonts.load) return res();
        var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = FONT_CSS;
        l.onload = res; l.onerror = res; document.head.appendChild(l);
        setTimeout(res, 5000);
      });
    }
    return fontsReady.then(function () {
      if (!document.fonts || !document.fonts.load) return;
      var sample = String(text || '').slice(0, 4000), fixed = '奧捷聖誕朝聖之旅桃園出發回到桃園聖誕快樂布拉格溫泉小鎮皮爾森午餐捷克百威庫倫洛夫國王湖貝希特斯加登鹽礦薩爾茲堡哈爾斯塔特維也納旅途美食筆記貼票根的地方目錄旅遊重點見聞照片說明續年月日';
      var latin = 'PrahaWIENČeský KrumlovKarlovy VaryMariánské LázněPLZEŇBudějovický BudvarKÖNIGSSEESalzbergwerk BerchtesgadenSalzburgADVENT IN SALZBURGHallstattTPE→VIEDEPARTUREARRIVALGOURMETSTOPMemoTickets0123456789XIIFrohe Weihnachten · Veselé Vánoce—.';
      var loads = [
        '900 20px "Noto Serif TC"', '700 20px "Noto Serif TC"', '600 20px "Noto Serif TC"', '500 20px "Noto Serif TC"'
      ].map(function (f) { return document.fonts.load(f, sample + fixed); });
      ['400 20px "Noto Sans TC"', '500 20px "Noto Sans TC"', '700 20px "Noto Sans TC"', '900 20px "Noto Sans TC"', '700 20px "LXGW WenKai TC"'].forEach(function (f) { loads.push(document.fonts.load(f, sample + fixed + latin)); });
      ['400 20px "Bodoni Moda"', '600 20px "Bodoni Moda"', 'italic 600 20px "Bodoni Moda"', '600 20px "Cormorant Garamond"', 'italic 600 20px "Cormorant Garamond"', '600 20px "Fraunces"', '700 20px "Fraunces"', '900 20px "Fraunces"', 'italic 700 20px "Fraunces"', 'italic 800 20px "Fraunces"', '400 20px "Josefin Sans"', '500 20px "Josefin Sans"', '700 20px "Josefin Sans"', '400 20px "Archivo Black"', '700 20px "Barlow Condensed"', '900 20px "Barlow Condensed"', 'italic 600 20px "Barlow Condensed"', 'italic 800 20px "Barlow Condensed"'].forEach(function (f) { loads.push(document.fonts.load(f, latin)); });
      return Promise.race([Promise.all(loads).catch(function () {}), new Promise(function (r) { setTimeout(r, 9000); })]);
    });
  }

  /* ---------- 封面／封底圖片存在這台裝置（IndexedDB，不會混進相簿） ---------- */
  var assetDB = null;
  function adb() { if (!assetDB) assetDB = new Promise(function (res, rej) { var r = indexedDB.open('bj-book', 1); r.onupgradeneeded = function () { r.result.createObjectStore('a'); }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); return assetDB; }
  function assetGet(k) { return adb().then(function (d) { return new Promise(function (res) { var q = d.transaction('a').objectStore('a').get(k); q.onsuccess = function () { res(q.result || null); }; q.onerror = function () { res(null); }; }); }).catch(function () { return null; }); }
  function assetPut(k, v) { return adb().then(function (d) { var t = d.transaction('a', 'readwrite'), s2 = t.objectStore('a'); if (v) s2.put(v, k); else s2.delete(k); }).catch(function () {}); }

  /* ---------- 操作介面：設定 → 預覽 → 匯出 PDF / JPG ---------- */
  var DEF_SLOGAN = '走過的每一座聖誕市集，都成了回家後最想念的燈光。';
  var LS_SUB = 'acj-book-sub', LS_SLOGAN = 'acj-book-slogan', LS_SIZE = 'acj-book-size2';

  // 自己的紀錄平常不署名；做書前若還沒填過名字，先問一次
  function askName() {
    var A = window.JournalAPI;
    var sh = A.openSheet('你的名字', '<div class="jr-label" style="margin-top:4px">你的名字 <span class="jr-req">必填</span></div><input class="jr-input" data-k="me" maxlength="12" placeholder="必填">' +
      '<div class="jr-hint">會標示在你拍的照片和寫的見聞上（旅遊書裡的「誰拍／誰說」）</div><div class="jr-actions"><button class="jr-btn gold" data-k="ok" type="button">下一步</button></div>');
    var inp = sh.querySelector('[data-k="me"]');
    inp.addEventListener('input', function () { inp.classList.remove('jr-invalid'); });
    sh.querySelector('[data-k="ok"]').onclick = function () {
      var v = inp.value.trim(); if (!v) { inp.classList.add('jr-invalid'); inp.focus(); A.toast('請填寫必填欄位'); return; }
      A.lsSet('acj-author', v); sh.close(); setTimeout(openSetup, 220);
    };
  }
  var DEF_TITLE = '奧捷聖誕朝聖之旅';
  function bookTitle() { var t = window.JournalAPI.lsGet('acj-book-title', ''); return !t || t === '奧捷・聖誕十日遊記' ? DEF_TITLE : t; }
  function openSetup() {
    var A = window.JournalAPI, all = A.items();
    if (!all.length) { A.toast('還沒有任何紀錄，先拍照或寫見聞吧'); return; }
    var esc = A.esc, hasMine = all.some(function (r) { return r.mine; });
    if (hasMine && !A.lsGet('acj-author', '')) { askName(); return; }
    var names = A.authorsAll();
    var st = { size: SIZES[A.lsGet(LS_SIZE, 'm')] ? A.lsGet(LS_SIZE, 'm') : 'm', pad: true, dedupe: A.lsGet('acj-book-dedupe', '1') !== '0', cover: null, authors: names.slice() };
    var html =
      '<div class="jr-label" style="margin-top:4px">書名</div><input class="jr-input" data-k="title" maxlength="24" value="' + esc(bookTitle()) + '">' +
      '<div class="jr-label">副標題</div><input class="jr-input" data-k="sub" maxlength="30" value="' + esc(A.lsGet(LS_SUB, '維也納・布拉格的聖誕旅行')) + '">' +
      '<div class="jr-label">第一頁標語</div><input class="jr-input" data-k="slogan" maxlength="30" value="' + esc(A.lsGet(LS_SLOGAN, DEF_SLOGAN)) + '"><div class="jr-hint">直書排在第一頁，逗號後會換一行</div>' +
      '<div class="jr-label">收錄誰的紀錄</div><div class="jr-chips" data-k="who"></div>' +
      '<div class="jr-label">封面、第一頁、封底圖片</div><div class="bk-up"><div data-k="upc"></div><div data-k="upi"></div><div data-k="upb"></div></div>' +
      '<div class="jr-hint">自己選圖片（可以不選：封面、封底會用設計好的圖案，第一頁會從相簿挑一張）。</div>' +
      '<div class="jr-label">印刷尺寸</div><div class="jr-chips" data-k="size"></div><div class="jr-hint" data-k="sizehint"></div>' +
      '<div class="jr-label">重複的風景</div><div class="jr-chips"><button class="jr-chip' + (st.dedupe ? ' on' : '') + '" data-k="dedupe" type="button">同一個景只留最好的</button></div>' +
      '<div class="jr-hint">同一個景拍了好幾張時，有主角的都留下，其他風景照不放進書。只影響這本書，相簿裡的照片不會刪除。</div>' +
      '<div class="jr-label">頁數</div><div class="jr-chips"><button class="jr-chip on" data-k="pad" type="button">補齊為 8 的倍數</button></div>' +
      '<div class="jr-hint">不夠的頁數會補上「旅途筆記」和「貼票根」頁，印好後可以親手寫、貼。</div>' +
      '<div class="jr-actions"><button class="jr-btn gold" data-k="go" type="button">✨ 生成旅遊書</button></div>';
    var sheet = A.openSheet('製作旅遊書', html);
    var K = function (k) { return sheet.querySelector('[data-k="' + k + '"]'); };
    function drawWho() {
      K('who').innerHTML = names.map(function (n, i) { var its = all.filter(function (r) { return A.who(r) === n; }), p = its.filter(A.isPhoto).length; return '<button class="jr-chip' + (st.authors.indexOf(n) >= 0 ? ' on' : '') + '" data-n="' + esc(n) + '" type="button" style="--day-color:' + INK[i % INK.length] + '">' + esc(n) + '<small>📷' + p + ' ✍️' + (its.length - p) + '</small></button>'; }).join('');
      Array.prototype.forEach.call(K('who').children, function (b) { b.onclick = function () { var n = b.dataset.n, i = st.authors.indexOf(n); if (i >= 0) st.authors.splice(i, 1); else st.authors.push(n); drawWho(); }; });
    }
    // 封面／封底圖片：自己從手機選，存在這台裝置，下次做書還在
    function slot(key, label) {
      var box = K(key === 'cover' ? 'upc' : key === 'inside' ? 'upi' : 'upb'), blob = st[key + 'Blob'];
      if (st[key + 'Url']) { URL.revokeObjectURL(st[key + 'Url']); st[key + 'Url'] = null; }
      var url = blob ? (st[key + 'Url'] = URL.createObjectURL(blob)) : '';
      box.className = 'bk-slot' + (blob ? ' has' : '');
      box.innerHTML = (blob ? '<img src="' + url + '" alt="">' : '<span class="ph">' + (key === 'cover' ? '📕' : key === 'inside' ? '📖' : '📗') + '</span>') +
        '<b>' + label + '</b><div class="row"><button class="jr-btn" data-a="pick" type="button">' + (blob ? '更換' : '選擇圖片') + '</button>' + (blob ? '<button class="jr-btn ghost" data-a="rm" type="button">移除</button>' : '') + '</div>';
      box.querySelector('[data-a="pick"]').onclick = function () {
        var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
        inp.onchange = function () { var f = inp.files && inp.files[0]; if (!f) return; st[key + 'Blob'] = f; assetPut(key, f); slot(key, label); };
        inp.click();
      };
      var rm = box.querySelector('[data-a="rm"]'); if (rm) rm.onclick = function () { st[key + 'Blob'] = null; assetPut(key, null); slot(key, label); };
    }
    function drawSize() {
      K('size').innerHTML = Object.keys(SIZES).map(function (k) { return '<button class="jr-chip' + (st.size === k ? ' on' : '') + '" data-s="' + k + '" type="button">' + SIZES[k].label + '</button>'; }).join('');
      Array.prototype.forEach.call(K('size').children, function (b) { b.onclick = function () { st.size = b.dataset.s; drawSize(); }; });
      K('sizehint').textContent = SIZES[st.size].land ? '橫式：每一頁放左右兩個雜誌頁，翻開就像一本攤開的雜誌。' : SIZES[st.size].tt ? '直式寫真本：每頁一個雜誌頁，至少 40 頁。' : '文庫本：口袋大小，一般印刷廠都能印。';
    }
    K('pad').onclick = function () { st.pad = !st.pad; K('pad').classList.toggle('on', st.pad); };
    K('dedupe').onclick = function () { st.dedupe = !st.dedupe; K('dedupe').classList.toggle('on', st.dedupe); A.lsSet('acj-book-dedupe', st.dedupe ? '1' : '0'); };
    drawWho(); drawSize(); slot('cover', '封面'); slot('inside', '第一頁'); slot('back', '封底');
    Promise.all([assetGet('cover'), assetGet('inside'), assetGet('back')]).then(function (v) {
      if (v[0]) { st.coverBlob = v[0]; slot('cover', '封面'); } if (v[1]) { st.insideBlob = v[1]; slot('inside', '第一頁'); } if (v[2]) { st.backBlob = v[2]; slot('back', '封底'); }
    });
    K('go').onclick = function () {
      if (!st.authors.length) { A.toast('至少選一位記錄者'); return; }
      var o = { title: K('title').value.trim() || DEF_TITLE, sub: K('sub').value.trim(), authors: names.filter(function (n) { return st.authors.indexOf(n) >= 0; }), allNames: names, coverBlob: st.coverBlob || null, insideBlob: st.insideBlob || null, backBlob: st.backBlob || null, size: st.size, pad: st.pad, dedupe: st.dedupe };
      o.slogan = K('slogan').value.trim() || DEF_SLOGAN; A.lsSet('acj-book-title', o.title); A.lsSet(LS_SUB, o.sub); A.lsSet(LS_SLOGAN, o.slogan); A.lsSet(LS_SIZE, o.size);
      sheet.close(); setTimeout(function () { openViewer(o); }, 220);
    };
  }

  function openViewer(o) {
    var A = window.JournalAPI, size = SIZES[o.size], alive = true, bk = null;
    colorOf = {}; o.allNames.forEach(function (n, i) { colorOf[n] = INK[i % INK.length]; });
    var bx = BLEED / (size.w + 2 * BLEED) * 100, by = BLEED / (size.h + 2 * BLEED) * 100;
    var v = document.createElement('div'); v.className = 'jr-book' + (size.land ? ' land' : ' port');
    v.innerHTML = '<div class="jr-book-bar"><button class="jr-x" data-b="x" type="button" aria-label="關閉">✕</button><b>' + A.esc(o.title) + '</b><label class="bkv-guide"><input type="checkbox" data-b="guide"> 裁切線</label></div>' +
      '<div class="bkv-info"><div data-b="sum"><b>' + A.esc(size.label) + '</b></div><div class="bkv-warn" data-b="warn" style="display:none"></div><div class="bkv-prog" data-b="prog">準備字型與照片…</div></div>' +
      '<div class="bkv-grid" data-b="grid"></div>' +
      '<div class="bkv-actions"><button class="jr-btn gold" data-b="pdf" type="button" disabled>⬇ 印刷用 PDF</button><button class="jr-btn" data-b="zip" type="button" disabled>🗂 每頁 JPG</button></div>';
    document.body.appendChild(v); document.body.classList.add('jr-lock');
    requestAnimationFrame(function () { v.classList.add('show'); });
    var Q = function (k) { return v.querySelector('[data-b="' + k + '"]'); }, urls = [];
    Q('x').onclick = function () { alive = false; v.classList.remove('show'); setTimeout(function () { urls.forEach(URL.revokeObjectURL); v.remove(); A.unlock(); }, 200); };
    Q('guide').onchange = function () { v.classList.toggle('guides', Q('guide').checked); };
    var allText = o.title + o.sub + (o.slogan || '') + o.authors.join('') + A.items().map(function (r) { return (r.text || '') + (r.note || '') + (r.place || ''); }).join('') + DAYS.map(function (d) { return d.short + d.label; }).join('');
    var sel = A.items().filter(function (r) { return A.isPhoto(r) && o.authors.indexOf(A.who(r)) >= 0; });
    var detect = A.detectPeople ? A.detectPeople(sel, function (i, n) { if (alive) Q('prog').textContent = '找出有主角的照片和同景重複… ' + i + ' / ' + n + (n > 100 ? '（第一次比較久，下次只看新照片）' : ''); }).catch(function () { if (alive) Q('prog').textContent = '無法辨識人物（可能沒有網路），照片會以一般大小排版'; }) : Promise.resolve();
    detect.then(function () { o.skip = o.dedupe && A.sceneDups ? A.sceneDups(sel) : {}; return ensureFonts(allText); }).then(function () { return build(o); }).then(function (b) {
      bk = b; if (!alive) return;
      Q('sum').innerHTML = '<b>' + A.esc(size.label) + '</b>・封面＋內頁 ' + bk.interior + ' 頁・300 dpi・四邊含 3 mm 出血';
      var sk = Object.keys(o.skip || {}).length;
      if (sk) { var sb = document.createElement('button'); sb.type = 'button'; sb.className = 'jr-btn'; sb.style.cssText = 'margin-top:8px'; sb.textContent = '同景重複，沒放進書的風景照 ' + sk + ' 張（點我查看）'; Q('sum').appendChild(document.createElement('br')); Q('sum').appendChild(sb); sb.onclick = openSkipped; }
      // 預覽：封面單獨一張，其後依實體頁攤開（直式兩頁一組）
      var grid = Q('grid'), i = 0, row = null;
      (function next() {
        if (!alive) return;
        if (i >= bk.sheets.length) {
          var miss = Object.keys(artMiss);
          if (miss.length) {
            Q('warn').style.display = ''; Q('warn').innerHTML = '有 ' + miss.length + ' 張城市插畫沒有載到，封面或章首會缺圖。請確認網路後再試一次。<br><button class="jr-btn" type="button" style="margin-top:8px">重新載入插畫</button>';
            Q('warn').querySelector('button').onclick = function () { artMiss = {}; Q('x').onclick(); setTimeout(function () { openViewer(o); }, 260); };
          }
          Q('prog').textContent = '預覽完成。下載 PDF 時會以 300 dpi 原圖重新輸出。'; Q('pdf').disabled = false; Q('zip').disabled = false; return; }
        var sh = bk.sheets[i];
        Q('prog').textContent = '排版中… ' + (i + 1) + ' / ' + bk.sheets.length;
        render(bk, sh, o, size.land ? 2.6 : 3.6, false).then(function (cv) {
          cv.toBlob(function (bl) {
            var u = URL.createObjectURL(bl); urls.push(u);
            var cell = document.createElement('figure'); cell.className = 'bkv-page';
            cell.innerHTML = '<div class="bkv-sheet"><img src="' + u + '" alt=""><i style="left:' + bx + '%;right:' + bx + '%;top:' + by + '%;bottom:' + by + '%"></i></div><figcaption>' + (sh.n === 0 ? '封面' : 'P.' + sh.n) + '</figcaption>';
            if (size.land || sh.n === 0) { var solo = document.createElement('div'); solo.className = 'bkv-spread' + (sh.n === 0 ? ' cover' : ''); solo.appendChild(cell); grid.appendChild(solo); }
            else {
              if (sh.n % 2 === 0 || !row) { row = document.createElement('div'); row.className = 'bkv-spread pair'; grid.appendChild(row); if (sh.n === 1) { var blank = document.createElement('figure'); blank.className = 'bkv-page blank'; row.appendChild(blank); } }
              row.appendChild(cell); if (sh.n % 2 === 1) row = null;
            }
            i++; setTimeout(next, 0);
          }, 'image/jpeg', 0.85);
        });
      })();
    }).catch(function () { if (alive) Q('prog').textContent = '排版失敗，請再試一次'; });

    // 沒放進書的同景風景照：點一下可以放回書裡
    function openSkipped() {
      var byId = {}, back = {}; sel.forEach(function (r) { byId[r.id] = r; });
      var ids = Object.keys(o.skip).filter(function (id) { return byId[id]; });
      var sh = A.openSheet('沒放進書的風景照', '<div class="jr-hint">這些照片和書裡的另一張是同一個景。點一下打勾，就會放回書裡；相簿裡的照片都還在。</div><div class="bk-skip"></div><div class="jr-actions"><button class="jr-btn gold" type="button" data-k="redo" disabled>放回書裡並重新排版</button></div>');
      var box = sh.querySelector('.bk-skip'), go = sh.querySelector('[data-k="redo"]');
      ids.forEach(function (id) {
        var b = document.createElement('button'), im = document.createElement('img'); b.type = 'button'; im.src = A.thumbURL(byId[id]); im.alt = ''; im.loading = 'lazy'; b.appendChild(im); box.appendChild(b);
        b.onclick = function () { if (back[id]) delete back[id]; else back[id] = 1; b.classList.toggle('on', !!back[id]); go.disabled = !Object.keys(back).length; };
      });
      go.onclick = function () { Object.keys(back).forEach(function (id) { A.keepInBook(id, true); }); sh.close(); Q('x').onclick(); setTimeout(function () { openViewer(o); }, 300); };
    }

    function hiRes(onPage) {   // 逐頁以 300 dpi 原圖輸出；每頁轉成 Blob，不把整本堆在記憶體
      var pm = 300 / 25.4, k = 0;
      return new Promise(function (res, rej) {
        (function step() {
          if (!alive) return rej(new Error('closed'));
          if (k >= bk.sheets.length) return res();
          render(bk, bk.sheets[k], o, pm, true).then(function (cv) {
            var w = cv.width, h = cv.height;
            cv.toBlob(function (b) {
              cv.width = cv.height = 0;
              if (!b) return rej(new Error('memory'));
              Promise.resolve(onPage(k, b, w, h)).then(function () { k++; setTimeout(step, 0); }, rej);
            }, 'image/jpeg', 0.92);
          }).catch(rej);
        })();
      });
    }
    function twoStep(btn, label, make) {
      var ready = null;
      btn.onclick = function () {
        if (ready) { A.saveFiles([ready], '已開始下載'); return; }
        btn.disabled = true;
        make(function (pct) { btn.textContent = '輸出中 ' + pct + '%'; }).then(function (file) {
          ready = file; btn.disabled = false; btn.textContent = '✅ 儲存' + label + '（' + A.mb(file.size) + '）';
          A.toast(label + '做好了，再按一次儲存');
        }).catch(function (e) { btn.disabled = false; btn.textContent = '⬇ ' + label; if (alive) A.toast(e && e.message === 'art' ? '城市插畫沒有載到，請連上網路再試一次' : '輸出失敗，請關掉其他 App 再試，或用電腦操作'); });
      };
    }
    var stamp = function () { var d = new Date(); return (d.getMonth() + 1) + '' + d.getDate(); };
    twoStep(Q('pdf'), '印刷用 PDF', function (prog) {
      var pdf = pdfWriter((size.w + 2 * BLEED) / 25.4 * 72, (size.h + 2 * BLEED) / 25.4 * 72, { Title: o.title, Author: o.authors.join('、'), Creator: '相約奧捷 旅遊書' });
      return hiRes(function (k, b, w, h) { pdf.page(b, w, h); prog(Math.round((k + 1) / bk.sheets.length * 100)); })
        .then(function () { return new File([pdf.end()], A.safe(o.title) + '_' + A.safe(size.label.split(' ')[0]) + '_印刷用_' + stamp() + '.pdf', { type: 'application/pdf' }); });
    });
    twoStep(Q('zip'), '每頁 JPG', function (prog) {
      var zip = zipWriter();
      return hiRes(function (k, b) {
        return zip.file((k < 10 ? '00' : k < 100 ? '0' : '') + k + (k === 0 ? '_封面' : '') + '.jpg', b).then(function () { prog(Math.round((k + 1) / bk.sheets.length * 100)); });
      }).then(function () { return new File([zip.end()], A.safe(o.title) + '_每頁圖片_' + stamp() + '.zip', { type: 'application/zip' }); });
    });
  }

  /* ---------- 檔案輸出（不需外部程式庫；頁數再多也只存 Blob） ---------- */
  function pdfWriter(W, H, info) {
    var parts = [], pos = 0, off = [], n = 0, kids = [], w2 = W.toFixed(3), h2 = H.toFixed(3);
    function put(x) { var b = typeof x === 'string' ? new TextEncoder().encode(x) : x; parts.push(b); pos += b.size != null ? b.size : b.length; }
    function obj(id, body) { off[id] = pos; put(id + ' 0 obj\n' + body + '\nendobj\n'); }
    function u16(s) { var h = 'FEFF'; for (var i = 0; i < s.length; i++) h += ('000' + s.charCodeAt(i).toString(16)).slice(-4); return '<' + h.toUpperCase() + '>'; }
    put('%PDF-1.4\n%'); put(new Uint8Array([226, 227, 207, 211, 10])); n = 3;   // 1 目錄、2 頁面樹、3 文件資訊
    return {
      page: function (blob, w, h) {
        var im = ++n, ct = ++n, pg = ++n, cmd = 'q ' + w2 + ' 0 0 ' + h2 + ' 0 0 cm /I Do Q';
        off[im] = pos; put(im + ' 0 obj\n<</Type/XObject/Subtype/Image/Width ' + w + '/Height ' + h + '/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ' + blob.size + '>>\nstream\n'); put(blob); put('\nendstream\nendobj\n');
        obj(ct, '<</Length ' + cmd.length + '>>\nstream\n' + cmd + '\nendstream');
        obj(pg, '<</Type/Page/Parent 2 0 R/MediaBox[0 0 ' + w2 + ' ' + h2 + ']/Resources<</XObject<</I ' + im + ' 0 R>>>>/Contents ' + ct + ' 0 R>>');
        kids.push(pg + ' 0 R');
      },
      end: function () {
        obj(1, '<</Type/Catalog/Pages 2 0 R>>'); obj(2, '<</Type/Pages/Count ' + kids.length + '/Kids[' + kids.join(' ') + ']>>');
        obj(3, '<<' + Object.keys(info).map(function (k) { return '/' + k + u16(info[k]); }).join('') + '>>');
        var x = pos, t = 'xref\n0 ' + (n + 1) + '\n0000000000 65535 f \n';
        for (var i = 1; i <= n; i++) t += ('000000000' + off[i]).slice(-10) + ' 00000 n \n';
        put(t + 'trailer\n<</Size ' + (n + 1) + '/Root 1 0 R/Info 3 0 R>>\nstartxref\n' + x + '\n%%EOF\n');
        return new Blob(parts, { type: 'application/pdf' });
      }
    };
  }
  var crcT = null;
  function crc32(u) {
    if (!crcT) { crcT = new Uint32Array(256); for (var i = 0; i < 256; i++) { var c = i; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; crcT[i] = c >>> 0; } }
    var r = 0xFFFFFFFF; for (var j = 0; j < u.length; j++) r = crcT[(r ^ u[j]) & 255] ^ (r >>> 8); return (r ^ 0xFFFFFFFF) >>> 0;
  }
  function zipWriter() {
    var parts = [], cd = [], pos = 0, cdLen = 0, d = new Date();
    var tm = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, dt = (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate();
    function rec(f) { var b = new DataView(new ArrayBuffer(f.reduce(function (a, x) { return a + x[0]; }, 0))), p = 0; f.forEach(function (x) { if (x[0] === 2) b.setUint16(p, x[1], true); else b.setUint32(p, x[1], true); p += x[0]; }); return new Uint8Array(b.buffer); }
    return {
      file: function (name, blob) {
        return blob.arrayBuffer().then(function (ab) {
          var nm = new TextEncoder().encode(name), sz = blob.size, common = [[2, 20], [2, 0x800], [2, 0], [2, tm], [2, dt], [4, crc32(new Uint8Array(ab))], [4, sz], [4, sz], [2, nm.length], [2, 0]];
          var c = rec([[4, 0x02014B50], [2, 20]].concat(common, [[2, 0], [2, 0], [2, 0], [4, 0], [4, pos]]));
          parts.push(rec([[4, 0x04034B50]].concat(common)), nm, blob); pos += 30 + nm.length + sz;
          cd.push(c, nm); cdLen += c.length + nm.length;
        });
      },
      end: function () { var c = cd.length / 2; return new Blob(parts.concat(cd, [rec([[4, 0x06054B50], [2, 0], [2, 0], [2, c], [2, c], [4, cdLen], [4, pos], [2, 0]])]), { type: 'application/zip' }); }
    };
  }

  window.BookMaker = { open: openSetup, _build: build, _render: render, _fonts: ensureFonts, _setColors: function (m) { colorOf = m; }, _pdf: pdfWriter, _zip: zipWriter, SIZES: SIZES };
})();
