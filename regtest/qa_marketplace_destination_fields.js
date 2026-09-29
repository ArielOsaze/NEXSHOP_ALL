/* Browser contract: category/product destination semantics across quick-buy and checkout; no order submitted. */
const fs = require('fs');
const path = require('path');
const http = require('http');
const assert = require('assert');
const puppeteer = require(path.join(__dirname, '..', 'nexshop-backend', 'node_modules', 'puppeteer-core'));
const root = path.join(__dirname, '..', 'nexshop-frontend');
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', process.env.CHROME_PATH].find(p => p && fs.existsSync(p));
const cases = [
    { category: 'E-Wallet', operator: 'Dana', label: 'Nomor HP / Akun E-Wallet Tujuan', placeholder: '08xxxxxxxxxx', kind: 'phone', value: '081234567890' },
    { category: 'PLN', operator: 'Token PLN', label: 'ID Pelanggan PLN', placeholder: 'Masukkan ID Pelanggan PLN', kind: 'customer_id', value: '520551398488' },
    { category: 'Paket Data', operator: 'Telkomsel', label: 'Nomor HP Tujuan', placeholder: '08xxxxxxxxxx', kind: 'phone', value: '081234567891', legacy: true },
    { category: 'Gaming', operator: 'Mobile Legends', label: 'Player ID / User ID', placeholder: 'Masukkan Player ID', kind: 'player_id', value: 'AB123456' },
    { category: 'Transfer Bank', operator: 'Transfer Bank', label: 'Nomor Rekening', placeholder: 'Masukkan Nomor Rekening Tujuan', kind: 'bank_account', value: '1234567890' },
    { category: 'Hiburan', operator: 'Voucher Hiburan', label: 'Nomor HP Penerima', placeholder: '08xxxxxxxxxx', kind: 'recipient_phone', visible: false }
];
const categories = cases.map((c, i) => ({ name: c.category, count: 1 }));
const operators = cases.map((c, i) => ({ id: String(i + 1), name: c.operator, category: c.category, product_count: 1 }));
const products = cases.map((c, i) => ({ id: 'p' + i, kode_produk: c.kind === 'bank_account' ? 'TFBANK01' : 'PRODUCT' + i, nama: c.operator + ' 10.000', harga_jual: 12000, kategori: c.category, ...(c.legacy ? {} : { checkout_contract: { target: { kind: c.kind, visible: c.visible !== false, required: c.visible !== false, label: c.label, placeholder: c.placeholder }, server_id: { visible: false, required: false } } }) }));
const server = http.createServer((req, res) => {
    let rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '') || 'marketplace.html';
    if (rel.startsWith('marketplace/')) rel = 'marketplace.html';
    else if (!path.extname(rel)) rel += '.html';
    const file = path.join(root, rel);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css' }[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
});
(async () => {
    if (!chrome) throw new Error('Chrome tidak ditemukan');
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = 'http://127.0.0.1:' + server.address().port;
    const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] });
    const page = await browser.newPage();
    const failures = [];
    try {
        await page.setViewport({ width: 1440, height: 1000 });
        await page.setRequestInterception(true);
        page.on('request', req => {
            const u = new URL(req.url());
            if (u.pathname.includes('/api/')) {
                if (req.method() !== 'GET') { failures.push('UNEXPECTED WRITE ' + u.pathname); return req.abort(); }
                let body = {};
                if (u.pathname.endsWith('/topup/catalog/operators')) body = { categories, total_operators: 5, items: operators.filter(o => !u.searchParams.get('kategori') || o.category === u.searchParams.get('kategori')) };
                else if (u.pathname.endsWith('/products')) body = { products: [products[Number(u.pathname.match(/operator\/(\d+)/)?.[1]) - 1]].filter(Boolean) };
                return req.respond({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) });
            }
            if (!req.url().startsWith(base)) return req.abort();
            req.continue();
        });
        page.on('pageerror', e => failures.push(e.message));
        await page.goto(base + '/marketplace', { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('.mkt-buy__tab');
        for (const c of cases) {
            console.log('CASE ' + c.category);
            await page.evaluate(cat => document.querySelector('.mkt-buy__tab[data-cat="' + cat + '"]').click(), c.category);
            await page.waitForFunction(name => document.querySelector('.mkt-choice__name')?.textContent === name, {}, c.operator);
            if (c.category === 'PLN') {
                await page.reload({ waitUntil: 'domcontentloaded' });
                await page.waitForFunction(() => document.querySelector('#mktBuyCategory')?.value === 'PLN');
                assert.strictEqual(await page.$eval('#mktBuyTargetLabel', el => el.textContent.trim()), 'ID Pelanggan PLN', 'PLN label remains specific after route reload');
                await page.waitForFunction(name => document.querySelector('.mkt-choice__name')?.textContent === name, {}, c.operator);
            }
            await page.click('.mkt-choice');
            await page.waitForSelector('.mkt-denom');
            await page.click('.mkt-denom');
            const quick = await page.evaluate(() => ({ label: document.querySelector('label[for="mktBuyTarget"]')?.textContent.trim(), placeholder: document.querySelector('#mktBuyTarget')?.placeholder, visible: !document.querySelector('#mktBuyTarget').closest('.mkt-step').hidden, hint: document.querySelector('#mktBuyTargetHint')?.textContent }));
            assert.strictEqual(quick.label, c.label, c.category + ' quick label');
            assert.strictEqual(quick.placeholder, c.placeholder, c.category + ' quick placeholder');
            assert.strictEqual(quick.visible, c.visible !== false, c.category + ' quick visibility');
            assert.strictEqual(await page.$eval('#mktBuyTarget', el => el.value), '', c.category + ' destination reset on category change');
            if (c.kind === 'phone') {
                await page.evaluate(() => { const el = document.querySelector('#mktBuyTarget'); el.value = 'abcdefghij'; el.dispatchEvent(new Event('input', { bubbles: true })); });
                assert.strictEqual(await page.$eval('#mktBuyCta', el => el.disabled), true, c.category + ' invalid phone cannot proceed');
            }
            if (c.visible === false) {
                assert.strictEqual(await page.$eval('#mktBuyCta', b => b.disabled), false, c.category + ' no target required');
                await page.click('#mktBuyCta');
                await page.waitForSelector('#mktCheckoutOverlay.is-visible');
                assert.strictEqual(await page.$eval('#mktCheckoutTargetLabelWrap', el => el.classList.contains('hidden')), true, c.category + ' checkout target hidden');
                await page.click('#mktCheckoutCloseBtn');
                continue;
            }
            await page.evaluate(value => { const input = document.querySelector('#mktBuyTarget'); input.value = value; input.dispatchEvent(new Event('input', { bubbles: true })); }, c.value);
            assert.strictEqual(await page.$eval('#mktBuyCta', b => b.disabled), false, c.category + ' CTA');
            await page.click('#mktBuyCta');
            await page.waitForSelector('#mktCheckoutOverlay.is-visible');
            const checkout = await page.evaluate(() => ({ label: document.querySelector('#mktCheckoutTargetLabel').textContent, placeholder: document.querySelector('#mktCheckoutTarget').placeholder, value: document.querySelector('#mktCheckoutTarget').value }));
            assert.strictEqual(checkout.label, c.label, c.category + ' checkout label');
            assert.strictEqual(checkout.placeholder, c.placeholder, c.category + ' checkout placeholder');
            assert.strictEqual(checkout.value, c.value, c.category + ' handoff');
            await page.click('#mktCheckoutCloseBtn');
        }
        assert.deepStrictEqual(failures, []);
        const artifact = path.join(__dirname, 'artifacts', 'marketplace-destination-pln.png');
        fs.mkdirSync(path.dirname(artifact), { recursive: true });
        await page.evaluate(() => document.querySelector('.mkt-buy__tab[data-cat="PLN"]').click());
        await page.waitForFunction(() => document.querySelector('.mkt-choice__name')?.textContent === 'Token PLN');
        await page.click('.mkt-choice');
        await page.waitForSelector('.mkt-denom');
        await page.click('.mkt-denom');
        await page.evaluate(() => { const input = document.querySelector('#mktBuyTarget'); input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true })); });
        await page.screenshot({ path: artifact, fullPage: false });
        console.log('PASS ' + cases.length + ' product contract cases; quick-buy + checkout, no order; screenshot ' + artifact);
    } finally { await browser.close(); }
})().catch(e => { console.error(e.stack || e); process.exitCode = 1; }).finally(() => server.close());
