// Turns every art/*.svg into images/<name>.png at the size given in the SVG (width/height attributes).
// Uses the convert-svg-to-png package that UBB already has installed.
const path = require('path');
const fs = require('fs');
const { convert } = require(path.join(process.env.HOME, 'Documents/projects/UBB/node_modules/convert-svg-to-png'));
const JPEG = ['bg', 'bg_plain', 'splash'];
(async () => {
  const dir = path.join(__dirname, '..', 'art');
  const only = process.argv.slice(2);
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.svg'))) {
    if (only.length && !only.includes(f.replace('.svg', ''))) continue;
    const svg = fs.readFileSync(path.join(dir, f), 'utf8');
    const png = await convert(svg, { launch: { executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--no-sandbox'] } });
    const name = f.replace('.svg', ''), out = path.join(__dirname, '..', 'images', name + '.png');
    fs.writeFileSync(out, png);
    // the big opaque pictures ship as JPEG to keep the app under Roku's 4 MB package limit
    if (JPEG.includes(name)) {
      require('child_process').execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '88', out, '--out', out.replace('.png', '.jpg')]);
      fs.unlinkSync(out);
      console.log('images/' + name + '.jpg');
    } else console.log('images/' + name + '.png');
  }
})().catch(e => { console.error(e); process.exit(1); });
