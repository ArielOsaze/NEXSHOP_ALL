const puppeteer = require("C:/Users/ariel/Documents/NexShop 1.2/node_modules/puppeteer-core");
const { startPortalFixture } = require("C:/Users/ariel/Documents/NexShop 1.2/regtest/portal-reseller-fixture");

// Audit tata letak menyeluruh: luapan, tumpang tindih, target sentuh,
// teks terlalu kecil, dan elemen yang keluar dari induknya.
const CEK = () => {
    const out = { luapan: [], tumpang: [], kecil: [], target: [], keluar: [] };
    const terlihat = el => {
        const c = getComputedStyle(el);
        if (c.display === "none" || c.visibility === "hidden" || Number(c.opacity) < 0.4) return false;
        const r = el.getBoundingClientRect();
        return r.width > 2 && r.height > 2;
    };

    out.luapan.push(document.documentElement.scrollWidth - window.innerWidth);

    const MENGAPUNG = ".nexshop-cookie-banner, .tv-fab-help, #btnHelp, .pr-help-button";
    const fokus = [...document.querySelectorAll("button, a, input, select, textarea, [role=button]")]
        .filter(terlihat)
        .filter(el => !el.closest(MENGAPUNG));
    const nama = el => (el.tagName.toLowerCase() + "." + (el.className || "").toString().split(" ").slice(0, 2).join(".") + ":" + (el.textContent || "").trim().slice(0, 18));

    // Target sentuh (khusus layar kecil diperiksa nanti di skrip).
    fokus.forEach(el => {
        const r = el.getBoundingClientRect();
        if (r.height < 34 || r.width < 34) out.target.push([nama(el), Math.round(r.width) + "x" + Math.round(r.height)]);
    });

    // Tumpang tindih antar tombol yang berbeda.
    for (let i = 0; i < fokus.length; i++) {
        for (let j = i + 1; j < fokus.length; j++) {
            const a = fokus[i].getBoundingClientRect(), b = fokus[j].getBoundingClientRect();
            if (a.right <= b.left + 2 || b.right <= a.left + 2 || a.bottom <= b.top + 2 || b.bottom <= a.top + 2) continue;
            if (fokus[i].contains(fokus[j]) || fokus[j].contains(fokus[i])) continue;
            const luas = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const tinggi = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (luas * tinggi > 120) out.tumpang.push([nama(fokus[i]), nama(fokus[j]), Math.round(luas * tinggi)]);
        }
    }

    // Teks terlalu kecil.
    const jalan = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const sudah = new Set();
    while (jalan.nextNode()) {
        const el = jalan.currentNode.parentElement;
        if (!el || sudah.has(el) || !terlihat(el)) continue;
        sudah.add(el);
        const t = (el.textContent || "").trim();
        if (!t) continue;
        const uk = parseFloat(getComputedStyle(el).fontSize) || 0;
        if (uk && uk < 11.5) out.kecil.push([nama(el), uk]);
    }

    // Anak yang melebihi induknya (terpotong).
    document.querySelectorAll("#sectionDashboard *, #sectionAuth *").forEach(el => {
        if (!terlihat(el)) return;
        const p = el.parentElement;
        if (!p || !terlihat(p)) return;
        const c = getComputedStyle(p);
        if (c.overflow === "visible" || c.overflowX === "visible") return;
        const a = el.getBoundingClientRect(), b = p.getBoundingClientRect();
        const lebih = Math.max(0, b.left - a.left) + Math.max(0, a.right - b.right);
        if (lebih > 8) out.keluar.push([nama(el), "keluar " + Math.round(lebih) + "px dari " + (p.className || p.tagName).toString().slice(0, 24)]);
    });

    return out;
};

(async () => {
    const f = await startPortalFixture();
    const browser = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: "new",
        args: ["--no-sandbox"]
    });

    const views = ["view-dashboard", "view-products", "view-deposit", "view-mutations", "view-transactions", "view-tiers", "view-api", "view-settings"];
    const ringkas = {};

    for (const lebar of (process.argv[2] === "mobile" ? [390] : [1440])) {
        const p = await browser.newPage();
        await p.evaluateOnNewDocument(() => {
            sessionStorage.setItem("nexshop-reseller-token", "fixture-token");
            sessionStorage.setItem("nexshop-reseller-user", JSON.stringify({ fullname: "Ariel Budi", member_code: "M26001BQCNW46PT" }));
        });
        await p.setViewport({ width: lebar, height: lebar > 700 ? 1000 : 844 });
        await p.goto(f.base + "/portal-reseller", { waitUntil: "networkidle2" });
        await new Promise(r => setTimeout(r, 1300));

        for (const v of views) {
            await p.evaluate(id => document.querySelector(`.tv-nav-link[data-view="${id}"]`)?.click(), v);
            await new Promise(r => setTimeout(r, 350));
            const hasil = await p.evaluate(CEK);
            const masalah = [];
            if (hasil.luapan[0] > 1) masalah.push(`luapan ${hasil.luapan[0]}px`);
            hasil.tumpang.slice(0, 4).forEach(t => masalah.push(`tumpang: ${t[0]} × ${t[1]} (${t[2]}px²)`));
            hasil.target.slice(0, 4).forEach(t => masalah.push(`target <34px: ${t[0]} ${t[1]}`));
            hasil.kecil.slice(0, 4).forEach(t => masalah.push(`font <11.5px: ${t[0]} ${t[1]}px`));
            hasil.keluar.slice(0, 4).forEach(t => masalah.push(`terpotong: ${t[0]} ${t[1]}`));
            if (masalah.length) ringkas[`${lebar} ${v}`] = masalah;
        }
        await p.close();
    }

    await browser.close();
    await new Promise(r => f.server.close(r));

    const total = Object.values(ringkas).reduce((a, v) => a + v.length, 0);
    console.log(JSON.stringify({ totalMasalah: total, ringkas }, null, 1));
})().catch(e => { console.error(e); process.exit(1); });
