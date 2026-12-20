// Captures pleine page (par tranches, pour rester sous la limite de taille de Chrome)
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const OUT = process.argv[2] || '/Users/karimtelilani/Desktop/moveo-captures/';
const pages = (process.argv[3] || 'index.html,villes/demenagement-lyon.html,merci.html').split(',');
fs.mkdirSync(OUT, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
const sl = (ms) => new Promise((r) => setTimeout(r, ms));
for (const url of pages) for (const [w, h, mob] of [[390, 844, true], [1440, 900, false]]) {
  const p = await b.newPage();
  await p.setViewport({ width: w, height: h, isMobile: mob, hasTouch: mob, deviceScaleFactor: 1 });
  await p.setRequestInterception(true);
  p.on('request', (r) => (/google|doubleclick|web3forms/.test(r.url()) ? r.abort() : r.continue()));
  await p.evaluateOnNewDocument(() => { try { localStorage.setItem('cookieConsent', 'refused'); } catch (e) {} });
  await p.goto('http://127.0.0.1:8765/' + url, { waitUntil: 'networkidle0', timeout: 60000 });
  await sl(600);
  const H = await p.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < H; y += 500) { await p.evaluate((y) => window.scrollTo(0, y), y); await sl(30); }
  await p.evaluate(() => window.scrollTo(0, 0)); await sl(1800); // fin des animations d'apparition
  const name = url.replace(/\//g, '-').replace('.html', '') + (mob ? '-mobile' : '-ordinateur');
  await p.screenshot({ path: `${OUT}${name}-page-entiere.png`, fullPage: true });
  console.log(name, H);
  await p.close();
}
await b.close();
