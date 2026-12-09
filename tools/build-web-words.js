// Builds the word decks and menu text for the web (Android TV) version from the same sources as the Roku
// game, every word as plain text (no pictures, the WebView draws every script itself):
//   web/data/<lang>.js   one per language: BY.addLang({ lang, native, rtl, cats: [{ id, color, name, words }] })
//   web/data/langs.js    the language list for the picker
//   web/js/ui-text.js    menu text from tools/ui.js
//   web/js/art.js        the white pictures the game tints (as data: URLs, for CSS masks)
// They are .js, not .json: a page opened from file:///android_asset cannot fetch() files or load CSS
// masks from files, but it can load <script> files and data: URLs.
//   node tools/build-web-words.js
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), web = path.join(root, 'web');
const LANGS = ['en', 'fa', 'es', 'fr', 'de', 'pt', 'tr', 'ar', 'hi', 'zh', 'ja', 'ko', 'ru'];
const NATIVE = ['English', 'فارسی', 'Español', 'Français', 'Deutsch', 'Português', 'Türkçe', 'العربية', 'हिन्दी', '中文', '日本語', '한국어', 'Русский'];
const decks = [...require('./words-a'), ...require('./words-b')];
const culture = require('./words-culture');
let extra = {};
try { extra = require('./words-extra'); } catch (e) {}

const head = '// Made by tools/build-web-words.js: do not edit.\n';
fs.mkdirSync(path.join(web, 'data'), { recursive: true });
fs.mkdirSync(path.join(web, 'js'), { recursive: true });
for (const f of fs.readdirSync(path.join(web, 'data'))) if (f.endsWith('.js')) fs.rmSync(path.join(web, 'data', f));
const index = [];
LANGS.forEach((lang, li) => {
  const cats = decks.map(d => {
    const words = d.words.map(w => w[li]);
    for (const w of (extra[lang] && extra[lang][d.id]) || []) if (!words.includes(w)) words.push(w);
    return { id: d.id, color: d.color, name: d.names[li], words };
  });
  const cp = culture.packs[lang];
  cats.push({ id: 'culture', color: culture.color, name: cp[0], words: cp[1] });
  for (const c of cats) for (const w of [c.name, ...c.words]) if (typeof w !== 'string' || !w.trim()) throw new Error(lang + ' ' + c.id + ': empty word');
  const d = { lang, native: NATIVE[li], rtl: lang === 'fa' || lang === 'ar', cats };
  fs.writeFileSync(path.join(web, 'data', lang + '.js'), head + 'BY.addLang(' + JSON.stringify(d) + ');\n');
  index.push({ lang, native: d.native, rtl: d.rtl, n: cats.reduce((s, c) => s + c.words.length, 0) });
});
fs.writeFileSync(path.join(web, 'data', 'langs.js'), head + 'BY.LANGS = ' + JSON.stringify(index) + ';\n');
const { L, T } = require('./ui');
fs.writeFileSync(path.join(web, 'js', 'ui-text.js'), head + 'BY.UI_LANGS = ' + JSON.stringify(L) + ';\nBY.UI = ' + JSON.stringify(T, null, 0).replace(/\],"/g, '],\n"') + ';\n');
// tintable art: white shapes on transparent (Roku tints them with blendColor; the web uses them as masks)
const TINT = ['arrow_l', 'arrow_r', 'check', 'cross', 'disc', 'dot', 'star', 'pill', 'pill_s', 'tile', 'tile_s', 'lang_tile', 'row', 'panel', 'card_band',
  ...fs.readdirSync(path.join(root, 'images')).filter(f => /^ic_.*\.png$/.test(f)).map(f => f.slice(0, -4))];
let art = head + '// White pictures from images/ that the game tints (CSS masks need data: URLs on file://).\nBY.ART = {\n';
// The same picture from art/<name>.svg (the source tools/make-art.js draws images/<name>.png from) when it is
// there: it stays sharp at any size (the 60 px star is shown at 160 px); the PNG otherwise.
for (const n of TINT) {
  const svgFile = path.join(root, 'art', n + '.svg');
  let url;
  if (fs.existsSync(svgFile)) {
    const svg = fs.readFileSync(svgFile, 'utf8').replace(/^<svg /, '<svg preserveAspectRatio="none" ');
    url = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
  } else url = 'data:image/png;base64,' + fs.readFileSync(path.join(root, 'images', n + '.png')).toString('base64');
  art += JSON.stringify(n) + ': "' + url + '",\n';
}
fs.writeFileSync(path.join(web, 'js', 'art.js'), art + '};\n');
for (const x of index) console.log(x.lang, x.n, 'words');
