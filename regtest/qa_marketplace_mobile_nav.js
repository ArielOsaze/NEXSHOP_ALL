/* Mobile marketplace navigation regression: real DOM, live catalogue, no writes. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const puppeteer = require(path.join(__dirname, '..', 'nexshop-backend', 'node_modules', 'puppeteer-core'));
const root = path.join(__dirname, '..', 'nexshop-frontend');
const out = path.join(__dirname, '..', 'tmp', 'marketplace-mobile-nav');
fs.mkdirSync(out, { recursive: true });
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const server = http.createServer(async (req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (pathname.startsWith('/api/')) {
        try {
            const response = await fetch('https://nexshop.cloud' + req.url);
            res.writeHead(response.status, { 'Content-Type': response.headers.get('content-type') || 'application/json' });
            res.end(Buffer.from(await response.arrayBuffer()));
        } catch (error) { res.writeHead(502); res.end(String(error)); }
        return;
    }
    const relative = /^\/marketplace(?:\/[^/.]+)?\/?$/.test(pathname) ? 'marketplace.html' : pathname.replace(/^\//, '');
    const file = path.resolve(root, relative);
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); res.end(); return; }
    try { res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' }); res.end(await fs.promises.readFile(file)); }
    catch { res.writeHead(404); res.end(); }
});
const visible = el => !!el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0;
(async () => {
    await new Promise(resolve => server.listen(3000, 'localhost', resolve));
    const browser = await puppeteer.launch({ headless: true, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--no-sandbox'] });
    try {
        for (const [origin, base] of [['live', 'https://nexshop.cloud'], ['local', `http://localhost:${server.address().port}`]]) {
            for (const [label, width, mobile] of [['mobile-390', 390, true], ['desktop-1440', 1440, false]]) {
                const page = await browser.newPage();
                await page.setViewport({ width, height: 844, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
                const errors = [];
                page.on('pageerror', error => errors.push(error.message));
                await page.goto(base + '/marketplace', { waitUntil: 'domcontentloaded', timeout: 45000 });
                await page.waitForFunction(() => document.querySelectorAll('#catFilterWrap .cat-btn').length > 2 && document.querySelectorAll('#mktBuyTabs .mkt-buy__tab').length > 2, { timeout: 45000 });
                await page.evaluate(() => document.querySelector("[data-cookie-choice='essential']")?.click());
                const before = await page.evaluate(() => {
                    const visible = el => !!el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0;
                    const rail = document.querySelector('#catFilterWrap');
                    const tabs = document.querySelector('#mktBuyTabs');
                    return {
                        width: innerWidth,
                        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                        logo: document.querySelector('.mkt-nav img')?.getAttribute('src'),
                        shortcuts: visible(document.querySelector('.mkt-banking-actions')),
                        suggestions: visible(document.querySelector('.mkt-hero-chips')),
                        switcher: visible(document.querySelector('#mktServiceSwitcher')),
                        categories: rail.querySelectorAll('.cat-btn').length,
                        railOverflow: rail.scrollWidth - rail.clientWidth,
                        tabsOverflow: tabs.scrollWidth - tabs.clientWidth,
                        tabsVisible: visible(tabs),
                        buySelectVisible: visible(document.querySelector('#mktBuyCategory')),
                        tabLabels: [...tabs.querySelectorAll('.mkt-buy__tab')].map(el => el.dataset.cat)
                    };
                });
                console.log(`${origin} ${label} before`, JSON.stringify(before));
                await page.screenshot({ path: path.join(out, `${origin}-${label}-before.png`), fullPage: true });
                if (origin === 'local') {
                    assert.equal(before.width, width);
                    assert.ok(before.overflow <= 0, 'no document horizontal overflow');
                    assert.ok(before.logo, 'brand logo retained');
                    assert.ok(before.categories > 2);
                    if (mobile) {
                        assert.equal(before.shortcuts, false, 'mobile duplicate top shortcuts hidden');
                        assert.equal(before.suggestions, false, 'mobile duplicate suggestion buttons hidden');
                        assert.equal(before.switcher, false, 'mobile duplicate floating navigation hidden');
                        assert.equal(before.railOverflow, 0, 'catalogue categories fully visible without sideways scrolling');
                        assert.equal(before.tabsVisible, false, 'mobile duplicate checkout category grid hidden');
                        assert.equal(before.buySelectVisible, true, 'single checkout category selector visible');
                        assert.equal(before.tabsOverflow, 0, 'checkout category control has no sideways scrolling');
                        const next = 'Pulsa';
                        await page.select('#mktBuyCategory', next);
                        await page.waitForFunction(name => document.querySelector('#mktBuyTabs [aria-selected="true"]')?.dataset.cat === name && document.querySelector('#mktBuyOperators .mkt-choice__name')?.textContent === 'AXIS', { timeout: 30000 }, next);
                        const category = await page.evaluate(() => [...document.querySelectorAll('#catFilterWrap .cat-btn')].find(el => el.textContent.includes('Pulsa'))?.textContent.trim());
                        assert.ok(category?.includes('Pulsa'), 'catalogue category is present');
                        await page.evaluate(() => [...document.querySelectorAll('#catFilterWrap .cat-btn')].find(el => el.textContent.includes('Pulsa')).click());
                        await page.waitForFunction(() => document.querySelector('#mktActiveFilter')?.textContent?.includes('Pulsa'), { timeout: 30000 });
                        console.log('mobile selections', JSON.stringify({ checkout: next, catalogue: category }));
                    } else {
                        assert.equal(before.shortcuts, true, 'desktop shortcut nav preserved');
                        assert.equal(before.suggestions, true, 'desktop search suggestions preserved');
                        assert.equal(before.switcher, false);
                    }
                    assert.deepEqual(errors, [], 'uncaught browser errors');
                    await page.screenshot({ path: path.join(out, `${origin}-${label}-after.png`), fullPage: true });
                }
                await page.close();
            }
        }
        console.log('PASS marketplace mobile nav; screenshots', out);
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => server.close());
