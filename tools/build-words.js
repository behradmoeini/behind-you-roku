// Builds the word decks the game loads: data/<lang>.json, and for languages Roku cannot draw (hi, zh, ja,
// ko, ru) a picture of every word and deck name under images/w/<lang>/.
//   node tools/build-words.js
const fs = require('fs'), path = require('path');
const { render } = require('./textimg');
const root = path.join(__dirname, '..');
const LANGS = ['en', 'fa', 'es', 'fr', 'de', 'pt', 'tr', 'ar', 'hi', 'zh', 'ja', 'ko', 'ru'];
const NATIVE = ['English', 'فارسی', 'Español', 'Français', 'Deutsch', 'Português', 'Türkçe', 'العربية', 'हिन्दी', '中文', '日本語', '한국어', 'Русский'];
const FONT = { hi: 'bold {px}px "Kohinoor Devanagari"', zh: '600 {px}px "PingFang SC"', ja: 'bold {px}px "Hiragino Sans"', ko: 'bold {px}px "Apple SD Gothic Neo"', ru: 'bold {px}px "Helvetica Neue"' };
const decks = [...require('./words-a'), ...require('./words-b')];
const culture = require('./words-culture');
let extra = {};
try { extra = require('./words-extra'); } catch (e) {}

(async () => {
  const jobs = [];
  const pic = (lang, text, px, name) => {
    const out = path.join(root, 'images', 'w', lang, name + '.png');
    jobs.push({ text, font: FONT[lang].replace('{px}', '').replace('px ', '').trim(), px, out, lang });
    // the font string is rebuilt in textimg from font + px; keep the family/weight here
    jobs[jobs.length - 1].font = FONT[lang].replace('{px}px ', '').replace(/^(\S+) /, '$1 ');
    return { u: 'pkg:/images/w/' + lang + '/' + name + '.png', p: px, job: jobs[jobs.length - 1] };
  };
  const all = {};
  for (let li = 0; li < LANGS.length; li++) {
    const lang = LANGS[li], img = !!FONT[lang];
    if (img) fs.rmSync(path.join(root, 'images', 'w', lang), { recursive: true, force: true });
    const cats = [];
    const word = (t, n) => img ? pic(lang, t, 104, n) : t;
    const name = (t, n) => img ? pic(lang, t, 64, n) : t;
    for (const [ci, d] of decks.entries()) {
      const words = d.words.map(w => w[li]);
      for (const w of (extra[lang] && extra[lang][d.id]) || []) if (!words.includes(w)) words.push(w);
      cats.push({ id: d.id, color: d.color, name: name(d.names[li], 'c' + ci), words: words.map((w, wi) => word(w, ci + '_' + wi)) });
    }
    const cp = culture.packs[lang];
    cats.push({ id: 'culture', color: culture.color, name: name(cp[0], 'cc'), words: cp[1].map((w, wi) => word(w, 'k_' + wi)) });
    all[lang] = { lang, native: img ? pic(lang, NATIVE[li], 56, 'native') : NATIVE[li], rtl: lang === 'fa' || lang === 'ar', img, cats };
  }
  // pictures, then their sizes
  const sizes = await render(jobs.map(j => ({ text: j.text, font: j.font, px: j.px, out: j.out })));
  const byOut = {};
  for (const s of sizes) byOut[s.out] = s;
  const fix = v => {
    if (Array.isArray(v)) return v.map(fix);
    if (v && typeof v === 'object' && v.job) { const s = byOut[v.job.out]; return { u: v.u, p: v.p, w: s.w, h: s.h }; }
    if (v && typeof v === 'object') { const o = {}; for (const k in v) o[k] = fix(v[k]); return o; }
    return v;
  };
  fs.mkdirSync(path.join(root, 'data'), { recursive: true });
  const index = [];
  for (const lang of LANGS) {
    const d = fix(all[lang]);
    fs.writeFileSync(path.join(root, 'data', lang + '.json'), JSON.stringify(d));
    index.push({ lang, native: d.native, rtl: d.rtl, img: d.img, n: d.cats.reduce((s, c) => s + c.words.length, 0) });
  }
  fs.writeFileSync(path.join(root, 'data', 'langs.json'), JSON.stringify(index));
  // menu text for the game
  const { L, T } = require('./ui');
  const q = v => '"' + v.replace(/"/g, '""') + '"';
  let brs = "' Made by tools/build-words.js from tools/ui.js: do not edit.\n' The menu text, one array per key in the order of UiLangs().\nfunction UiLangs() as object\n    return [" + L.map(q).join(', ') + "]\nend function\n\nfunction UiText() as object\n    t = {}\n";
  for (const k in T) {
    // one line per help line: Roku's static analysis warns about very long source lines
    if (k === 'howLines') brs += '    t.howLines = []\n' + T[k].map(r => '    t.howLines.Push([' + r.map(q).join(', ') + '])\n').join('');
    else brs += '    t.' + k + ' = [' + T[k].map(q).join(', ') + ']\n';
  }
  brs += '    return t\nend function\n';
  fs.writeFileSync(path.join(root, 'source', 'Ui.brs'), brs);
  for (const x of index) console.log(x.lang, x.n, 'words');
})().catch(e => { console.error(e); process.exit(1); });
