/* Single category chooser: real browser, local frontend, read-only API fixtures. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const puppeteer = require(path.join(__dirname, '..', 'nexshop-backend', 'node_modules', 'puppeteer-core'));
const frontend = path.join(__dirname, '..', 'nexshop-frontend');
const artifacts = path.join(__dirname, '..', 'tmp', 'marketplace-single-category');
fs.mkdirSync(artifacts, { recursive: true });
const categories = ['E-Wallet', 'Gaming', 'Hiburan', 'Paket Data', 'PLN', 'Pulsa', 'Tagihan', 'Voucher Game', 'Lainnya'];
const facets = categories.map((name, index) => ({ name, count: 1, id: index + 1 }));
const hits = [];
const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) {
        const category = url.searchParams.get('kategori') || '';
        hits.push({ path: url.pathname, category });
        const item = category ? [{ id: String(categories.indexOf(category) + 1), name: `${category} Provider`, category, product_count: 1, min_price: 1000 }] : [];
        const body = { page: 1, limit: 24, total: item.length, total_operators: 9, has_more: false, items: item, categories: facets };
        res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
        res.end(JSON.stringify(body));
        return;
    }
    const relative = /^\/marketplace(?:\/[^/.]+)?\/?$/.test(url.pathname) ? 'marketplace.html' : url.pathname.replace(/^\//, '');
    const file = path.resolve(frontend, relative);
    if (!file.startsWith(frontend + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    const type = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' }[path.extname(file)] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type }); fs.createReadStream(file).pipe(res);
});
(async () => {
    await new Promise(resolve => server.listen(3000, 'localhost', resolve));
    const browser = await puppeteer.launch({ headless: true, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--no-sandbox'] });
    try {
        for (const [width, mobile] of [[390, true], [1440, false]]) {
            const page = await browser.newPage();
            await page.setViewport({ width, height: 844, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            page.on('framenavigated', frame => { if (frame === page.mainFrame()) console.log('NAV', frame.url()); });
            page.on('console', message => { if (message.type() === 'error') console.log('CONSOLE', message.text().slice(0, 200)); });
            await page.setRequestInterception(true);
            page.on('request', request => {
                const u = request.url();
                if (u.startsWith('http://localhost:3000/api/')) return request.continue();
                if (/^https?:/.test(u) && !u.startsWith('http://localhost:3000/')) return request.abort();
                request.continue();
            });
            await page.goto('http://localhost:3000/marketplace', { waitUntil: 'domcontentloaded' });
            await page.waitForFunction(() => document.querySelectorAll('#mktBuyCategory option').length >= 9 && document.documentElement.classList.contains('mkt-launcher'), { timeout: 10000 }).catch(async error => { console.log('LOAD DIAGNOSTIC', await page.evaluate(() => ({ title: document.title, status: document.querySelector('#mktBuyStatus')?.textContent, options: document.querySelectorAll('#mktBuyCategory option').length, scripts: [...document.scripts].map(s => s.src).filter(Boolean).slice(-5) })), errors, hits.slice(-10)); throw error; });
            await page.evaluate(() => document.querySelector("[data-cookie-choice='essential']")?.click());
            const initial = await page.evaluate(() => {
                const visible = el => !!el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0;
                return {
                    width: innerWidth,
                    route: document.documentElement.dataset.nexshopRoute,
                    launcher: document.documentElement.className,
                    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                    chooser: visible(document.querySelector('#mktServiceTrigger')),
                    rail: visible(document.querySelector('#mktRail')),
                    tabs: visible(document.querySelector('#mktBuyTabs')),
                    options: [...document.querySelectorAll('#mktBuyCategory option')].map(el => el.value),
                    logo: document.querySelector('.mkt-nav img')?.getAttribute('src')
                };
            });
            console.log(width, 'initial', initial);
            assert.equal(initial.width, width);
            assert.ok(initial.overflow <= 0, 'no page horizontal overflow');
            assert.ok(initial.logo, 'logo preserved');
            assert.equal(initial.chooser, true, 'top category chooser visible');
            assert.equal(initial.rail, false, 'bottom Layanan grid removed');
            assert.equal(initial.tabs, false, 'no duplicate/horizontal tabs');
            assert.equal(await page.$eval('#mktServicesSection', el => getComputedStyle(el).display), 'none', 'duplicate bottom provider catalog hidden on default page');
            assert.equal(await page.$eval('#mktBuyCategory', el => getComputedStyle(el).display), 'none', 'native select visually replaced');
            assert.equal(await page.$eval('#mktServiceTrigger', el => getComputedStyle(el).display), 'flex', 'branded category trigger visible');
            await page.click('#mktServiceTrigger');
            assert.equal(await page.$eval('#mktServiceChoices', el => el.hidden), false, 'custom menu opens');
            assert.equal(await page.$$eval('#mktServiceChoices button', nodes => nodes.length), categories.length, 'all categories available in custom menu');
            await page.screenshot({ path: path.join(artifacts, `menu-open-${width}.png`), fullPage: false });
            await page.keyboard.press('Escape');
            assert.equal(await page.$eval('#mktServiceChoices', el => el.hidden), true, 'Escape closes menu');
            for (const name of categories) assert.ok(initial.options.includes(name), `${name} reachable`);
            for (const name of categories) {
                await page.goto('http://localhost:3000/marketplace', { waitUntil: 'domcontentloaded' });
                await page.waitForFunction(() => document.querySelectorAll('#mktBuyCategory option').length >= 9);
                await page.click('#mktServiceTrigger');
                await page.evaluate(category => [...document.querySelectorAll('#mktServiceChoices button')].find(el => el.dataset.cat === category).click(), name);
                await page.waitForFunction(expected => location.pathname === '/marketplace/' + expected.toLowerCase().replace(/[^a-z0-9]+/g, '-') && document.querySelector('#marketGrid')?.textContent.includes(`${expected} Provider`) && document.querySelector('#mktBuyCategory')?.value === expected, { timeout: 15000 }, name).catch(async error => { console.log('CATEGORY DIAGNOSTIC', name, await page.evaluate(() => ({ path: location.pathname, select: document.querySelector('#mktBuyCategory')?.value, grid: document.querySelector('#marketGrid')?.textContent.slice(0, 300) })), hits.slice(-10), errors); throw error; });
                assert.equal(await page.$eval('#mktServicesSection', el => getComputedStyle(el).display), 'none', `${name} duplicate catalog hidden`);
                assert.ok(hits.some(hit => hit.path.endsWith('/catalog/operators') && hit.category === name), `${name} catalog API filtered`);
                const state = await page.evaluate(() => ({ category: document.querySelector('#mktBuyCategory').value, grid: document.querySelector('#marketGrid').textContent, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
                assert.ok(state.grid.includes(`${name} Provider`), `${name} correct provider`);
                for (const other of categories.filter(category => category !== name)) assert.ok(!state.grid.includes(`${other} Provider`), `${name} excludes ${other}`);
                assert.ok(state.overflow <= 0, `${name} no horizontal overflow`);
                console.log(width, name, state.category, state.grid.trim().slice(0, 100));
            }
            await page.goto('http://localhost:3000/marketplace/pln', { waitUntil: 'domcontentloaded' });
            await page.waitForFunction(() => document.documentElement.dataset.nexshopRoute === 'marketplace-category' && document.querySelector('#marketGrid')?.textContent.includes('PLN Provider'));
            await page.$eval('#mktSearchInput', el => { el.value = 'PLN'; el.dispatchEvent(new Event('input', { bubbles: true })); });
            await page.waitForFunction(() => getComputedStyle(document.querySelector('#mktServicesSection')).display !== 'none', { timeout: 3000 });
            assert.deepEqual(errors, [], 'no browser errors');
            await page.screenshot({ path: path.join(artifacts, `after-${width}.png`), fullPage: true });
            await page.close();
        }
        console.log('PASS single category; screenshots', artifacts);
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => server.close());
