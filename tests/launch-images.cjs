// Paints the pictures an iPhone shows while Willow starts (icons/launch/*.jpg), and the tiny blurred one in
// css/base.css (#first), from the app's own first wash. Run it again if sketch() in js/scene.js or the tab strip
// changes: node tests/launch-images.cjs (needs Playwright, with Chromium, and ImageMagick). It also prints
// the lines for index.html.
const fs = require('fs'), path = require('path'), http = require('http'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..'), out = path.join(root, 'icons/launch');
// width, height, pixel ratio, room at the top and foot; then the phones
const PHONES = [
  [390, 844, 3, 47, 34], // 12, 13, 14, 12 Pro, 13 Pro, 16e
  [375, 812, 3, 50, 34], // 12 mini, 13 mini, X, XS, 11 Pro
  [428, 926, 3, 47, 34], // 12 Pro Max, 13 Pro Max, 14 Plus
  [393, 852, 3, 59, 34], // 14 Pro, 15, 15 Pro, 16
  [430, 932, 3, 59, 34], // 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus
  [402, 874, 3, 62, 34], // 16 Pro, 17, 17 Pro
  [440, 956, 3, 62, 34], // 16 Pro Max, 17 Pro Max
  [420, 912, 3, 68, 34], // Air
  [414, 896, 2, 48, 34], // XR, 11
  [414, 896, 3, 44, 34], // XS Max, 11 Pro Max
  [375, 667, 2, 20, 0],  // SE
];
const TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', png: 'image/png' };
// The app paints this wash coarsely, to be quick. Here there is time to paint it finely.
const fine = (f, body) => {
  if (!f.endsWith('scene.js')) return body;
  const was = body.toString(), now = was.replace('min(.3, Math.sqrt(26000 /', 'min(1.5, Math.sqrt(6e5 /');
  if (now === was) console.error('sketch() has changed: painting it as coarsely as the app does');
  return now;
};
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const server = http.createServer((q, r) => {
    const f = path.join(root, q.url.split('?')[0].slice(1) || 'index.html');
    if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPE[f.split('.').pop()] || 'application/octet-stream' }); r.end(fine(f, fs.readFileSync(f)));
  }).listen(0);
  const browser = await chromium.launch(), lines = [];
  for (const [w, h, dpr, top, bottom] of PHONES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, serviceWorkers: 'block' }), page = await ctx.newPage();
    await (await ctx.newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets: { top, topMax: top, bottom, bottomMax: bottom } });
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.waitForFunction(() => document.querySelector('.tab-strip'));
    const box = await page.evaluate(async foot => {
      const { sketch } = await import('./js/scene.js'), at = q => document.querySelector(q), scene = at('.tree-scene'), title = at('.tree-title'), hh = scene.clientHeight;
      if (at('#tabs').offsetHeight !== 62 + foot) throw new Error('safe areas not set');
      const s = sketch({ w: scene.clientWidth, h: hh, over: 28, head: Math.round(title.offsetTop + title.offsetHeight) + (hh < 640 ? 12 : 4) }); // as size() in js/tree.js
      const lay = document.createElement('div'); lay.style.cssText = `position:fixed;z-index:4;left:0;right:0;top:0;height:${hh + 28}px;background:#1d3f46`; lay.append(s.el); document.body.append(lay);
      document.querySelectorAll('#tabs button').forEach(b => { b.style.visibility = 'hidden'; });
      return hh + 28;
    }, bottom);
    const name = `${w * dpr}x${h * dpr}`, png = path.join(require('os').tmpdir(), `willow-${name}.png`);
    await page.screenshot({ path: png });
    execFileSync('convert', [png, '-sampling-factor', '4:2:0', '-interlace', 'none', '-quality', '62', '-strip', path.join(out, name + '.jpg')]);
    if (w === 390) {
      await page.evaluate(() => { document.getElementById('tabs').hidden = true; });
      await page.screenshot({ path: png, clip: { x: 0, y: 0, width: w, height: box } });
      const tiny = execFileSync('convert', [png, '-resize', '120x240!', '-blur', '0x1', '-sampling-factor', '4:2:0', '-quality', '66', '-strip', 'jpg:-']);
      const css = path.join(root, 'css/base.css'), was = fs.readFileSync(css, 'utf8');
      fs.writeFileSync(css, was.replace(/(#first\{[^}]*base64,)[^)]*/, (_, a) => a + tiny.toString('base64')));
      console.error('#first', tiny.length, 'bytes');
    }
    fs.unlinkSync(png);
    lines.push(`<link rel="apple-touch-startup-image" media="(device-width:${w}px) and (device-height:${h}px) and (-webkit-device-pixel-ratio:${dpr}) and (orientation:portrait)" href="icons/launch/${name}.jpg">`);
    await ctx.close();
  }
  await browser.close(); server.close(); console.log(lines.join('\n'));
})().catch(e => { console.error(e); process.exit(1); });
