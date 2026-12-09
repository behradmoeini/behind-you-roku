// Behind You!: a party word-guessing game. Web (Android TV WebView) port of components/GameScene.brs.
//
// One player (the guesser) sits with their back to the TV. A word appears; everyone else makes them guess it:
// by talking, by miming, by answering yes/no questions, with one-word clues, or a mix the cards decide. The
// remote holder presses OK when the guesser gets it, ► to skip, ◄ to undo. A round is a race against the
// clock, one card against the clock, or untimed; teams take turns and the most correct answers win.
//
// The code follows GameScene.brs function by function, with the same screen coordinates (1920x1080). What
// differs on the web: every word is real text (no pictures), right-to-left text is laid out by the browser
// (no Fa.brs), settings live in localStorage, and sound starts with the first key press.
//
// Input contract with the Android wrapper:
//   keys ArrowUp/Down/Left/Right, Enter (= OK); MediaPlayPause (= Roku ▶‖), ContextMenu (= *), MediaRewind
//   (= replay); p / o / r and Escape / Backspace (= Back) for desktop testing.
//   window.tvBack(): the remote's Back button. Returns true when the game used it, false on the first screen
//   (home, or the first-run language picker): the app should then exit.
//   When the page is hidden (WebView.onPause) sounds stop and a round being played pauses, as on Roku.
(function () {
  'use strict';

  var W = 1920, H = 1080;
  var stage = document.getElementById('stage');
  var L = {
    screen: document.getElementById('screen'),
    fx: document.getElementById('fx'),
    overlay: document.getElementById('overlay'),
    bg: document.getElementById('bg')
  };
  var ART = BY.ART || {};
  var m = {};

  // ---------------------------------------------------------------------------------------------------------
  // the stage: 1920x1080, scaled to fit, centred, letterboxed

  function fit() {
    var ww = window.innerWidth, wh = window.innerHeight;
    var k = Math.min(ww / W, wh / H);
    stage.style.transform = 'translate(' + ((ww - W * k) / 2) + 'px,' + ((wh - H * k) / 2) + 'px) scale(' + k + ')';
  }
  window.addEventListener('resize', fit);
  fit();

  // ---------------------------------------------------------------------------------------------------------
  // small helpers

  var store = (function () {
    try { var t = '__by'; window.localStorage.setItem(t, '1'); window.localStorage.removeItem(t); return window.localStorage; } catch (e) { return null; }
  })();
  var mem = {};
  function RegGet(key, def) {
    var v = null;
    if (store) { try { v = store.getItem('behind.' + key); } catch (e) { v = null; } } else if (key in mem) v = mem[key];
    return v === null || v === undefined ? def : v;
  }
  function RegSet(key, value) {
    if (store) { try { store.setItem('behind.' + key, value); } catch (e) {} } else mem[key] = value;
  }

  // Rnd(n): 1..n, as BrightScript
  function Rnd(n) { return Math.floor(Math.random() * n) + 1; }

  // sounds: made on the first key press (autoplay policy), a few players each so quick repeats overlap
  var SOUNDS = ['correct', 'skip', 'tick', 'beep', 'go', 'buzzer', 'move', 'select', 'fanfare'];
  var snd = null;
  function UnlockSound() {
    if (snd) return;
    snd = {};
    SOUNDS.forEach(function (name) {
      var pool = [];
      for (var i = 0; i < 3; i++) {
        var a = new Audio('sounds/' + name + '.wav');
        a.preload = 'auto';
        pool.push(a);
      }
      snd[name] = { pool: pool, i: 0 };
    });
  }
  function Play(name) {
    if (!m.soundOn || !snd || !snd[name] || document.hidden) return;
    var s = snd[name], a = s.pool[s.i];
    s.i = (s.i + 1) % s.pool.length;
    try {
      a.currentTime = 0;
      var p = a.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
  }
  function StopSounds() {
    if (!snd) return;
    for (var k in snd) snd[k].pool.forEach(function (a) { try { a.pause(); a.currentTime = 0; } catch (e) {} });
  }

  function Rtl() { return m.uiLang === 'fa' || m.uiLang === 'ar'; }

  // menu text in the menu language
  function Tx(key) { return BY.UI[key][m.uiIdx]; }
  function TeamName(n) { return Tx('team') + ' ' + Num(n); }
  function Words(n) { return Num(n) + ' ' + Tx('words'); }
  function TxN(key, n) { return BY.UI[key][m.uiIdx].replace('{n}', Num(n)); }

  // Persian digits in the Persian menus (as on Roku; Arabic keeps 0-9)
  function Num(n) {
    var s = String(n);
    if (m.uiLang !== 'fa') return s;
    return s.replace(/[0-9]/g, function (c) { return String.fromCharCode(0x06F0 + c.charCodeAt(0) - 48); });
  }

  // ---------------------------------------------------------------------------------------------------------
  // nodes: absolutely placed divs; translation, scale, rotation and opacity are the Roku node fields

  function Node(parent, tag, cls) {
    var n = document.createElement(tag || 'div');
    n.className = 'n' + (cls ? ' ' + cls : '');
    parent.appendChild(n);
    return n;
  }
  function SetT(n, x, y) { n.style.translate = x + 'px ' + y + 'px'; n._t = [x, y]; }
  function SetScale(n, sx, sy) { n.style.scale = sx + ' ' + (sy === undefined ? sx : sy); }
  function SetCenter(n, cx, cy) { n.style.transformOrigin = cx + 'px ' + cy + 'px'; }
  function SetOp(n, o) { n.style.opacity = o; }
  function SetH(n, h) { n.style.height = h + 'px'; return n; }

  function Group(parent, x, y) {
    var g = Node(parent, 'div', 'g');
    SetT(g, x || 0, y || 0);
    return g;
  }

  function Clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }

  function ClearScreen() {
    StopClock();
    StopLater();
    m.anims.forEach(function (a) { try { a.cancel(); } catch (e) {} });
    m.anims = [];
    Clear(L.screen);
    Clear(L.overlay);
    Clear(L.fx);
    m.items = [];
    m.sel = 0;
  }

  // a picture from images/; white pictures are tinted with `color` (Roku blendColor) through a CSS mask
  // The plain rounded shapes (white rounded rectangles in images/) are drawn as CSS boxes with the same corner
  // radius: a capsule stays a capsule at any width, where a stretched picture would flatten its ends.
  var SHAPE = { pill: 'h', pill_s: 'h', tile: 36, tile_s: 28, lang_tile: 30, row: 30, panel: 48 };
  function Pic(parent, name, x, y, w, h, color, opacity) {
    var p;
    if (SHAPE[name]) {
      p = Node(parent, 'div');
      p.style.backgroundColor = color || '#FFFFFF';
      p.style.borderRadius = (SHAPE[name] === 'h' ? Math.min(w, h) / 2 : SHAPE[name]) + 'px';
    } else if (ART[name]) {
      p = Node(parent, 'div', 'tint');
      var u = 'url("' + ART[name] + '")';
      p.style.webkitMaskImage = u;
      p.style.maskImage = u;
      p.style.backgroundColor = color || '#FFFFFF';
    } else {
      p = Node(parent, 'img');
      p.src = 'images/' + name;
      p.alt = '';
      p.draggable = false;
    }
    p._pic = true;
    SetT(p, x, y);
    p.style.width = w + 'px';
    p.style.height = h + 'px';
    if (opacity !== undefined && opacity !== 1) SetOp(p, opacity);
    return p;
  }

  function Rect(parent, x, y, w, h, color, opacity) {
    var r = Node(parent, 'div');
    SetT(r, x, y);
    r.style.width = w + 'px';
    r.style.height = h + 'px';
    r.style.backgroundColor = color;
    if (opacity !== undefined) SetOp(r, opacity);
    return r;
  }

  // a one-line label; align "left" | "center" | "right"; w = 0 sizes it to the text
  function Lbl(parent, text, x, y, w, size, color, align, bold) {
    // the box stays left-to-right so left / right alignment means the same in every language; the text
    // inside takes its own direction (so "تیم ۱" reads right to left)
    var l = Node(parent, 'div', 'lbl' + (w > 0 ? '' : ' auto'));
    l._s = document.createElement('span');
    l._s.dir = 'auto';
    l.appendChild(l._s);
    l._s.textContent = text;
    l.style.fontSize = size + 'px';
    l.style.color = color || '#FFFFFF';
    if (bold === false) l.style.fontWeight = '400';
    SetT(l, x, y);
    if (w > 0) {
      l.style.width = w + 'px';
      align = align || 'center';
      l.style.justifyContent = align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center';
    }
    l.style.height = Math.floor(size * 1.6) + 'px';
    return l;
  }
  function Width(n) { return n.offsetWidth; }

  // wrapped text in the menu language, centred
  function LblWrap(parent, text, x, y, w, size, color, bold) {
    var l = Node(parent, 'div', 'wrap');
    l.dir = 'auto';
    l.textContent = text;
    SetT(l, x, y);
    l.style.width = w + 'px';
    l.style.fontSize = size + 'px';
    l.style.lineHeight = '1.45';
    l.style.color = color || '#FFFFFF';
    l.style.fontWeight = bold ? '700' : '400';
    return l;
  }

  // a word or name from the deck, centred on (cx, cy), at most maxW wide: the font shrinks to fit, and a
  // word still too long goes on two lines
  function WordNode(parent, v, cx, cy, maxW, size, color, lang) {
    var l = Node(parent, 'div', 'word');
    var lg = lang || (m.data ? m.data.lang : 'en');
    l.lang = lg;
    var rtl = lg === 'fa' || lg === 'ar';
    l.dir = rtl ? 'rtl' : 'ltr';
    l.style.color = color || '#FFFFFF';
    l.textContent = v;
    var sz = size, w;
    while (true) {
      l.style.fontSize = sz + 'px';
      w = l.offsetWidth;
      if (w <= maxW || sz <= Math.floor(size * 0.55)) break;
      sz = Math.floor(sz * 0.88);
    }
    if (w > maxW) {
      // still too long: two lines
      l.className = 'n word two';
      l.style.width = maxW + 'px';
      SetT(l, cx - maxW / 2, cy - l.offsetHeight / 2);
    } else {
      SetT(l, cx - w / 2, cy - l.offsetHeight / 2);
    }
    return l;
  }

  function Ink(n, color) {
    if (!n) return;
    if (n._pic) n.style.backgroundColor = color; else n.style.color = color;
  }

  // ---------------------------------------------------------------------------------------------------------
  // animation: Roku Animation + interpolators as Web Animations on translate / scale / rotate / opacity
  // (all composited, nothing drawn per frame); at the end the field keeps its last value, as on Roku

  var EASE = { linear: 'linear', outCubic: 'cubic-bezier(0.33, 1, 0.68, 1)', inCubic: 'cubic-bezier(0.32, 0, 0.67, 0)', inOutQuad: 'cubic-bezier(0.45, 0, 0.55, 1)' };
  var PROP = { translation: 'translate', scale: 'scale', opacity: 'opacity', rotation: 'rotate' };
  function FieldCss(field, v) {
    if (field === 'translation') return v[0] + 'px ' + v[1] + 'px';
    if (field === 'scale') return v[0] + ' ' + v[1];
    if (field === 'rotation') return (-v) + 'rad'; // Roku turns counter-clockwise for positive angles
    return String(v);
  }
  function SetField(n, field, v) {
    if (field === 'translation') SetT(n, v[0], v[1]);
    else n.style[PROP[field]] = FieldCss(field, v);
  }

  function Anim(node, field, values, dur, ease, wait0, loop) {
    if (!node.animate) { SetField(node, field, values[values.length - 1]); return null; }
    var prop = PROP[field];
    var frames = values.map(function (v) { var f = {}; f[prop] = FieldCss(field, v); return f; });
    var a = node.animate(frames, {
      duration: dur * 1000, easing: EASE[ease || 'outCubic'], delay: (wait0 || 0) * 1000,
      iterations: loop ? Infinity : 1, fill: 'forwards'
    });
    m.anims.push(a);
    if (!loop) {
      a.onfinish = function () {
        SetField(node, field, values[values.length - 1]);
        a.cancel();
        var i = m.anims.indexOf(a);
        if (i >= 0) m.anims.splice(i, 1);
      };
    }
    return a;
  }

  function Pop(node, cx, cy, dur) {
    SetCenter(node, cx, cy);
    Anim(node, 'scale', [[0.6, 0.6], [1.08, 1.08], [1.0, 1.0]], dur || 0.35, 'linear');
  }

  // one pending action at a time, as the Roku `later` timer
  function Delay(sec, action) {
    StopLater();
    m.laterAction = action;
    m.later = setTimeout(OnLater, sec * 1000);
  }
  function StopLater() { if (m.later) clearTimeout(m.later); m.later = null; }
  function OnLater() {
    m.later = null;
    var a = m.laterAction;
    m.laterAction = '';
    if (a === 'next') NextCard(true);
    if (a === 'count') CountStep();
    if (a === 'result') ShowResult();
  }

  function StartClock() { StopClock(); m.clock = setInterval(OnClock, 100); }
  function StopClock() { if (m.clock) clearInterval(m.clock); m.clock = null; }

  function Confetti(n) {
    var colors = ['#FF5C7A', '#3FA9FF', '#3DDC84', '#FFC83D', '#B57BFF', '#FF9F45', '#5BE7E0'];
    for (var i = 0; i < n; i++) {
      var x = Rnd(1900);
      var round = Rnd(2) !== 1;
      // confetti_r.png / confetti_c.png are a rounded bar and a dot: drawn as CSS shapes (cheaper to move)
      var p = Node(L.fx, 'div', 'conf');
      p.style.backgroundColor = colors[Rnd(colors.length) - 1];
      if (round) { p.style.width = '22px'; p.style.height = '22px'; p.style.borderRadius = '50%'; }
      else { p.style.width = '18px'; p.style.height = '36px'; p.style.borderRadius = '5px'; }
      SetT(p, x, -60);
      SetCenter(p, 9, 18);
      var d = 2.2 + Rnd(150) / 100.0;
      var drift = Rnd(300) - 150;
      Anim(p, 'translation', [[x, -60 - Rnd(400)], [x + drift / 2, 500], [x + drift, 1120]], d, 'linear', Rnd(60) / 100.0);
      Anim(p, 'rotation', [0.0, 6.28 * (Rnd(3) - 2 + 0.5)], d, 'linear');
    }
  }

  // ---------------------------------------------------------------------------------------------------------
  // focusable items: a list of {g, bg, lbl, ic, val, act} the arrows move through

  function AddPill(x, y, w, icon, text, act, value) {
    var g = Group(L.screen, x, y);
    SetCenter(g, w / 2, 48);
    var it = { g: g, act: act, w: w, kind: 'pill', row: false };
    it.bg = Pic(g, 'pill', 0, 0, w, 96);
    var textX = 0;
    var isRtl = Rtl();
    if (icon) {
      var ix = isRtl ? w - 98 : 34;
      it.ic = Pic(g, 'ic_' + icon, ix, 16, 64, 64);
      textX = 60;
    }
    if (value === undefined || value === null) {
      it.lbl = Lbl(g, text, textX, 0, w - textX * 2, 40, '#FFFFFF', 'center');
      SetH(it.lbl, 96);
      // a long name on a short button ("Play again"): centre it in the room beside the icon instead of
      // running it into the icon
      if (icon && it.lbl._s.offsetWidth > w - 2 * 110) {
        SetT(it.lbl, isRtl ? 24 : 110, 0);
        it.lbl.style.width = (w - 134) + 'px';
      }
    } else if (isRtl) {
      it.lbl = Lbl(g, text, w - 400, 0, 290, 38, '#FFFFFF', 'right');
      SetH(it.lbl, 96);
      it.val = WordNode(g, value.text, 150, 48, 220, 38, '#FFFFFF', value.lang);
    } else {
      it.lbl = Lbl(g, text, 110, 0, 0, 38);
      SetH(it.lbl, 96);
      it.val = WordNode(g, value.text, w - 150, 48, 220, 38, '#FFFFFF', value.lang);
    }
    m.items.push(it);
    return it;
  }

  function FocusPill(it, on) {
    if (on) {
      it.bg.style.backgroundColor = '#FFD23F';
      SetOp(it.bg, 1);
      Ink(it.lbl, '#1A0B33');
      Ink(it.ic, '#1A0B33');
      Ink(it.val, '#1A0B33');
      SetScale(it.g, 1.06);
    } else {
      it.bg.style.backgroundColor = '#FFFFFF';
      SetOp(it.bg, 0.13);
      Ink(it.lbl, '#FFFFFF');
      Ink(it.ic, '#FFFFFF');
      Ink(it.val, '#E9DDFF');
      SetScale(it.g, 1);
    }
  }

  function FocusTile(it, on) {
    if (on) {
      SetOp(it.bg, 1);
      SetScale(it.g, 1.1);
      SetOp(it.g, 1);
    } else {
      SetOp(it.bg, 0.42);
      SetScale(it.g, 1);
      SetOp(it.g, 0.8);
    }
  }

  function ShowFocus() {
    for (var i = 0; i < m.items.length; i++) {
      var it = m.items[i];
      if (it.kind === 'tile') FocusTile(it, i === m.sel); else FocusPill(it, i === m.sel);
    }
    if (m.phase === 'mode') ShowModeDesc();
  }

  // ---------------------------------------------------------------------------------------------------------
  // language

  // the deck files load on demand (a <script> each: a page from file:// cannot fetch())
  function LoadLang(lang, done) {
    if (BY.DATA[lang]) { done(); return; }
    m.busy = true;
    var s = document.createElement('script');
    s.src = 'data/' + lang + '.js';
    s.onload = function () { m.busy = false; done(); };
    s.onerror = function () { m.busy = false; if (lang !== 'en') LoadLang('en', function () { SetLang('en'); done(); }); };
    document.head.appendChild(s);
  }

  function SetLang(lang) {
    m.lang = lang;
    RegSet('lang', lang);
    m.data = BY.DATA[lang];
    m.uiLang = 'en';
    m.uiIdx = 0;
    var ui = BY.UI_LANGS;
    for (var i = 0; i < ui.length; i++) {
      if (ui[i] === lang) { m.uiLang = lang; m.uiIdx = i; }
    }
    document.documentElement.lang = m.uiLang;
    m.seen = {};
    RegGet('seen_' + lang, '').split(',').forEach(function (k) { if (k) m.seen[k] = true; });
  }

  function ShowLangPicker(first) {
    ClearScreen();
    m.phase = 'lang';
    m.langFirst = first;
    L.bg.src = 'images/bg.jpg';
    Pic(L.screen, 'ic_globe', 910, 70, 100, 100, '#FFD23F');
    Lbl(L.screen, 'Language · زبان · Idioma · Langue · Sprache · Dil · اللغة', 0, 190, 1920, 44, '#FFFFFF');
    var langs = BY.LANGS, n = langs.length;
    var colors = ['#F0803C', '#E8455B', '#3C8CE7', '#2BB673', '#9B59D0', '#F4B731', '#1FB5B0', '#5B6CF0', '#EF6AA8', '#00A3E0', '#D9534F', '#7A4DD8', '#C8963E'];
    for (var i = 0; i < n; i++) {
      var row = Math.floor(i / 5), col = i % 5, inRow = 5;
      if (row === Math.floor((n - 1) / 5)) inRow = n - row * 5;
      var x0 = (1920 - (inRow * 330 + (inRow - 1) * 30)) / 2;
      var g = Group(L.screen, x0 + col * 360, 320 + row * 170);
      SetCenter(g, 165, 60);
      var it = { g: g, kind: 'tile', act: 'lang', lang: langs[i].lang };
      it.bg = Pic(g, 'lang_tile', 0, 0, 330, 120, colors[i]);
      WordNode(g, langs[i].native, 165, 60, 300, 50, '#FFFFFF', langs[i].lang);
      m.items.push(it);
      if (langs[i].lang === m.lang) m.sel = i;
    }
    ShowFocus();
  }

  // ---------------------------------------------------------------------------------------------------------
  // home

  function ShowHome() {
    ClearScreen();
    m.phase = 'home';
    L.bg.src = 'images/bg.jpg';
    var tg = Group(L.screen, 440, 14);
    Pic(tg, 'title_' + m.uiLang + '.png', 0, 0, 1040, 320);
    SetCenter(tg, 520, 160);
    Anim(tg, 'scale', [[1.0, 1.0], [1.035, 1.035], [1.0, 1.0]], 3.2, 'inOutQuad', 0, true);
    LblWrap(L.screen, Tx('tagline'), 360, 336, 1200, 34, '#E9DDFF');
    var y = 440;
    AddPill(640, y, 640, 'play', Tx('play'), 'play');
    AddPill(640, y + 112, 640, 'teams', Tx('teams'), 'teams');
    AddPill(640, y + 224, 640, 'help', Tx('howTo'), 'help');
    AddPill(640, y + 336, 640, 'globe', Tx('language'), 'lang', { text: m.data.native, lang: m.data.lang });
    AddPill(640, y + 448, 640, 'sound_on', Tx('sounds'), 'sound', { text: m.soundOn ? Tx('on') : Tx('off'), lang: m.uiLang });
    if (m.homeSel !== null && m.homeSel !== undefined) m.sel = m.homeSel;
    ShowFocus();
  }

  function HomeOk() {
    var it = m.items[m.sel];
    m.homeSel = m.sel;
    Play('select');
    if (it.act === 'play') {
      m.isTeam = false;
      ShowMode();
    } else if (it.act === 'teams') {
      m.isTeam = true;
      ShowMode();
    } else if (it.act === 'help') {
      ShowHelp();
    } else if (it.act === 'lang') {
      ShowLangPicker(false);
    } else if (it.act === 'sound') {
      m.soundOn = !m.soundOn;
      RegSet('sound', m.soundOn ? '1' : '0');
      if (!m.soundOn) StopSounds();
      Play('select');
      ShowHome();
    }
  }

  // ---------------------------------------------------------------------------------------------------------
  // how to play

  function ShowHelp() {
    ClearScreen();
    m.phase = 'help';
    Pic(L.screen, 'panel', 260, 150, 1400, 760, '#1A0B33', 0.72);
    Lbl(L.screen, Tx('howTo'), 0, 70, 1920, 60, '#FFD23F');
    var lines = BY.UI.howLines;
    for (var i = 0; i < lines.length; i++) {
      var y = 210 + i * 136;
      Pic(L.screen, 'disc', 330, y + 12, 76, 76, m.teamColors[i % 4]);
      SetH(Lbl(L.screen, Num(i + 1), 330, y + 12, 76, 40, '#1A0B33'), 76);
      var l = LblWrap(L.screen, lines[i][m.uiIdx], 440, y + 10, 1160, 36, '#FFFFFF');
      l.style.textAlign = Rtl() ? 'right' : 'left';
    }
    AddPill(760, 940, 400, '', Tx('back'), 'back');
    ShowFocus();
  }

  // ---------------------------------------------------------------------------------------------------------
  // clue style

  function ShowMode() {
    ClearScreen();
    m.phase = 'mode';
    Lbl(L.screen, Tx('chooseMode'), 0, 90, 1920, 64, '#FFFFFF');
    if (m.isTeam) Lbl(L.screen, Tx('teams'), 0, 170, 1920, 34, '#FFD23F');
    var x0 = (1920 - (5 * 320 + 4 * 40)) / 2;
    for (var i = 0; i < m.modes.length; i++) {
      var md = m.modes[i];
      var g = Group(L.screen, x0 + i * 360, 270);
      SetCenter(g, 160, 190);
      var it = { g: g, kind: 'tile', act: 'mode', idx: i };
      it.bg = Pic(g, 'tile', 0, 0, 320, 380, md.color);
      Pic(g, 'ic_' + md.id, 80, 50, 160, 160);
      LblWrap(g, Tx('m_' + md.id), 20, 262, 280, 42, '#FFFFFF', true);
      m.items.push(it);
    }
    m.modeDesc = Group(L.screen, 0, 0);
    m.sel = m.modeSel;
    ShowFocus();
  }

  function ShowModeDesc() {
    Clear(m.modeDesc);
    var md = m.modes[m.sel];
    LblWrap(m.modeDesc, Tx('m_' + md.id + '_d'), 310, 730, 1300, 40, '#FFFFFF', false);
  }

  // ---------------------------------------------------------------------------------------------------------
  // deck

  function ShowDeck() {
    ClearScreen();
    m.phase = 'deck';
    Lbl(L.screen, Tx('chooseCat'), 0, 80, 1920, 64, '#FFFFFF');
    var cats = m.data.cats;
    var n = cats.length + 1;
    for (var i = 0; i < n; i++) {
      var row = Math.floor(i / 5), col = i % 5, inRow = 5;
      if (row === Math.floor((n - 1) / 5)) inRow = n - row * 5;
      var x0 = (1920 - (inRow * 300 + (inRow - 1) * 36)) / 2;
      var g = Group(L.screen, x0 + col * 336, 230 + row * 200);
      SetCenter(g, 150, 75);
      var it = { g: g, kind: 'tile', act: 'deck', idx: i - 1 };
      if (i === 0) {
        it.bg = Pic(g, 'tile_s', 0, 0, 300, 150, '#FFD23F');
        Lbl(g, Tx('everything'), 0, 40, 300, 42, '#1A0B33');
        var total = 0;
        cats.forEach(function (c) { total += c.words.length; });
        Lbl(g, Words(total), 0, 100, 300, 26, '#5A3D00', 'center', false);
      } else {
        var c = cats[i - 1];
        it.bg = Pic(g, 'tile_s', 0, 0, 300, 150, c.color);
        WordNode(g, c.name, 150, 62, 270, 40);
        SetOp(Lbl(g, Words(c.words.length), 0, 100, 300, 26, '#FFFFFF', 'center', false), 0.8);
      }
      m.items.push(it);
    }
    m.sel = m.deckSel;
    if (m.sel >= m.items.length) m.sel = 0;
    ShowFocus();
  }

  // ---------------------------------------------------------------------------------------------------------
  // timer, teams and rounds

  function ShowSetup() {
    ClearScreen();
    m.phase = 'setup';
    var md = m.modes[m.modeSel];
    Pic(L.screen, 'ic_' + md.id, 900, 60, 120, 120, md.color);
    Lbl(L.screen, Tx('m_' + md.id), 0, 190, 1920, 52, '#FFFFFF');
    if (m.deckSel === 0) {
      Lbl(L.screen, Tx('everything'), 0, 260, 1920, 34, '#FFD23F');
    } else {
      WordNode(L.screen, m.data.cats[m.deckSel - 1].name, 960, 285, 800, 34, '#FFD23F');
    }
    var y = 360;
    AddRow(y, Tx('timer'), 'timer');
    if (m.isTeam) {
      AddRow(y + 120, Tx('howMany'), 'teams');
      AddRow(y + 240, Tx('rounds'), 'rounds');
      y = y + 240;
    }
    AddPill(660, y + 170, 600, 'play', Tx('start'), 'start');
    m.sel = m.items.length - 1;
    ShowFocus();
  }

  function AddRow(y, label, act) {
    var g = Group(L.screen, 410, y);
    SetCenter(g, 550, 48);
    var it = { g: g, act: act, w: 1100, kind: 'pill', row: true };
    it.bg = Pic(g, 'row', 0, 0, 1100, 96);
    if (Rtl()) it.lbl = Lbl(g, label, 640, 0, 420, 36, '#FFFFFF', 'right');
    else it.lbl = Lbl(g, label, 40, 0, 420, 36, '#FFFFFF', 'left');
    SetH(it.lbl, 96);
    it.ic = Pic(g, 'arrow_l', 470, 28, 28, 40);
    it.val = Lbl(g, '', 510, 0, 540, 34, '#FFFFFF', 'center');
    SetH(it.val, 96);
    it.arrowR = Pic(g, 'arrow_r', 1050, 28, 28, 40);
    if (Rtl()) {
      SetT(it.ic, 40, 28);
      SetT(it.val, 80, 0);
      SetT(it.arrowR, 620, 28);
    }
    m.items.push(it);
    RowValue(it);
  }

  function RowValue(it) {
    if (it.act === 'timer') {
      var o = m.timerOpts[m.timerSel];
      if (o.k === 'race') it.val._s.textContent = TxN('raceFmt', o.n);
      if (o.k === 'one') it.val._s.textContent = TxN('oneFmt', o.n);
      if (o.k === 'none') it.val._s.textContent = Tx('noTimer');
    } else if (it.act === 'teams') {
      it.val._s.textContent = Num(m.teamCount);
    } else if (it.act === 'rounds') {
      it.val._s.textContent = Num(m.roundCount);
    }
  }

  function RowChange(d) {
    var it = m.items[m.sel];
    if (!it.row) return;
    if (it.act === 'timer') {
      m.timerSel = (m.timerSel + d + m.timerOpts.length) % m.timerOpts.length;
      RegSet('timer', String(m.timerSel));
    } else if (it.act === 'teams') {
      m.teamCount = m.teamCount + d;
      if (m.teamCount < 2) m.teamCount = 4;
      if (m.teamCount > 4) m.teamCount = 2;
      RegSet('teams', String(m.teamCount));
    } else if (it.act === 'rounds') {
      m.roundCount = m.roundCount + d;
      if (m.roundCount < 1) m.roundCount = 10;
      if (m.roundCount > 10) m.roundCount = 1;
      RegSet('rounds', String(m.roundCount));
    }
    Play('move');
    RowValue(it);
    SetCenter(it.val, 270, 48);
    Anim(it.val, 'scale', [[0.85, 0.85], [1.0, 1.0]], 0.18);
  }

  // ---------------------------------------------------------------------------------------------------------
  // a game: a bag of words, then turns

  function StartGame() {
    m.timer = m.timerOpts[m.timerSel];
    m.mode = m.modes[m.modeSel].id;
    m.turn = 0;
    if (m.isTeam) {
      m.scores = [];
      for (var i = 1; i <= m.teamCount; i++) m.scores.push(0);
      m.totalTurns = m.teamCount * m.roundCount;
    }
    FillBag();
    ShowReady();
  }

  function InDeck(ci) { return m.deckSel === 0 || m.deckSel - 1 === ci; }

  function FillBag() {
    m.bag = [];
    var cats = m.data.cats, ci, wi;
    for (var pass = 1; pass <= 2; pass++) {
      for (ci = 0; ci < cats.length; ci++) {
        if (!InDeck(ci)) continue;
        for (wi = 0; wi < cats[ci].words.length; wi++) {
          if (!m.seen[ci + '.' + wi]) m.bag.push({ c: ci, w: wi });
        }
      }
      if (m.bag.length > 0) break;
      // every word of this deck has been played: start it over
      for (ci = 0; ci < cats.length; ci++) {
        if (!InDeck(ci)) continue;
        for (wi = 0; wi < cats[ci].words.length; wi++) delete m.seen[ci + '.' + wi];
      }
    }
    // shuffle
    for (var i = m.bag.length - 1; i >= 1; i--) {
      var j = Rnd(i + 1) - 1;
      var t = m.bag[i];
      m.bag[i] = m.bag[j];
      m.bag[j] = t;
    }
  }

  function SaveSeen() {
    RegSet('seen_' + m.lang, Object.keys(m.seen).join(','));
  }

  function CurTeam() { return m.turn % m.teamCount; }

  function ShowReady() {
    ClearScreen();
    m.phase = 'ready';
    if (m.isTeam) {
      var t = CurTeam();
      Lbl(L.screen, Tx('upNext'), 0, 70, 1920, 38, '#E9DDFF');
      // the chip and its name pop together, about the chip's centre
      var cg = Group(L.screen, 0, 0);
      Pic(cg, 'pill', 660, 130, 600, 110, m.teamColors[t]);
      SetH(Lbl(cg, TeamName(t + 1), 660, 130, 600, 64, '#1A0B33'), 110);
      Pop(cg, 960, 185);
    }
    var ill = Group(L.screen, 0, 0);
    Pic(ill, 'disc', 600, 290, 300, 300, '#FFFFFF', 0.1);
    Pic(ill, 'ic_tv', 650, 340, 200, 200, '#FFFFFF');
    Pic(ill, 'disc', 1020, 290, 300, 300, '#FFD23F', 0.18);
    Pic(ill, 'ic_person', 1070, 340, 200, 200, '#FFD23F');
    Pic(ill, 'arrow_l', 925, 410, 40, 56, '#FFD23F');
    Lbl(L.screen, Tx('turnBack'), 0, 640, 1920, 52, '#FFD23F');
    Lbl(L.screen, Tx('holdRemote'), 0, 720, 1920, 36, '#E9DDFF', 'center', false);
    var it = AddPill(660, 850, 600, 'play', Tx('pressOk'), 'go');
    ShowFocus();
    SetCenter(it.g, 300, 48);
    Anim(it.g, 'scale', [[1.06, 1.06], [1.12, 1.12], [1.06, 1.06]], 1.2, 'inOutQuad', 0, true);
  }

  function StartCountdown() {
    ClearScreen();
    m.phase = 'count';
    m.countN = 3;
    CountStep();
  }

  function CountStep() {
    Clear(L.screen);
    var g;
    if (m.countN === 0) {
      g = Group(L.screen, 0, 0);
      Lbl(g, Tx('go'), 0, 380, 1920, 220, '#3DDC84');
      SetCenter(g, 960, 540);
      Anim(g, 'scale', [[0.4, 0.4], [1.15, 1.15], [1.0, 1.0]], 0.4, 'linear');
      Play('go');
      m.countN = -1;
      Delay(0.6, 'count');
      return;
    }
    if (m.countN < 0) {
      StartRound();
      return;
    }
    g = Group(L.screen, 0, 0);
    var colors = ['', '#FF5C7A', '#FFC83D', '#3FA9FF'];
    Pic(g, 'disc', 760, 340, 400, 400, colors[m.countN], 0.2);
    SetH(Lbl(g, Num(m.countN), 0, 340, 1920, 260, colors[m.countN]), 400);
    SetCenter(g, 960, 540);
    Anim(g, 'scale', [[1.6, 1.6], [1.0, 1.0], [0.9, 0.9]], 0.8, 'linear');
    Anim(g, 'opacity', [0.0, 1.0, 1.0, 0.0], 0.8, 'linear');
    Play('beep');
    m.countN = m.countN - 1;
    Delay(0.8, 'count');
  }

  // ---------------------------------------------------------------------------------------------------------
  // a round

  function StartRound() {
    ClearScreen();
    m.phase = 'play';
    m.results = [];
    m.correct = 0;
    m.lastSec = -1;
    m.timed = m.timer.k !== 'none';
    m.roundLen = m.timer.n;
    m.elapsed = 0.0;
    m.mark = performance.now();
    // the timer ring
    m.dots = [];
    var cx = 960, cy = 140, r = 98;
    if (m.timed) {
      Pic(L.screen, 'ring_glow.png', cx - 130, cy - 130, 260, 260, '#FFFFFF', 0.6);
      for (var i = 0; i < 60; i++) {
        var a = i / 60.0 * 6.2831853;
        var d = Pic(L.screen, 'dot', cx + r * Math.sin(a) - 9, cy - r * Math.cos(a) - 9, 18, 18, '#3DDC84');
        d._c = '#3DDC84';
        d._o = 1;
        m.dots.push(d);
      }
      m.secLbl = Lbl(L.screen, '', cx - 90, cy - 50, 180, 72, '#FFFFFF');
      SetH(m.secLbl, 100);
    }
    // score
    var sg = Group(L.screen, 70, 70);
    Pic(sg, 'pill_s', 0, 0, 300, 120, '#3DDC84', 0.18);
    Pic(sg, 'check', 24, 24, 72, 72, '#3DDC84');
    m.scoreLbl = Lbl(sg, Num(0), 110, 0, 170, 72, '#FFFFFF', 'left');
    SetH(m.scoreLbl, 120);
    m.scoreG = sg;
    SetCenter(sg, 150, 60);
    if (m.isTeam) {
      var t = CurTeam();
      Pic(L.screen, 'pill_s', 1550, 82, 300, 96, m.teamColors[t]);
      SetH(Lbl(L.screen, TeamName(t + 1), 1550, 82, 300, 44, '#1A0B33'), 96);
    }
    // the card
    m.cardG = Group(L.screen, 320, 300);
    SetCenter(m.cardG, 640, 300);
    // the hints
    var hints = [['OK', Tx('correct')], ['►', Tx('skip')], ['◄', Tx('undo')]];
    if (m.mode === 'q20') hints.push(['▲', Tx('question')]);
    var hg = Group(L.screen, 0, 0);
    var x = 0, isRtl = Rtl();
    if (isRtl) hints.reverse();
    hints.forEach(function (h) {
      var l, kx;
      if (isRtl) {
        // label, then its key on the right: read from the right, key first
        l = Lbl(hg, h[1], x, 0, 0, 32, '#E9DDFF', 'left', false);
        SetH(l, 56);
        kx = x + Width(l) + 16;
        Pic(hg, 'pill_s', kx, 0, 92, 56, '#FFFFFF', 0.16);
        SetH(Lbl(hg, h[0], kx, 0, 92, 30, '#FFFFFF'), 56).classList.add('key');
        x = kx + 92 + 56;
      } else {
        Pic(hg, 'pill_s', x, 0, 92, 56, '#FFFFFF', 0.16);
        SetH(Lbl(hg, h[0], x, 0, 92, 30, '#FFFFFF'), 56).classList.add('key');
        l = Lbl(hg, h[1], x + 108, 0, 0, 32, '#E9DDFF', 'left', false);
        SetH(l, 56);
        x = x + 108 + Width(l) + 56;
      }
    });
    SetT(hg, (1920 - (x - 56)) / 2, 975);
    NextCard(false);
    if (m.timed) UpdateRing(m.roundLen);
    StartClock();
    // the TV went to another app while the countdown ran: hold the round at once
    if (document.hidden) PauseGame();
  }

  function NextCard(animate) {
    m.cardBusy = false;
    if (m.bag.length === 0) FillBag();
    m.cur = m.bag.pop();
    m.seen[m.cur.c + '.' + m.cur.w] = true;
    m.q = 0;
    m.style = '';
    if (m.mode === 'wild') {
      var styles = ['talk', 'mime', 'sounds', 'draw', 'slow', 'one', 'talk', 'mime'];
      m.style = styles[Rnd(styles.length) - 1];
    }
    DrawCard();
    if (animate) {
      Anim(m.cardG, 'translation', [[320, 360], [320, 300]], 0.28);
      Anim(m.cardG, 'opacity', [0.0, 1.0], 0.2);
    } else {
      SetOp(m.cardG, 1);
      SetT(m.cardG, 320, 300);
      Pop(m.cardG, 640, 300, 0.4);
    }
  }

  function DrawCard() {
    var g = m.cardG;
    Clear(g);
    var cat = m.data.cats[m.cur.c];
    Pic(g, 'card.png', -40, -30, 1360, 700);
    Pic(g, 'card_band', 0, 0, 1280, 120, cat.color);
    Pic(g, 'band_sheen.png', 0, 0, 1280, 120);
    WordNode(g, cat.name, 640, 60, 1000, 44, '#FFFFFF');
    WordNode(g, cat.words[m.cur.w], 640, 330, 1160, 120, '#1A0B33');
    m.subG = Group(g, 0, 0);
    DrawSub();
  }

  // the line under the word: how to give clues (wild mix) or the question count (20 questions)
  function DrawSub() {
    var s = m.subG;
    Clear(s);
    var c;
    if (m.style) {
      var names = { talk: 'm_talk', mime: 'm_mime', sounds: 'w_sounds', draw: 'w_draw', slow: 'w_slow', one: 'm_one' };
      var colors = { talk: '#3C8CE7', mime: '#E8455B', sounds: '#F0803C', draw: '#2BB673', slow: '#1FB5B0', one: '#E9A21F' };
      c = colors[m.style];
      var pill = Pic(s, 'pill', 0, 482, 10, 84, c);
      var ic = Pic(s, 'ic_' + m.style, 0, 494, 60, 60);
      var l = Lbl(s, Tx(names[m.style]), 0, 0, 0, 38, '#FFFFFF');
      var w = Width(l) + 150;
      var x0 = 640 - w / 2;
      SetT(pill, x0, 482);
      pill.style.width = w + 'px';
      pill.style.borderRadius = '42px';
      if (Rtl()) {
        SetT(ic, x0 + w - 86, 494);
        SetT(l, x0 + 46, 482);
      } else {
        SetT(ic, x0 + 26, 494);
        SetT(l, x0 + 104, 482);
      }
      SetH(l, 84);
      SetCenter(s, 640, 524);
      SetScale(s, 0.5);
      Anim(s, 'scale', [[0.5, 0.5], [1.1, 1.1], [1.0, 1.0]], 0.35, 'linear', 0.12);
    } else if (m.mode === 'q20') {
      c = '#2BB673';
      if (m.q >= 15) c = '#E9A21F';
      if (m.q >= 20) c = '#E8455B';
      Pic(s, 'pill', 440, 482, 400, 84, c);
      SetH(Lbl(s, Tx('question') + '  ' + Num(m.q) + ' / ' + Num(20), 440, 482, 400, 40, '#FFFFFF'), 84);
    }
  }

  function OnCorrect() {
    if (m.cardBusy) return;
    Play('correct');
    m.results.push({ c: m.cur.c, w: m.cur.w, ok: true });
    m.correct = m.correct + 1;
    m.scoreLbl._s.textContent = Num(m.correct);
    Anim(m.scoreG, 'scale', [[1.0, 1.0], [1.25, 1.25], [1.0, 1.0]], 0.3, 'linear');
    var plus = Lbl(L.screen, '+1', 1480, 300, 200, 90, '#3DDC84');
    Anim(plus, 'translation', [[1480, 330], [1480, 230]], 0.6);
    Anim(plus, 'opacity', [1.0, 1.0, 0.0], 0.6, 'linear');
    if (m.timer.k === 'one') {
      EndRound();
      return;
    }
    Anim(m.cardG, 'translation', [[320, 300], [320, 200]], 0.2, 'inCubic');
    Anim(m.cardG, 'opacity', [1.0, 0.0], 0.2, 'linear');
    m.cardBusy = true;
    Delay(0.2, 'next');
  }

  function OnSkip() {
    if (m.cardBusy) return;
    Play('skip');
    m.results.push({ c: m.cur.c, w: m.cur.w, ok: false });
    if (m.timer.k === 'one') {
      EndRound();
      return;
    }
    Anim(m.cardG, 'translation', [[320, 300], [-500, 330]], 0.22, 'inCubic');
    Anim(m.cardG, 'opacity', [1.0, 0.0], 0.22, 'linear');
    m.cardBusy = true;
    Delay(0.22, 'next');
  }

  function OnUndo() {
    if (m.cardBusy || m.results.length === 0) return;
    var last = m.results.pop();
    if (last.ok) {
      m.correct = m.correct - 1;
      m.scoreLbl._s.textContent = Num(m.correct);
    }
    m.bag.push(m.cur);
    m.cur = { c: last.c, w: last.w };
    Play('move');
    DrawCard();
    Anim(m.cardG, 'translation', [[-300, 300], [320, 300]], 0.25);
    SetOp(m.cardG, 1);
  }

  function OnQuestion() {
    m.q = m.q + 1;
    Play('move');
    DrawSub();
  }

  function Elapsed() { return m.elapsed + (performance.now() - m.mark) / 1000.0; }

  function OnClock() {
    if (m.phase !== 'play' || !m.timed) return;
    var left = m.roundLen - Elapsed();
    if (left <= 0) {
      UpdateRing(0);
      TimeUp();
      return;
    }
    UpdateRing(left);
  }

  function UpdateRing(left) {
    var frac = left / m.roundLen;
    var lit = Math.floor(frac * 60 + 0.999);
    var c = '#3DDC84';
    if (frac < 0.5) c = '#FFC83D';
    if (frac < 0.2 || left <= 10) c = '#FF5C7A';
    for (var i = 0; i < 60; i++) {
      var d = m.dots[i], dc = i < lit ? c : '#FFFFFF', o = i < lit ? 1 : 0.14;
      if (d._c !== dc) { d.style.backgroundColor = dc; d._c = dc; }
      if (d._o !== o) { SetOp(d, o); d._o = o; }
    }
    var sec = Math.floor(left + 0.999);
    if (sec !== m.lastSec) {
      m.lastSec = sec;
      m.secLbl._s.textContent = Num(sec);
      if (sec <= 5 && sec > 0) {
        Play('tick');
        m.secLbl.style.color = '#FF5C7A';
        SetCenter(m.secLbl, 90, 50);
        Anim(m.secLbl, 'scale', [[1.4, 1.4], [1.0, 1.0]], 0.3);
      }
    }
  }

  function TimeUp() {
    StopClock();
    m.phase = 'timesup';
    Play('buzzer');
    if (m.timer.k === 'one') m.results.push({ c: m.cur.c, w: m.cur.w, ok: false });
    Rect(L.overlay, 0, 0, 1920, 1080, '#0C0620', 0.6);
    var g = Group(L.overlay, 0, 0);
    Pic(g, 'pill', 510, 440, 900, 200, '#FF5C7A');
    SetH(Lbl(g, Tx('timeUp'), 510, 440, 900, 90, '#FFFFFF'), 200);
    SetCenter(g, 960, 540);
    Anim(g, 'scale', [[0.3, 0.3], [1.1, 1.1], [1.0, 1.0]], 0.4, 'linear');
    Anim(g, 'rotation', [0.0, -0.06, 0.05, -0.03, 0.0], 0.6, 'linear', 0.4);
    Delay(1.8, 'result');
  }

  function EndRound() {
    StopClock();
    m.phase = 'timesup';
    Delay(0.7, 'result');
  }

  function PauseGame() {
    m.phase = 'paused';
    if (m.timed) m.elapsed = Elapsed();
    Rect(L.overlay, 0, 0, 1920, 1080, '#0C0620', 0.82);
    Lbl(L.overlay, Tx('paused'), 0, 300, 1920, 80, '#FFD23F');
    m.pauseItems = [];
    m.pauseSel = 0;
    var keys = ['resume', 'endRound', 'menu'];
    for (var i = 0; i < 3; i++) {
      var g = Group(L.overlay, 660, 450 + i * 120);
      SetCenter(g, 300, 48);
      var it = { g: g, kind: 'pill', bg: Pic(g, 'pill', 0, 0, 600, 96) };
      it.lbl = Lbl(g, Tx(keys[i]), 0, 0, 600, 40);
      SetH(it.lbl, 96);
      it.act = keys[i];
      m.pauseItems.push(it);
    }
    PauseFocus();
  }

  function PauseFocus() {
    for (var i = 0; i < m.pauseItems.length; i++) FocusPill(m.pauseItems[i], i === m.pauseSel);
  }

  function ResumeGame() {
    Clear(L.overlay);
    m.phase = 'play';
    m.mark = performance.now();
  }

  // ---------------------------------------------------------------------------------------------------------
  // after a round

  function ShowResult() {
    SaveSeen();
    if (m.isTeam) m.scores[CurTeam()] = m.scores[CurTeam()] + m.correct;
    ClearScreen();
    m.phase = 'result';
    Lbl(L.screen, Tx('turnAround'), 0, 50, 1920, 52, '#FFD23F');
    var r, i;
    if (m.timer.k === 'one' && m.results.length > 0) {
      r = m.results[0];
      if (r.ok) {
        Play('fanfare');
        Lbl(L.screen, Tx('gotOne'), 0, 150, 1920, 110, '#3DDC84');
        Confetti(60);
      } else {
        Lbl(L.screen, Tx('notThis'), 0, 150, 1920, 90, '#FF8FA3');
      }
      var card = Group(L.screen, 460, 340);
      Pic(card, 'card.png', -20, -15, 1040, 420);
      var c = m.data.cats[r.c];
      Pic(card, 'card_band', 20, 15, 960, 90, c.color);
      WordNode(card, c.name, 500, 60, 800, 36);
      WordNode(card, c.words[r.w], 500, 250, 880, 96, '#1A0B33');
      Pop(card, 500, 200);
    } else {
      var big = Group(L.screen, 0, 0);
      SetH(Lbl(big, Num(m.correct), 0, 120, 1920, 150, '#FFFFFF'), 200);
      Lbl(big, Tx('youGot'), 0, 290, 1920, 40, '#3DDC84');
      SetCenter(big, 960, 220);
      Anim(big, 'scale', [[0.5, 0.5], [1.08, 1.08], [1.0, 1.0]], 0.45, 'linear');
      if (m.correct > 0) Play('fanfare');
      // the words of the round
      var shown = Math.min(m.results.length, 15);
      for (i = 0; i < shown; i++) {
        r = m.results[i];
        var col = i % 3, row = Math.floor(i / 3);
        if (Rtl()) col = 2 - col;
        var item = Group(L.screen, 190 + col * 520, 390 + row * 92);
        Pic(item, 'pill_s', 0, 0, 500, 76, '#FFFFFF', 0.08);
        if (r.ok) {
          Pic(item, 'check', 16, 12, 52, 52, '#3DDC84');
          WordNode(item, m.data.cats[r.c].words[r.w], 280, 38, 400, 40, '#FFFFFF');
        } else {
          Pic(item, 'cross', 16, 12, 52, 52, '#FF5C7A');
          WordNode(item, m.data.cats[r.c].words[r.w], 280, 38, 400, 40, '#9C8CC0');
        }
        SetOp(item, 0);
        Anim(item, 'opacity', [0.0, 1.0], 0.25, 'linear', 0.3 + i * 0.05);
      }
    }
    // team scores
    if (m.isTeam) ScoreStrip(860);
    // buttons
    if (m.isTeam) {
      m.turn = m.turn + 1;
      if (m.turn >= m.totalTurns) ButtonPair('teams', Tx('next'), 'final');
      else ButtonPair('play', Tx('next'), 'nextTurn');
    } else {
      ButtonPair('play', Tx('playAgain'), 'again');
    }
    ShowFocus();
  }

  // the main button and Menu side by side; the main one comes first in reading order (on the right in RTL)
  function ButtonPair(icon, text, act) {
    if (Rtl()) {
      AddPill(560, 960, 380, '', Tx('menu'), 'menu');
      AddPill(980, 960, 380, icon, text, act);
      m.sel = 1;
    } else {
      AddPill(560, 960, 380, icon, text, act);
      AddPill(980, 960, 380, '', Tx('menu'), 'menu');
      m.sel = 0;
    }
  }

  function ScoreStrip(y) {
    var n = m.teamCount, w = 300;
    var x0 = (1920 - (n * w + (n - 1) * 30)) / 2;
    for (var i = 0; i < n; i++) {
      var g = Group(L.screen, x0 + i * (w + 30), y);
      Pic(g, 'pill_s', 0, 0, w, 72, m.teamColors[i]);
      // name and score as two labels
      if (Rtl()) {
        SetH(Lbl(g, TeamName(i + 1), 110, 0, 170, 34, '#1A0B33', 'right'), 72);
        SetH(Lbl(g, Num(m.scores[i]), 20, 0, 80, 38, '#1A0B33', 'left'), 72);
      } else {
        SetH(Lbl(g, TeamName(i + 1), 20, 0, 170, 34, '#1A0B33', 'left'), 72);
        SetH(Lbl(g, Num(m.scores[i]), 200, 0, 80, 38, '#1A0B33', 'right'), 72);
      }
    }
  }

  function ResultOk() {
    var act = m.items[m.sel].act;
    Play('select');
    if (act === 'menu') ShowHome();
    else if (act === 'final') ShowFinal();
    else if (act === 'nextTurn') MaybeAd('ready');
    else if (act === 'again') MaybeAd('ready');
  }

  function ShowFinal() {
    ClearScreen();
    m.phase = 'final';
    Play('fanfare');
    var best = 0, i;
    for (i = 0; i < m.teamCount; i++) if (m.scores[i] > m.scores[best]) best = i;
    var ties = 0;
    for (i = 0; i < m.teamCount; i++) if (m.scores[i] === m.scores[best]) ties = ties + 1;
    var star = Pic(L.screen, 'star', 880, 60, 160, 160, '#FFD23F');
    Pop(star, 80, 80, 0.5);
    if (ties > 1) Lbl(L.screen, Tx('tie'), 0, 240, 1920, 100, '#FFFFFF');
    else Lbl(L.screen, Tx('team') + ' ' + Num(best + 1) + ' ' + Tx('winner'), 0, 240, 1920, 100, m.teamColors[best]);
    // bars
    var top = 1;
    m.scores.forEach(function (s) { if (s > top) top = s; });
    for (i = 0; i < m.teamCount; i++) {
      var y = 420 + i * 110;
      var bw = 80 + 920 * m.scores[i] / top;
      var bar;
      if (Rtl()) {
        SetH(Lbl(L.screen, TeamName(i + 1), 1360, y, 300, 40, '#FFFFFF', 'right'), 80);
        Pic(L.screen, 'pill_s', 360, y, 1000, 80, '#FFFFFF', 0.1);
        bar = Pic(L.screen, 'pill_s', 1360 - bw, y, bw, 80, m.teamColors[i]);
        SetCenter(bar, bw, 40);
        SetH(Lbl(L.screen, Num(m.scores[i]), 180, y, 160, 48, '#FFFFFF', 'right'), 80);
      } else {
        SetH(Lbl(L.screen, TeamName(i + 1), 260, y, 300, 40, '#FFFFFF', 'left'), 80);
        Pic(L.screen, 'pill_s', 560, y, 1000, 80, '#FFFFFF', 0.1);
        bar = Pic(L.screen, 'pill_s', 560, y, bw, 80, m.teamColors[i]);
        SetCenter(bar, 0, 40);
        SetH(Lbl(L.screen, Num(m.scores[i]), 1580, y, 160, 48, '#FFFFFF', 'left'), 80);
      }
      SetScale(bar, 0.05, 1);
      Anim(bar, 'scale', [[0.05, 1.0], [1.0, 1.0]], 0.9, 'outCubic', 0.2 + i * 0.15);
    }
    ButtonPair('play', Tx('playAgain'), 'again');
    ShowFocus();
    Confetti(110);
  }

  function FinalOk() {
    var act = m.items[m.sel].act;
    Play('select');
    if (act === 'menu') ShowHome();
    else MaybeAd('restart');
  }

  // No ads (owner, 2026-12-09): the Roku game's ad break is switched off; this only goes on.
  function MaybeAd(nextStep) {
    if (nextStep === 'restart') StartGame(); else ShowReady();
  }

  // ---------------------------------------------------------------------------------------------------------
  // keys

  function MoveSel(key) {
    var n = m.items.length;
    if (n === 0) return false;
    var old = m.sel, cols = 1;
    if (m.phase === 'lang' || m.phase === 'deck' || m.phase === 'mode') cols = 5;
    if (m.phase === 'result' || m.phase === 'final') cols = 2;
    var horiz = cols > 1;
    // left always moves left on screen, in every language (2026-12-08, owner)
    if (key === 'left' && horiz && m.sel % cols > 0) m.sel = m.sel - 1;
    if (key === 'right' && horiz && m.sel % cols < cols - 1 && m.sel + 1 < n) m.sel = m.sel + 1;
    if (key === 'up') m.sel = horiz ? m.sel - cols : m.sel - 1;
    if (key === 'down') {
      m.sel = horiz ? m.sel + cols : m.sel + 1;
      if (horiz && m.sel >= n && Math.floor(old / cols) < Math.floor((n - 1) / cols)) m.sel = n - 1;
    }
    if (m.sel < 0) m.sel = old;
    if (m.sel >= n) m.sel = old;
    if (m.sel !== old) {
      Play('move');
      ShowFocus();
    }
    return true;
  }

  // the Roku onKeyEvent; returns false when the key is not used (Back on the first screen: leave the app)
  function onKeyEvent(key) {
    var p = m.phase;
    if (m.busy || !p) return true;
    if (p === 'play') {
      if (key === 'OK') OnCorrect();
      if (key === 'right') OnSkip();
      if (key === 'left') OnUndo();
      if (key === 'up' && m.mode === 'q20') OnQuestion();
      if (key === 'back' || key === 'play') PauseGame();
      return true;
    }
    if (p === 'paused') {
      if (key === 'up' && m.pauseSel > 0) m.pauseSel = m.pauseSel - 1;
      if (key === 'down' && m.pauseSel < 2) m.pauseSel = m.pauseSel + 1;
      if (key === 'up' || key === 'down') {
        Play('move');
        PauseFocus();
      }
      if (key === 'back' || key === 'play' || (key === 'OK' && m.pauseSel === 0)) {
        ResumeGame();
      } else if (key === 'OK' && m.pauseSel === 1) {
        Clear(L.overlay);
        ShowResult();
      } else if (key === 'OK' && m.pauseSel === 2) {
        SaveSeen();
        ShowHome();
      }
      return true;
    }
    if (p === 'count' || p === 'timesup') return true;
    if (key === 'back') {
      if (p === 'home') return false;
      if (p === 'lang' && m.langFirst) return false;
      Play('move');
      if (p === 'deck') ShowMode();
      else if (p === 'setup') ShowDeck();
      else if (p === 'ready' && !m.isTeam) ShowSetup();
      else if (p === 'lang' && !BY.DATA[m.lang]) return false;
      else ShowHome();
      return true;
    }
    if (p === 'setup' && (key === 'left' || key === 'right')) {
      if (m.items[m.sel].row) {
        RowChange(key === 'left' ? -1 : 1);
        return true;
      }
    }
    if (key === 'OK') {
      if (p === 'lang') {
        Play('select');
        var lang = m.items[m.sel].lang;
        LoadLang(lang, function () {
          SetLang(lang);
          m.homeSel = null;
          ShowHome();
        });
      } else if (p === 'home') {
        HomeOk();
      } else if (p === 'help') {
        ShowHome();
      } else if (p === 'mode') {
        Play('select');
        m.modeSel = m.sel;
        ShowDeck();
      } else if (p === 'deck') {
        Play('select');
        m.deckSel = m.sel;
        ShowSetup();
      } else if (p === 'setup') {
        if (m.items[m.sel].act === 'start') {
          Play('select');
          StartGame();
        } else {
          RowChange(1);
        }
      } else if (p === 'ready') {
        Play('select');
        StartCountdown();
      } else if (p === 'result') {
        ResultOk();
      } else if (p === 'final') {
        FinalOk();
      }
      return true;
    }
    if (key === 'up' || key === 'down' || key === 'left' || key === 'right') return MoveSel(key);
    return true;
  }

  var KEYS = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    Up: 'up', Down: 'down', Left: 'left', Right: 'right',
    Enter: 'OK', NumpadEnter: 'OK', Select: 'OK',
    Escape: 'back', Backspace: 'back', GoBack: 'back', BrowserBack: 'back',
    MediaPlayPause: 'play', MediaPlay: 'play', MediaPause: 'play', p: 'play', P: 'play',
    ContextMenu: 'options', o: 'options', O: 'options',
    MediaRewind: 'replay', r: 'replay', R: 'replay'
  };
  var ARROWS = { up: 1, down: 1, left: 1, right: 1 };

  document.addEventListener('keydown', function (e) {
    var key = KEYS[e.key] || (e.keyCode === 13 || e.keyCode === 23 ? 'OK' : null);
    if (!key) return;
    e.preventDefault();
    e.stopPropagation();
    UnlockSound();
    // a held key repeats only for moving through menus, never for OK, Back or the keys of a round
    if (e.repeat && (!ARROWS[key] || m.phase === 'play' || m.phase === 'paused')) return;
    onKeyEvent(key);
  }, true);
  document.addEventListener('keyup', function (e) { if (KEYS[e.key]) e.preventDefault(); }, true);

  // the remote's Back button, called by the Android wrapper: true = handled, false = leave the app
  // read-only peek for tools/test-web.js
  BY.phase = function () { return m.phase; };

  window.tvBack = function () {
    try { return onKeyEvent('back') !== false; } catch (e) { return true; }
  };

  // the app went to the background (WebView.onPause): silence, and hold a round being played
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) return;
    StopSounds();
    if (m.phase === 'play') PauseGame();
  });

  // no mouse or touch on a TV: nothing selects, drags or scrolls
  ['contextmenu', 'selectstart', 'dragstart', 'wheel'].forEach(function (ev) {
    document.addEventListener(ev, function (e) { e.preventDefault(); }, { passive: false });
  });

  // ---------------------------------------------------------------------------------------------------------
  // start

  function Init() {
    m.anims = [];
    m.items = [];
    m.sel = 0;
    m.soundOn = RegGet('sound', '1') === '1';
    m.timerOpts = [{ k: 'race', n: 60 }, { k: 'race', n: 90 }, { k: 'race', n: 120 }, { k: 'one', n: 30 }, { k: 'one', n: 45 }, { k: 'one', n: 60 }, { k: 'none', n: 0 }];
    m.timerSel = parseInt(RegGet('timer', '0'), 10) || 0;
    if (m.timerSel < 0 || m.timerSel >= m.timerOpts.length) m.timerSel = 0;
    m.teamCount = parseInt(RegGet('teams', '2'), 10) || 2;
    if (m.teamCount < 2 || m.teamCount > 4) m.teamCount = 2;
    m.roundCount = parseInt(RegGet('rounds', '3'), 10) || 3;
    if (m.roundCount < 1 || m.roundCount > 10) m.roundCount = 3;
    m.modes = [
      { id: 'talk', color: '#3C8CE7' }, { id: 'mime', color: '#E8455B' }, { id: 'q20', color: '#2BB673' },
      { id: 'one', color: '#E9A21F' }, { id: 'wild', color: '#9B59D0' }
    ];
    m.teamColors = ['#FF5C7A', '#3FA9FF', '#3DDC84', '#FFC83D'];
    m.modeSel = 0;
    m.deckSel = 0;
    var lang = RegGet('lang', '');
    var known = BY.LANGS.some(function (x) { return x.lang === lang; });
    if (!known) {
      m.lang = 'en';
      m.uiLang = 'en';
      m.uiIdx = 0;
      ShowLangPicker(true);
    } else {
      LoadLang(lang, function () {
        SetLang(lang);
        ShowHome();
      });
    }
  }

  // wait for the game font (measured text needs it), but never more than a moment
  var started = false;
  function Start() { if (!started) { started = true; Init(); } }
  try {
    Promise.all([document.fonts.load('700 40px Vaz'), document.fonts.load('400 40px Vaz')]).then(Start, Start);
  } catch (e) { Start(); }
  setTimeout(Start, 1500);
})();
