"use strict";
const path = require('path');
const puppeteer = require(path.join(__dirname, '..', 'node_modules', 'puppeteer-core'));
const { startFixtureServer } = require('./admin-redesign-fixture');
(async () => {
  const f = await startFixtureServer({ role: 'admin' });
  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(() => { sessionStorage.setItem('nexshop-admin-token','fixture-only'); sessionStorage.setItem('nexshop_admin_pin_trusted','1'); });
  await page.setViewport({ width: 1440, height: 1000 });
  await page.goto(f.base + '/admin/dashboard.html', { waitUntil: 'networkidle2' });
  await page.waitForFunction(() => document.querySelector('#adminGateOverlay')?.classList.contains('is-open'));
  const data = await page.evaluate(() => {
    const rect = el => el ? el.getBoundingClientRect() : null;
    const th = [...document.querySelectorAll('#view-dashboard .dash-th span')].map(el => ({ t: el.textContent.trim(), x: Math.round(rect(el).x), right: Math.round(rect(el).right), align: getComputedStyle(el).textAlign }));
    const row = document.querySelector('#view-dashboard .dash-queue-row');
    const rowName = row?.querySelector('.dash-queue-name');
    const rowDesc = row?.querySelector('.dash-queue-desc');
    const pill = row?.querySelector('.dash-pill');
    const cards = [...document.querySelectorAll('#view-dashboard .dash-stat')].map(el => ({ h: Math.round(rect(el).height), w: Math.round(rect(el).width) }));
    const work = [...document.querySelectorAll('#view-dashboard .dash-work > *')].map(el => ({ cls: el.className, h: Math.round(rect(el).height), y: Math.round(rect(el).y) }));
    const cs = sel => { const el = document.querySelector(sel); if (!el) return null; const s = getComputedStyle(el); return { color: s.color, bg: s.backgroundColor, size: s.fontSize }; };
    return {
      th, rowName: rowName ? { x: Math.round(rect(rowName).x), textX: Math.round(rowName.getBoundingClientRect().x + parseFloat(getComputedStyle(rowName).paddingLeft)) } : null,
      rowDescX: rowDesc ? Math.round(rect(rowDesc).x) : null,
      pillRight: pill ? Math.round(rect(pill).right) : null,
      cards, work,
      topbar: (() => { const el = document.querySelector('.console-topbar'); const r = rect(el); return { x: Math.round(r.x), right: Math.round(r.right), pad: getComputedStyle(el).padding }; })(),
      mainRight: Math.round(rect(document.querySelector('.app-container')).right),
      colors: { note: cs('#noteProdukAktif'), muted: cs('.dash-card-head p'), sideLabel: cs('.sidebar-section-toggle'), foot: cs('.sidebar-foot') }
    };
  });
  console.log(JSON.stringify(data, null, 2));
  await browser.close();
  await new Promise(r => f.server.close(r));
})().catch(e => { console.error(e); process.exit(1); });
