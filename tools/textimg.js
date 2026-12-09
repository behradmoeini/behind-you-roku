// Renders text that Roku cannot draw itself (Devanagari, CJK, Hangul, Cyrillic) into small PNGs with this
// Mac's system fonts. Each PNG is white text whose alpha holds the shape (gray+alpha), so the game can tint
// it with blendColor. Usage: require('./textimg').render(items) where items = [{ text, font, px, out }].
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const puppeteer = require(path.join(process.env.HOME, 'Documents/projects/UBB/node_modules/convert-svg-core/node_modules/puppeteer-core'));
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
// 4-bit palette PNG: 16 shades of white from clear to solid (the alpha is all that matters)
function pngLA(w, h, alpha) {
  const row = Math.ceil(w / 2) + 1, raw = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) {
    raw[y * row] = 0;
    for (let x = 0; x < w; x++) {
      const v = Math.round(alpha[y * w + x] / 17);
      raw[y * row + 1 + (x >> 1)] |= (x & 1) ? v : v << 4;
    }
  }
  const plte = Buffer.alloc(48, 255), trns = Buffer.alloc(16);
  for (let i = 0; i < 16; i++) trns[i] = i * 17;
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 4; ihdr[9] = 3;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('PLTE', plte), chunk('tRNS', trns), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

async function render(items) {
  const browser = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox'], headless: true });
  const page = await browser.newPage();
  await page.setContent('<canvas id=c></canvas>');
  const sizes = [];
  for (const it of items) {
    const r = await page.evaluate((text, font, px) => {
      const c = document.getElementById('c'), g = c.getContext('2d');
      g.font = font.includes(' ') && /^(bold|\d00) /.test(font) ? font.replace(/^(\S+) /, `$1 ${px}px `) : `${px}px ${font}`;
      const m = g.measureText(text);
      const w = Math.ceil(m.width + px * 0.3), h = Math.ceil(px * 1.5);
      c.width = w; c.height = h;
      g.font = font.includes(' ') && /^(bold|\d00) /.test(font) ? font.replace(/^(\S+) /, `$1 ${px}px `) : `${px}px ${font}`; g.fillStyle = '#fff'; g.textBaseline = 'middle';
      g.fillText(text, px * 0.15, h / 2);
      const d = g.getImageData(0, 0, w, h).data;
      let x0 = w, x1 = -1, y0 = h, y1 = -1;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 < 0) { x0 = 0; x1 = 0; y0 = 0; y1 = 0; }
      x0 = Math.max(0, x0 - 2); x1 = Math.min(w - 1, x1 + 2); y0 = Math.max(0, y0 - 2); y1 = Math.min(h - 1, y1 + 2);
      const cw = x1 - x0 + 1, ch = y1 - y0 + 1, a = [];
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) a.push(d[(y * w + x) * 4 + 3]);
      return { w: cw, h: ch, a };
    }, it.text, it.font, it.px);
    fs.mkdirSync(path.dirname(it.out), { recursive: true });
    fs.writeFileSync(it.out, pngLA(r.w, r.h, Buffer.from(r.a)));
    sizes.push({ out: it.out, w: r.w, h: r.h });
  }
  await browser.close();
  return sizes;
}
module.exports = { render };
if (require.main === module) {
  const S = '/private/tmp/claude-501/s/004840308138/scratchpad/ti';
  render([
    { text: '长颈鹿', font: '"PingFang SC"', px: 110, out: S + '/zh.png' },
    { text: 'हाथी', font: '"Kohinoor Devanagari"', px: 110, out: S + '/hi.png' },
    { text: 'キリン', font: '"Hiragino Sans"', px: 110, out: S + '/ja.png' },
    { text: '기린', font: '"Apple SD Gothic Neo"', px: 110, out: S + '/ko.png' },
    { text: 'Жираф', font: '"Helvetica Neue"', px: 110, out: S + '/ru.png' },
    { text: 'पुलिस अधिकारी', font: '"Kohinoor Devanagari"', px: 110, out: S + '/hi2.png' },
  ]).then(s => { for (const x of s) console.log(x.out.split('/').pop(), x.w + 'x' + x.h, fs.statSync(x.out).size + ' B'); });
}
