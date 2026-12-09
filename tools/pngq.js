// Shrinks PNGs to 256-colour palette PNGs (with transparency) by median cut, in place.
//   node tools/pngq.js images/a.png images/b.png ...
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const puppeteer = require(path.join(process.env.HOME, 'Documents/projects/UBB/node_modules/convert-svg-core/node_modules/puppeteer-core'));
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
function crc32(buf) { let c, crc = 0xffffffff; for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return (crc ^ 0xffffffff) >>> 0; }
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); }

// palette = the n most common colours (flat art has few), every other colour goes to its nearest one
function quantize(px, n) {
  const map = new Map();
  for (let i = 0; i < px.length; i += 4) {
    const a = px[i + 3];
    const k = a < 4 ? 0 : ((px[i] << 24) | (px[i + 1] << 16) | (px[i + 2] << 8) | a) >>> 0;
    map.set(k, (map.get(k) || 0) + 1);
  }
  const cols = [...map.entries()].sort((x, y) => y[1] - x[1]);
  const dec = k => [(k >>> 24) & 255, (k >>> 16) & 255, (k >>> 8) & 255, k & 255];
  const pal = cols.slice(0, n).map(([k]) => dec(k));
  const idx = new Map();
  cols.forEach(([k], i) => idx.set(k, i < n ? i : nearest(pal, ...dec(k))));
  const out = new Uint8Array(px.length / 4);
  for (let i = 0, p = 0; i < px.length; i += 4, p++) {
    const a = px[i + 3];
    out[p] = idx.get(a < 4 ? 0 : ((px[i] << 24) | (px[i + 1] << 16) | (px[i + 2] << 8) | a) >>> 0);
  }
  return { pal, out };
}
function nearest(pal, r, g, b, a) { let bi = 0, bd = 1e9; pal.forEach((p, i) => { const d = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2 + (p[3] - a) ** 2 * 2; if (d < bd) { bd = d; bi = i; } }); return bi; }
function encode(w, h, pal, idx) {
  const raw = Buffer.alloc((w + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w + 1)] = 0; for (let x = 0; x < w; x++) raw[y * (w + 1) + 1 + x] = idx[y * w + x]; }
  const plte = Buffer.alloc(pal.length * 3), trns = Buffer.alloc(pal.length);
  pal.forEach((p, i) => { plte[i * 3] = p[0]; plte[i * 3 + 1] = p[1]; plte[i * 3 + 2] = p[2]; trns[i] = p[3]; });
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 3;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('PLTE', plte), chunk('tRNS', trns), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox'], headless: true });
  const page = await browser.newPage();
  for (const f of process.argv.slice(2)) {
    const b64 = fs.readFileSync(f).toString('base64');
    const r = await page.evaluate(async (b64) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      // canvas data is premultiplied-then-unpremultiplied; fine for 8-bit output
      return { w: img.width, h: img.height, d: Array.from(g.getImageData(0, 0, img.width, img.height).data) };
    }, b64);
    const before = fs.statSync(f).size;
    const { pal, out } = quantize(r.d, 256);
    const png = encode(r.w, r.h, pal, out);
    if (png.length < before) fs.writeFileSync(f, png);
    console.log(path.basename(f), Math.round(before / 1024) + ' KB ->', Math.round(Math.min(before, png.length) / 1024) + ' KB');
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
