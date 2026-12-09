// Plays the web build end to end in headless Chrome with the keyboard, as a TV remote would, and saves
// screenshots to store/web-shots/. Fails on any console error, page error or failed request.
//   tools/build-web.sh && node tools/test-web.js
const fs = require('fs'), path = require('path');
const puppeteer = require(path.join(process.env.HOME, 'Documents/projects/UBB/node_modules/convert-svg-core/node_modules/puppeteer-core'));
const root = path.join(__dirname, '..');
const www = path.join(root, 'android/app/src/main/assets/www/index.html');
const shots = path.join(root, 'store/web-shots');
fs.mkdirSync(shots, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const errors = [];
let page;
const phase = () => page.evaluate(() => BY.phase());
async function key(k, n = 1) { for (let i = 0; i < n; i++) { await page.keyboard.press(k); await sleep(120); } }
async function shot(name) { await sleep(700); await page.screenshot({ path: path.join(shots, name + '.png') }); console.log('  shot', name); }
async function expect(p, wait = 0) {
  const t0 = Date.now();
  while (true) {
    const cur = await phase();
    if (cur === p) return;
    if (Date.now() - t0 > wait) throw new Error('expected phase ' + p + ', got ' + cur);
    await sleep(200);
  }
}
async function back() { return page.evaluate(() => window.tvBack()); }
const word = () => page.evaluate(() => { const w = document.querySelectorAll('#screen .word'); return w.length > 1 ? w[1].textContent : null; });
const wordFits = () => page.evaluate(() => [...document.querySelectorAll('#screen .word')].every(w => w.offsetWidth <= 1160 + 1));

// from home: pick a mode and deck, set up, start, count down
async function startRound(modeIdx, deckIdx) {
  await expect('mode'); await key('ArrowLeft', 4); await key('ArrowRight', modeIdx); await key('Enter');
  await expect('deck'); await key('ArrowUp', 2); await key('ArrowLeft', 4); await key('ArrowRight', deckIdx); await key('Enter');
  await expect('setup');
}
async function goPlay() {
  await expect('ready'); await key('Enter');
  await expect('count'); await expect('play', 4000);
}
async function pickLang(target) {
  // from home: Language pill (4th), then the tile of `target`
  await expect('home'); await key('ArrowUp', 4); await key('ArrowDown', 3); await key('Enter'); await expect('lang');
  const idx = await page.evaluate(t => BY.LANGS.findIndex(x => x.lang === t), target);
  await key('ArrowUp', 3);
  for (let i = 0; i < 4; i++) await key('ArrowLeft');
  await key('ArrowDown', Math.floor(idx / 5)); await key('ArrowRight', idx % 5);
  await key('Enter'); await expect('home', 2000);
}

(async () => {
  const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-sandbox', '--autoplay-policy=user-gesture-required'] });
  page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', r => errors.push('requestfailed: ' + r.url()));
  await page.goto('file://' + www);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await sleep(800);

  console.log('first run: language picker');
  await expect('lang', 2000);
  if (await back() !== false) throw new Error('tvBack on the first-run picker should be false');
  await shot('01-language-picker');
  await key('Enter'); await expect('home', 2000);
  await shot('02-home-en');
  if (await back() !== false) throw new Error('tvBack on home should be false');

  console.log('English: team battle, 2 teams x 1 round, 60 s race, talk, Animals');
  await key('ArrowDown'); await key('Enter');
  await startRound(0, 1);
  await shot('03-setup-en');
  await key('ArrowUp'); await key('ArrowLeft', 2);   // rounds 3 -> 1
  const rounds = await page.evaluate(() => localStorage.getItem('behind.rounds'));
  if (rounds !== '1') throw new Error('rounds ' + rounds);
  await key('ArrowDown'); await key('Enter');
  await goPlay();
  await shot('04-play-en');
  const w1 = await word();
  await key('Enter'); await sleep(600);    // correct
  const w2 = await word();
  await key('ArrowRight'); await sleep(600); // skip
  const w3 = await word();
  await key('ArrowLeft'); await sleep(600); // undo the skip: the skipped word comes back
  const back1 = await word();
  console.log('  words', w1, '| after OK', w2, '| after skip', w3, '| after undo', back1);
  if (back1 !== w2 || w3 === w2) throw new Error('undo did not bring the skipped word back');
  await key('Enter'); await sleep(400);
  const score = await page.evaluate(() => document.querySelector('#screen .g .lbl').textContent);
  if (score !== '2') throw new Error('score ' + score);
  console.log('  waiting for the 60 s timer');
  await expect('timesup', 62000);
  await shot('05-times-up-en');
  await expect('result', 3000);
  await shot('06-result-en');
  await key('Enter'); await goPlay();
  // pause and the hidden page: the app going to the background pauses the round
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await expect('paused');
  await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
  await expect('paused');
  await shot('07-paused-en');
  if (await back() !== true) throw new Error('tvBack in pause');
  await expect('play');
  await key('p'); await expect('paused');
  await key('ArrowDown'); await key('Enter');     // End round
  await expect('result');
  await key('Enter'); await expect('final');
  await shot('08-final-en');
  await key('ArrowRight'); await key('Enter'); await expect('home');

  console.log('Persian: play, wild mix, one card 30 s');
  await pickLang('fa');
  await shot('09-home-fa');
  await key('ArrowUp', 3); await key('Enter');
  await startRound(4, 0);
  await key('ArrowUp'); await key('ArrowRight', 3);   // timer: 30 s one card
  await shot('10-setup-fa');
  await key('ArrowDown'); await key('Enter');
  await goPlay();
  await shot('11-play-fa');
  await key('Enter');                                // got it: ends the one-card round
  await expect('result', 2000);
  await shot('12-result-fa-one');
  await key('Enter'); await goPlay();
  await expect('result', 33000);                     // time runs out
  await shot('13-result-fa-timeout');
  await key('ArrowLeft'); await key('Enter'); await expect('home'); // Menu is on the left in RTL

  console.log('Persian: team battle 3 teams, 20 questions');
  await key('ArrowDown'); await key('Enter');
  await startRound(2, 3);
  await key('ArrowUp', 3); await key('ArrowLeft', 4); // timer: one card 30 s -> no timer
  await key('ArrowDown'); await key('ArrowRight');   // 3 teams
  await key('ArrowDown');                            // rounds stays 1
  await key('ArrowDown'); await key('Enter');
  for (let t = 0; t < 3; t++) {
    await goPlay();
    await key('ArrowUp', 3);
    for (let i = 0; i <= t; i++) { await key('Enter'); await sleep(350); }
    if (t === 0) await shot('14-play-fa-q20-team');
    await key('MediaPlayPause'); await expect('paused'); await key('ArrowDown'); await key('Enter');
    await expect('result');
    if (t === 2) await shot('15-result-fa-team');
    await key('Enter');
  }
  await expect('final');
  await shot('16-final-fa');
  await key('ArrowLeft'); await key('Enter'); await expect('home');
  await key('ArrowUp', 4); await key('ArrowDown', 2); await key('Enter'); await expect('help'); await shot('17-help-fa');
  if (await back() !== true) throw new Error('tvBack on help'); await expect('home');

  for (const [lang, n] of [['zh', '18'], ['hi', '19'], ['ja', '20'], ['ru', '21'], ['ko', '22']]) {
    console.log(lang + ': play, mime, 60 s race, Everything');
    await pickLang(lang);
    await key('ArrowUp', 3); await key('Enter');
    await startRound(1, 0);
    await key('ArrowUp'); if (lang === 'zh') await key('ArrowRight'); await key('ArrowDown'); await key('Enter'); // timer: no timer -> 60 s race
    await goPlay();
    for (let i = 0; i < 4; i++) {
      if (!(await wordFits())) throw new Error(lang + ' word wider than the card: ' + await word());
      await key(i % 2 ? 'ArrowRight' : 'Enter'); await sleep(350);
    }
    console.log('  word', await word());
    await shot(n + '-play-' + lang);
    await key('Escape'); await expect('paused'); await key('ArrowDown'); await key('Enter');
    await expect('result');
    if (lang === 'zh' || lang === 'hi') await shot(n + 'b-result-' + lang);
    await key('ArrowRight'); await key('Enter'); await expect('home');
    if (lang === 'zh') {
      await key('Enter'); await expect('mode'); await key('Enter'); await expect('deck'); await shot('18c-deck-zh');
      await back(); await back(); await expect('home');
    }
  }
  await pickLang('en');
  await browser.close();
  if (errors.length) { console.log('ERRORS:\n' + errors.join('\n')); process.exit(1); }
  console.log('OK: no console errors');
})().catch(async e => { console.error('FAIL', e.message); console.log(errors.join('\n')); try { await page.screenshot({ path: path.join(shots, 'fail.png') }); } catch (x) {} process.exit(1); });
