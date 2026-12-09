// Mock-ups of the home and play screens from images/ (same positions as GameScene.brs), to check the look
// and for the store: store/shot1.png (a card in play), store/shot2.png (home).
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const { convert } = require(path.join(process.env.HOME, 'Documents/projects/UBB/node_modules/convert-svg-to-png'));
const img = n => { const f = path.join(root, 'images', n); return 'data:image/' + (f.endsWith('jpg') ? 'jpeg' : 'png') + ';base64,' + fs.readFileSync(f).toString('base64'); };
const vaz = fs.readFileSync(path.join(root, 'fonts', 'Vazirmatn-Bold.ttf')).toString('base64');
const vazR = fs.readFileSync(path.join(root, 'fonts', 'Vazirmatn-Regular.ttf')).toString('base64');
const head = `<style>@font-face{font-family:V;src:url(data:font/ttf;base64,${vaz})}@font-face{font-family:VR;src:url(data:font/ttf;base64,${vazR})}</style>`;
// tint a white picture: feFlood + feComposite
let fid = 0, defs = '';
const tint = (c, o = 1) => { const id = 'f' + (++fid); defs += `<filter id="${id}"><feFlood flood-color="${c}" flood-opacity="${o}"/><feComposite in2="SourceGraphic" operator="in"/></filter>`; return `filter="url(#${id})"`; };
const pic = (n, x, y, w, h, c, o = 1) => `<image href="${img(n)}" x="${x}" y="${y}" width="${w}" height="${h}" ${c ? tint(c, o) : (o < 1 ? `opacity="${o}"` : '')} preserveAspectRatio="none"/>`;
const txt = (t, x, y, size, c = '#fff', anchor = 'middle', bold = true) => `<text x="${x}" y="${y + size * .36}" font-family="${bold ? 'V' : 'VR'}" font-size="${size}" fill="${c}" text-anchor="${anchor}">${t}</text>`;
const svg = body => `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080">${head}<defs>${defs}</defs>${body}</svg>`;

function play() {
  defs = ''; let b = pic('bg.jpg', 0, 0, 1920, 1080);
  const cx = 960, cy = 140, r = 98, lit = 38;
  b += pic('ring_glow.png', cx - 130, cy - 130, 260, 260, null, .6);
  for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2; b += pic('dot.png', cx + r * Math.sin(a) - 9, cy - r * Math.cos(a) - 9, 18, 18, i < lit ? '#3DDC84' : '#FFFFFF', i < lit ? 1 : .14); }
  b += txt('57', cx, cy, 72);
  b += pic('pill_s.png', 70, 70, 300, 120, '#3DDC84', .18) + pic('check.png', 94, 94, 72, 72, '#3DDC84') + txt('4', 180, 130, 72, '#fff', 'start');
  b += pic('pill_s.png', 1550, 82, 300, 96, '#FF5C7A') + txt('Team 1', 1700, 130, 44, '#1A0B33');
  const X = 320, Y = 300;
  b += pic('card.png', X - 40, Y - 30, 1360, 700) + pic('card_band.png', X, Y, 1280, 120, '#E8455B') + pic('band_sheen.png', X, Y, 1280, 120);
  b += txt('Food &amp; Drink', X + 640, Y + 60, 44);
  b += txt('Birthday cake', X + 640, Y + 330, 120, '#1A0B33');
  b += pic('pill.png', X + 640 - 190, Y + 482, 380, 84, '#E8455B') + pic('ic_mime.png', X + 640 - 164, Y + 494, 60, 60) + txt('Mime', X + 640 + 30, Y + 524, 38);
  let hx = 560; for (const [k, t] of [['OK', 'Got it'], ['►', 'Skip'], ['◄', 'Undo']]) { b += pic('pill_s.png', hx, 975, 92, 56, '#FFFFFF', .16) + txt(k, hx + 46, 1003, 30) + txt(t, hx + 108, 1003, 32, '#E9DDFF', 'start', false); hx += 108 + t.length * 17 + 56; }
  return svg(b);
}
function home() {
  defs = ''; let b = pic('bg.jpg', 0, 0, 1920, 1080) + pic('title_en.png', 440, 14, 1040, 320);
  b += txt('One guesses with their back to the TV. Everyone else gives clues.', 960, 362, 36, '#E9DDFF', 'middle', false);
  const items = [['play', 'Play'], ['teams', 'Team battle'], ['help', 'How to play'], ['globe', 'Language', 'English'], ['sound_on', 'Sounds', 'on']];
  items.forEach(([ic, t, v], i) => {
    const y = 440 + i * 112, on = i === 0, s = on ? 1.06 : 1, w = 640 * s, x = 960 - w / 2, h = 96 * s;
    b += pic('pill.png', x, y + 48 - h / 2, w, h, on ? '#FFD23F' : '#FFFFFF', on ? 1 : .13);
    b += pic('ic_' + ic + '.png', x + 34 * s, y + 48 - 32 * s, 64 * s, 64 * s, on ? '#1A0B33' : '#FFFFFF');
    if (v) { b += txt(t, x + 110, y + 48, 38, '#fff', 'start') + txt(v, x + w - 150, y + 48, 38, '#E9DDFF'); }
    else b += txt(t, 960, y + 48, 40 * s, on ? '#1A0B33' : '#fff');
  });
  return svg(b);
}
(async () => {
  const launch = { executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--no-sandbox'] };
  fs.writeFileSync(path.join(root, 'store', 'shot1.png'), await convert(play(), { launch }));
  fs.writeFileSync(path.join(root, 'store', 'shot2.png'), await convert(home(), { launch }));
  console.log('store/shot1.png store/shot2.png');
})().catch(e => { console.error(e); process.exit(1); });
