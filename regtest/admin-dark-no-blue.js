"use strict";
// Dua hal yang harus DIBUKTIKAN, bukan diklaim:
//   1. Angka kontras yang saya tulis di komentar token tema gelap.
//      Kalau komentarnya bohong, komentar itu lebih buruk dari tidak ada.
//   2. Tidak ada satu pun warna BIRU yang benar-benar dirender di tema gelap.
//      Permintaan pemilik: "tema gelap gabole warna biru". Yang menentukan
//      bukan nilai token, tapi apa yang muncul di layar — termasuk warna
//      hardcoded di style.css yang tidak lewat token.
const puppeteer = require("../nexshop-backend/node_modules/puppeteer-core");
const { startFixtureServer } = require("./admin-redesign-fixture");

// ── rumus WCAG ──
const srgb = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * srgb(r) + 0.7152 * srgb(g) + 0.0722 * srgb(b);
const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
const hex = h => { const s = h.replace("#", ""); return [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16)); };

// Hue dalam HSV: 0-360. Rentang biru yang dimaksud: 190–270 (sian-biru s/d indigo).
// Di bawah 190 = hijau/tosca; di atas 270 = ungu/magenta.
const hue = ([r, g, b]) => {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (d === 0) return null;
    let h;
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    return h < 0 ? h + 360 : h;
};
const sat = ([r, g, b]) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx === 0 ? 0 : (mx - mn) / mx; };

// ── 1. Klaim kontras di komentar ──
const claim = [
    // tema gelap
    ["GELAP --accent vs --bg-panel", "#4ECFB8", "#181818", 9.25],
    ["GELAP --text vs --bg-panel", "#F0F0F0", "#181818", 15.58],
    ["GELAP --text-muted vs --bg-panel", "#B8B8B8", "#181818", 8.95],
    ["GELAP --text-dim vs --bg-panel", "#949494", "#181818", 5.85],
    ["GELAP --line vs --bg-void", "#3D3D3D", "#0F0F0F", 1.76],
    ["GELAP putih di --accent-solid", "#FFFFFF", "#0B7C6F", 5.09],
    // tema terang (aksen digeser ke hue 173)
    ["TERANG --accent vs putih", "#0B7C6F", "#FFFFFF", 5.09],
    ["TERANG putih di --accent-solid", "#FFFFFF", "#0A6B60", 6.39],
];
console.log("── VERIFIKASI KLAIM KONTRAS (tema gelap) ──");
let claimBad = 0;
for (const [label, fg, bg, expected] of claim) {
    const actual = Math.round(ratio(hex(fg), hex(bg)) * 100) / 100;
    const diff = Math.abs(actual - expected);
    // toleransi 0.15 karena pembulatan satu desimal di komentar
    const ok = diff <= 0.15;
    if (!ok) claimBad++;
    console.log(`  ${ok ? "OK  " : "SALAH"} ${label}: klaim ${expected} → hitung ${actual}`);
}

(async () => {
    const f = await startFixtureServer({ role: "admin" });
    const browser = await puppeteer.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: true, args: ["--no-sandbox"]
    });
    try {
        const p = await browser.newPage();
        await p.evaluateOnNewDocument(() => {
            sessionStorage.setItem("nexshop-admin-token", "fixture-only");
            sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
        });
        await p.setViewport({ width: 1440, height: 1000 });

        const found = [];
        for (const view of ["dashboard", "settings", "products", "topup"]) {
            await p.goto(f.base + "/admin/dashboard.html", { waitUntil: "networkidle2" });
            await p.waitForFunction(() => document.querySelector("#adminGateOverlay")?.classList.contains("is-open"), { timeout: 20000 });
            await p.evaluate(() => {
                document.documentElement.dataset.theme = "dark";
                document.documentElement.setAttribute("data-bs-theme", "dark");
            });
            await p.evaluate(v => document.querySelector(`#sidebarNav [data-view="${v}"]`)?.click(), view);
            await new Promise(r => setTimeout(r, 700));

            const hits = await p.evaluate(() => {
                const parse = s => { const v = String(s).match(/[\d.]+/g); return v ? v.slice(0, 3).map(Number) : null; };
                const out = [];
                for (const el of document.querySelectorAll("body *")) {
                    const r = el.getBoundingClientRect();
                    if (!r.width || !r.height) continue;
                    const cs = getComputedStyle(el);
                    for (const prop of ["color", "backgroundColor", "borderTopColor", "borderLeftColor", "outlineColor", "fill", "stroke"]) {
                        const raw = cs[prop];
                        const c = parse(raw);
                        if (!c) continue;
                        if (/rgba?\([^)]*,\s*0\)$/.test(raw) && prop === "backgroundColor") continue;
                        out.push({ prop, rgb: c, raw });
                    }
                }
                return out;
            });

            for (const h of hits) {
                const H = hue(h.rgb), S = sat(h.rgb);
                if (H === null) continue;              // abu-abu: aman
                // Ambang 0.04, bukan 0.12. Tint biru yang paling sering lolos
                // justru yang tipis (mis. #1E1E23 punya saturasi 0.14 tapi
                // tampak netral). Kalau ambangnya longgar, warna seperti
                // #495057 (sat 0.20, hue 210) lolos padahal jelas kebiruan.
                if (S < 0.04) continue;                // praktis netral: aman
                if (H >= 190 && H <= 275) {
                    found.push({ view, prop: h.prop, color: `rgb(${h.rgb.join(",")})`, hue: Math.round(H), sat: Math.round(S * 100) / 100 });
                }
            }
        }

        // dedupe
        const uniq = [...new Map(found.map(x => [x.prop + x.color, x])).values()];
        console.log("\n── PINDAI BIRU DI TEMA GELAP (hue 190–275, saturasi > 0.12) ──");
        if (!uniq.length) {
            console.log("  BERSIH — tidak ada warna biru yang dirender di 4 view.");
        } else {
            for (const u of uniq) console.log(`  BIRU ${u.color} hue=${u.hue} sat=${u.sat} (${u.prop}) di view ${u.view}`);
        }

        const gagal = claimBad + uniq.length;
        console.log(`\nHASIL: klaim salah ${claimBad}, warna biru ${uniq.length} → ${gagal === 0 ? "LULUS" : "GAGAL"}`);
        process.exitCode = gagal === 0 ? 0 : 1;
    } finally {
        await browser.close();
        await new Promise(r => f.server.close(r));
    }
})().catch(e => { console.error(e); process.exitCode = 1 });
