// Draws the game's pictures as SVG (art/*.svg); tools/svg2png.js turns them into images/.
//   node tools/make-art.js && node tools/svg2png.js
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = path.join(root, 'art');
fs.mkdirSync(out, { recursive: true });
const { L, T } = require('./ui');
const vaz = fs.readFileSync(path.join(root, 'fonts', 'Vazirmatn-Bold.ttf')).toString('base64');
const FACE = `<style>@font-face{font-family:Vaz;src:url(data:font/ttf;base64,${vaz})}</style>`;
const PAL = ['#F0803C', '#E8455B', '#3C8CE7', '#2BB673', '#9B59D0', '#F4B731', '#1FB5B0', '#5B6CF0', '#EF6AA8', '#00A3E0'];
let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const save = (name, w, h, body) => fs.writeFileSync(path.join(out, name + '.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`);

// ---- background: a party at night: deep plum glow, soft coloured lights, a spotlight from above, confetti
function background(name, W, H, confetti) {
  seed = 11;
  let b = `<defs>
    <radialGradient id="g" cx="50%" cy="30%" r="80%"><stop offset="0" stop-color="#4A1E7A"/><stop offset=".55" stop-color="#22103F"/><stop offset="1" stop-color="#0C0620"/></radialGradient>
    <radialGradient id="spot" cx="50%" cy="0%" r="70%"><stop offset="0" stop-color="#FFE3A8" stop-opacity=".22"/><stop offset="1" stop-color="#FFE3A8" stop-opacity="0"/></radialGradient>
    <filter id="blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${W / 64}"/></filter>
    <filter id="soft"><feGaussianBlur stdDeviation="2"/></filter>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#g)"/>`;
  b += `<g filter="url(#blur)">`;
  for (let i = 0; i < 26; i++) {
    const x = rnd() * W, y = rnd() * H, r = (0.03 + rnd() * 0.07) * W, c = PAL[Math.floor(rnd() * PAL.length)];
    b += `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity="${0.08 + rnd() * 0.14}"/>`;
  }
  b += `</g><polygon points="${W * .38},0 ${W * .62},0 ${W * .8},${H} ${W * .2},${H}" fill="url(#spot)"/>`;
  if (confetti) {
    for (let i = 0; i < 70; i++) {
      const x = rnd() * W, y = rnd() * H, c = PAL[Math.floor(rnd() * PAL.length)], a = rnd() * 180, s = (6 + rnd() * 10) * W / 1920;
      const edge = Math.min(x, W - x) / W; // more confetti near the sides, the middle stays calm for text
      const op = (edge < 0.2 ? 0.75 : 0.25) * (0.5 + rnd() * 0.5);
      b += rnd() < .5
        ? `<rect x="${x}" y="${y}" width="${s}" height="${s * 2.2}" rx="${s / 3}" fill="${c}" opacity="${op}" transform="rotate(${a} ${x} ${y})"/>`
        : `<circle cx="${x}" cy="${y}" r="${s * .55}" fill="${c}" opacity="${op}"/>`;
    }
  }
  save(name, W, H, b);
}
background('bg', 1920, 1080, true);
background('bg_plain', 1920, 1080, false);

// ---- the title, one per menu language: a chunky sticker with a little arrow that curls round behind it
function title(lang, text) {
  const fa = lang === 'fa' || lang === 'ar';
  const W = 1300, H = 400, size = fa ? 170 : (text.length > 14 ? 128 : 150);
  const font = fa ? 'Vaz' : "'Arial Rounded MT Bold'";
  const t = (extra) => `<text x="${W / 2}" y="${H / 2 + size * .36}" text-anchor="middle" font-family="${font}" font-size="${size}" ${fa ? 'direction="rtl"' : ''} ${extra}>${text}</text>`;
  const b = `${fa ? FACE : ''}<defs>
    <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE45C"/><stop offset=".55" stop-color="#FFB13B"/><stop offset="1" stop-color="#FF7A3D"/></linearGradient>
    <filter id="sh" x="-10%" y="-10%" width="120%" height="140%"><feDropShadow dx="0" dy="14" stdDeviation="10" flood-color="#0A0418" flood-opacity=".6"/></filter>
  </defs>
  <g transform="rotate(-4 ${W / 2} ${H / 2})">
    <g transform="translate(0 14)" opacity=".55">${t('fill="#07020F" stroke="#07020F" stroke-width="34" stroke-linejoin="round"')}</g>
    <g ${fa ? `transform="translate(${W} 0) scale(-1 1)"` : ''}><path d="M ${W * .16} ${H * .86} C ${W * .02} ${H * .55}, ${W * .1} ${H * .1}, ${W * .32} ${H * .1}" fill="none" stroke="#3FD6C6" stroke-width="16" stroke-linecap="round"/>
    <path d="M ${W * .3} ${H * .02} L ${W * .345} ${H * .1} L ${W * .29} ${H * .17}" fill="none" stroke="#3FD6C6" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/></g>
    ${t('fill="#1A0B33" stroke="#1A0B33" stroke-width="34" stroke-linejoin="round"')}
    ${t('fill="#FFB52E" stroke="#FFF6D8" stroke-width="5" stroke-linejoin="round" paint-order="stroke"')}
    <clipPath id="top"><rect x="0" y="0" width="${W}" height="${H / 2 + size * .36 - size * .42}"/></clipPath>
    <g clip-path="url(#top)">${t('fill="#FFDF4F"')}</g>
    <g fill="#FF5C8A"><path d="M ${W * .86} ${H * .12} l 10 22 24 3 -18 16 5 24 -21 -12 -21 12 5 -24 -18 -16 24 -3z"/></g>
    <circle cx="${W * .9}" cy="${H * .78}" r="12" fill="#5BC0FF"/><circle cx="${W * .12}" cy="${H * .2}" r="9" fill="#FFE45C"/>
  </g>`;
  save('title_' + lang, W, H, b);
}
L.forEach((lang, i) => title(lang, T.title[i]));

// ---- the word card: warm white, rounded, with a soft shadow (the deck colour is a separate tinted band)
const CW = 1280, CH = 600;
save('card', CW + 80, CH + 100, `<defs><filter id="s" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="22" stdDeviation="22" flood-color="#05010F" flood-opacity=".55"/></filter>
  <linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#F4EEFF"/></linearGradient></defs>
  <rect x="40" y="30" width="${CW}" height="${CH}" rx="46" fill="url(#c)" filter="url(#s)"/>`);
save('card_band', CW, 120, `<path d="M0 46 Q0 0 46 0 H ${CW - 46} Q ${CW} 0 ${CW} 46 V 120 H 0 Z" fill="#fff"/>`);
// a little sheen across the band
save('band_sheen', CW, 120, `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><path d="M0 46 Q0 0 46 0 H ${CW - 46} Q ${CW} 0 ${CW} 46 V 60 H 0 Z" fill="url(#g)"/>`);

// ---- pills and tiles, white so the game tints them
const pill = (name, w, h) => save(name, w, h, `<rect width="${w}" height="${h}" rx="${h / 2}" fill="#fff"/>`);
pill('pill', 640, 96); pill('pill_s', 300, 72); pill('chip', 420, 64);
const tile = (name, w, h, r) => save(name, w, h, `<rect width="${w}" height="${h}" rx="${r}" fill="#fff"/>`);
tile('tile', 320, 380, 36); tile('tile_s', 300, 150, 28); tile('lang_tile', 380, 120, 30); tile('row', 1100, 96, 30); tile('panel', 1400, 760, 48);
save('dot', 28, 28, `<circle cx="14" cy="14" r="12" fill="#fff"/>`);
save('ring_glow', 260, 260, `<defs><radialGradient id="g"><stop offset=".55" stop-color="#fff" stop-opacity=".0"/><stop offset=".7" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><circle cx="130" cy="130" r="130" fill="url(#g)"/>`);
save('disc', 200, 200, `<circle cx="100" cy="100" r="96" fill="#fff"/>`);
save('confetti_r', 18, 40, `<rect width="18" height="40" rx="5" fill="#fff"/>`);
save('confetti_c', 24, 24, `<circle cx="12" cy="12" r="12" fill="#fff"/>`);
save('star', 60, 60, `<path d="M30 2 l8 18 20 2 -15 13 5 20 -18 -10 -18 10 5 -20 -15 -13 20 -2z" fill="#fff"/>`);
save('arrow_l', 40, 56, `<path d="M32 6 L8 28 L32 50" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`);
save('arrow_r', 40, 56, `<path d="M8 6 L32 28 L8 50" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`);
save('check', 80, 80, `<path d="M14 42 L32 60 L66 20" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>`);
save('cross', 80, 80, `<path d="M20 20 L60 60 M60 20 L20 60" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round"/>`);

// ---- clue-style icons, white line drawings on transparent (tinted in the game)
const ic = (name, body) => save('ic_' + name, 160, 160, `<g fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round">${body}</g>`);
ic('talk', `<path d="M26 36 h108 a14 14 0 0 1 14 14 v52 a14 14 0 0 1 -14 14 h-60 l-30 26 v-26 h-18 a14 14 0 0 1 -14 -14 v-52 a14 14 0 0 1 14 -14z"/><path d="M50 70 h60 M50 92 h38"/>`);
ic('mime', `<circle cx="80" cy="34" r="16"/><path d="M80 52 v50 M80 102 l-26 44 M80 102 l26 44 M80 66 l-40 -26 M80 66 l42 -6"/><path d="M124 30 l10 -10 M132 46 h14 M28 30 l-10 -10 M20 48 h-12"/>`);
ic('q20', `<path d="M54 54 a26 26 0 1 1 38 24 c-10 6 -12 12 -12 22"/><circle cx="80" cy="128" r="4" fill="#fff"/><path d="M22 30 v100 M138 30 v100" stroke-dasharray="2 16"/>`);
ic('one', `<rect x="22" y="44" width="116" height="72" rx="16"/><path d="M70 66 l12 -8 v44"/>`);
ic('wild', `<rect x="28" y="28" width="104" height="104" rx="22" transform="rotate(12 80 80)"/><circle cx="58" cy="60" r="6" fill="#fff"/><circle cx="102" cy="100" r="6" fill="#fff"/><circle cx="80" cy="80" r="6" fill="#fff"/><circle cx="104" cy="58" r="6" fill="#fff"/><circle cx="56" cy="102" r="6" fill="#fff"/>`);
ic('sounds', `<path d="M24 64 h22 l30 -26 v84 l-30 -26 h-22z"/><path d="M98 56 a30 30 0 0 1 0 48 M114 40 a52 52 0 0 1 0 80"/>`);
ic('draw', `<path d="M30 130 l12 -40 70 -70 28 28 -70 70z M100 32 l28 28"/><path d="M30 130 c20 -10 40 10 60 0 s30 -14 46 -6" stroke-width="7"/>`);
ic('slow', `<circle cx="80" cy="86" r="52"/><path d="M80 86 V52 M80 86 l22 14 M64 22 h32"/>`);
ic('person', `<circle cx="80" cy="44" r="24"/><path d="M34 140 c0 -40 20 -62 46 -62 s46 22 46 62"/>`);
ic('tv', `<rect x="18" y="28" width="124" height="84" rx="12"/><path d="M56 140 h48 M80 112 v28"/>`);
ic('teams', `<circle cx="52" cy="54" r="18"/><circle cx="108" cy="54" r="18"/><path d="M18 132 c0 -30 14 -46 34 -46 s34 16 34 46 M74 132 c0 -30 14 -46 34 -46 s34 16 34 46"/>`);
ic('play', `<path d="M56 34 L128 80 L56 126 Z" fill="#fff"/>`);
ic('help', `<circle cx="80" cy="80" r="58"/><path d="M62 64 a18 18 0 1 1 26 16 c-6 4 -8 8 -8 16"/><circle cx="80" cy="118" r="3" fill="#fff"/>`);
ic('globe', `<circle cx="80" cy="80" r="58"/><path d="M22 80 h116 M80 22 c-30 30 -30 86 0 116 M80 22 c30 30 30 86 0 116"/>`);
ic('sound_on', `<path d="M24 64 h22 l30 -26 v84 l-30 -26 h-22z"/><path d="M98 56 a30 30 0 0 1 0 48 M114 40 a52 52 0 0 1 0 80"/>`);

// ---- app icon and splash
function brand(name, W, H, logoScale, bgOnly) {
  seed = 11;
  const vb = fs.readFileSync(path.join(out, 'title_en.svg'), 'utf8').replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
  const bg = fs.readFileSync(path.join(out, 'bg.svg'), 'utf8').replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
  const lw = 1300 * logoScale, lh = 400 * logoScale;
  save(name, W, H, `<svg width="${W}" height="${H}" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice">${bg}</svg>
    <svg x="${(W - lw) / 2}" y="${(H - lh) / 2 - H * .04}" width="${lw}" height="${lh}" viewBox="0 0 1300 400">${vb}</svg>
    ${name === 'splash' ? '' : `<rect x="0" y="0" width="${W}" height="${H}" fill="none"/>`}`);
}
brand('splash', 1920, 1080, 1.05);
brand('icon_fhd', 540, 405, 0.43);
brand('icon_hd', 290, 218, 0.23);
// Google Play / Android TV art (art/play/*.svg, turned into PNGs by tools/make-play-art.js; not part of the Roku app)
fs.mkdirSync(path.join(out, 'play'), { recursive: true });
brand('play/icon', 512, 512, 0.37);
brand('play/banner', 1280, 720, 0.78);
brand('play/feature', 1024, 500, 0.62);

console.log('art: ' + fs.readdirSync(out).length + ' svg');
