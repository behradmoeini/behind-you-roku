// Turns art/play/*.svg (written by tools/make-art.js) into the Google Play and Android TV pictures:
//   store/play/icon-512.png, banner-1280x720.png, feature-1024x500.png
//   android/app/src/main/res/drawable-xhdpi/banner.png (320x180) and mipmap-*/ic_launcher.png
const path = require('path'), fs = require('fs'), { execFileSync } = require('child_process');
const { convert } = require(path.join(process.env.HOME, 'Documents/projects/UBB/node_modules/convert-svg-to-png'));
const root = path.join(__dirname, '..'), art = path.join(root, 'art', 'play'), store = path.join(root, 'store', 'play');
const res = path.join(root, 'android', 'app', 'src', 'main', 'res');
const launch = { executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--no-sandbox'] };
const resize = (src, w, h, dst) => { fs.mkdirSync(path.dirname(dst), { recursive: true }); execFileSync('sips', ['-z', String(h), String(w), src, '--out', dst], { stdio: 'ignore' }); console.log(path.relative(root, dst)); };
(async () => {
  fs.mkdirSync(store, { recursive: true });
  const out = {};
  for (const [name, file] of [['icon', 'icon-512.png'], ['banner', 'banner-1280x720.png'], ['feature', 'feature-1024x500.png']]) {
    out[name] = path.join(store, file);
    fs.writeFileSync(out[name], await convert(fs.readFileSync(path.join(art, name + '.svg'), 'utf8'), { launch }));
    console.log(path.relative(root, out[name]));
  }
  resize(out.banner, 320, 180, path.join(res, 'drawable-xhdpi', 'banner.png'));
  for (const [d, s] of [['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]])
    resize(out.icon, s, s, path.join(res, 'mipmap-' + d, 'ic_launcher.png'));
})().catch(e => { console.error(e); process.exit(1); });
