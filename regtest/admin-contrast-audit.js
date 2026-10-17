"use strict";
// Ukur kontras WCAG sebenarnya pada dashboard admin yang sudah di-redesign,
// di tema terang DAN gelap, pada desktop dan mobile.
//
// Yang diukur adalah piksel efektif: warna teks vs warna latar yang benar-benar
// ditumpuk (termasuk alpha), bukan nilai token mentah. Ini menangkap kasus
// "token-nya bagus tapi hasil render-nya tidak" — misalnya teks di atas latar
// semi-transparan, atau teks di dalam kartu yang latarnya berbeda dari dugaan.
const puppeteer = require("../node_modules/puppeteer-core");
const { startFixtureServer } = require("./admin-redesign-fixture");

const VIEWS = ["dashboard", "settings", "products", "topup"];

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

        const report = [];
        for (const theme of ["light", "dark"]) {
            for (const width of [1440, 390]) {
                await p.setViewport({ width, height: width === 390 ? 844 : 1000 });
                await p.goto(f.base + "/admin/dashboard.html", { waitUntil: "networkidle2" });
                await p.waitForFunction(() => document.querySelector("#adminGateOverlay")?.classList.contains("is-open"), { timeout: 20000 });
                await p.evaluate(t => {
                    document.documentElement.dataset.theme = t;
                    document.documentElement.setAttribute("data-bs-theme", t);
                }, theme);
                await new Promise(r => setTimeout(r, 400));

                for (const view of VIEWS) {
                    await p.evaluate(v => document.querySelector(`#sidebarNav [data-view="${v}"]`)?.click(), view);
                    await new Promise(r => setTimeout(r, 500));

                    const weak = await p.evaluate(() => {
                        const rgb = (s) => { const v = String(s).match(/[\d.]+/g); return v ? v.slice(0, 3).map(Number) : null; };
                        const alpha = (s) => {
                            const m = String(s).match(/rgba?\([^)]*?([\d.]+)\)\s*$/);
                            const slash = String(s).match(/\/\s*([\d.]+)\s*\)/);
                            if (slash) return Number(slash[1]);
                            const v = String(s).match(/[\d.]+/g);
                            return v && v.length === 4 ? Number(v[3]) : 1;
                        };
                        const lum = (c) => {
                            const x = c.map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
                            return x[0] * 0.2126 + x[1] * 0.7152 + x[2] * 0.0722;
                        };
                        const mix = (fg, bg, a) => fg.map((v, i) => v * a + bg[i] * (1 - a));
                        const ratioOf = (a, b) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };

                        const out = [];
                        const scope = document.querySelector(".view-section:not(.d-none)");
                        if (!scope) return out;

                        for (const el of scope.querySelectorAll("*")) {
                            if (el.children.length) continue;
                            const text = (el.textContent || "").trim();
                            if (!text) continue;
                            const r = el.getBoundingClientRect();
                            if (!r.width || !r.height) continue;
                            const cs = getComputedStyle(el);
                            if (cs.visibility === "hidden" || cs.display === "none") continue;
                            if (Number(cs.opacity) === 0) continue;
                            if (el.closest("[hidden]")) continue;

                            const fgRaw = rgb(cs.color);
                            if (!fgRaw) continue;
                            const fgA = alpha(cs.color);

                            // Latar efektif: tumpuk semua latar nenek moyang dari
                            // AKAR ke elemen. Urutan lama (elemen -> akar) membuat
                            // latar body yang opak menimpa kartu di atasnya,
                            // sehingga teks putih di header tabel biru dilaporkan
                            // 1.09:1 terhadap kanvas — false positive.
                            const layers = [];
                            let node = el;
                            while (node) {
                                const bcs = getComputedStyle(node);
                                const b = rgb(bcs.backgroundColor);
                                if (b) layers.push([b, alpha(bcs.backgroundColor)]);
                                node = node.parentElement;
                            }
                            let bg = [255, 255, 255];
                            for (let i = layers.length - 1; i >= 0; i--) {
                                const [color, a] = layers[i];
                                bg = mix(color, bg, a);
                            }

                            const fg = fgA < 1 ? mix(fgRaw, bg, fgA) : fgRaw;
                            const ratio = ratioOf(fg, bg);

                            const size = parseFloat(cs.fontSize);
                            const bold = Number(cs.fontWeight) >= 700;
                            // Ambang WCAG: teks besar (>=24px, atau >=18.66px bold) cukup 3:1.
                            const large = size >= 24 || (bold && size >= 18.66);
                            const need = large ? 3 : 4.5;

                            if (ratio < need) {
                                out.push({
                                    tag: el.tagName,
                                    cls: typeof el.className === "string" ? el.className.slice(0, 60) : "",
                                    text: text.slice(0, 40),
                                    ratio: Math.round(ratio * 100) / 100,
                                    need,
                                    size: cs.fontSize,
                                    color: cs.color,
                                    bg: `rgb(${bg.map(Math.round).join(",")})`,
                                });
                            }
                        }
                        return out.sort((a, b) => a.ratio - b.ratio).slice(0, 14);
                    });

                    report.push({ theme, width, view, fails: weak.length, worst: weak.slice(0, 5) });
                }
            }
        }

        const totalFails = report.reduce((n, r) => n + r.fails, 0);
        console.log(JSON.stringify({ totalFails, report }, null, 2));
        process.exitCode = totalFails === 0 ? 0 : 1;
    } finally {
        await browser.close();
        await new Promise(r => f.server.close(r));
    }
})().catch(e => { console.error(e); process.exitCode = 1 });
