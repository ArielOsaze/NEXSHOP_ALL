/*
  CARI TEKS TERPOTONG DI DASHBOARD ADMIN
  ═══════════════════════════════════════════════════════════════════════

  DARI TANGKAPAN LAYAR PEMILIK TOKO, ada beberapa elemen yang terpotong
  di tepi kanan:
    - Panel "SYNC TERAKHIR": angka "10.97" terpotong (mungkin 10.973)
    - Panel "Sinkronisasi supplier": lencana tanggal terpotong di tepi
    - Teks bawah: "8 produk?" dan "n filter sekarang" terpotong di kiri

  Ini diukur langsung di dashboard asli: SEMUA elemen yang isinya lebih
  lebar daripada kotaknya (scrollWidth > clientWidth) -- itulah tanda teks
  terpotong. Juga elemen yang keluar dari layar.

  Diukur pada beberapa lebar layar supaya ketemu di lebar berapa masalahnya
  muncul.
*/

const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const puppeteer = require(path.join(ROOT, "node_modules", "puppeteer-core"));
const fixture = require(path.join(ROOT, "regtest", "admin-redesign-fixture.js"));
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((p) => fs.existsSync(p));

const LEBAR = [1920, 1600, 1440, 1280, 1100, 992, 900, 820, 768];

(async () => {
    const { server, base } = await fixture.startFixtureServer({ port: 0, role: "admin" });
    const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox", "--disable-dev-shm-usage"] });

    try {
        for (const w of LEBAR) {
            const page = await browser.newPage();
            await page.setViewport({ width: w, height: 900 });

            await page.evaluateOnNewDocument(() => {
                sessionStorage.setItem("nexshop-admin-token", "fixture-only");
                sessionStorage.setItem("nexshop_admin_pin_trusted", "1");
            });

            await page.goto(base + "/admin/dashboard.html", { waitUntil: "networkidle2", timeout: 60000 });
            await new Promise((r) => setTimeout(r, 5000));

            const r = await page.evaluate(() => {
                const masalah = [];

                // 1. Teks terpotong: scrollWidth > clientWidth (isi lebih lebar dari kotak)
                document.querySelectorAll("*").forEach((el) => {
                    const cs = getComputedStyle(el);
                    if (cs.display === "none" || cs.visibility === "hidden") return;
                    if (el.children.length > 0 && !cs.textOverflow.includes("ellipsis")) return;

                    const potongMendatar = el.scrollWidth > el.clientWidth + 3;
                    const potongTegak = el.scrollHeight > el.clientHeight + 3;

                    if (potongMendatar && el.clientWidth > 0) {
                        const teks = (el.textContent || "").replace(/\s+/g, " ").trim();
                        if (!teks || teks.length < 2) return;
                        const r2 = el.getBoundingClientRect();
                        if (r2.width < 20 || r2.height < 8) return;
                        masalah.push({
                            jenis: "teks terpotong",
                            tag: el.tagName.toLowerCase(),
                            id: el.id || "",
                            kelas: (el.className || "").toString().trim().split(/\s+/).slice(0, 3).join(" ").slice(0, 40),
                            teks: teks.slice(0, 56),
                            perlu: el.scrollWidth,
                            ada: el.clientWidth,
                            kurang: el.scrollWidth - el.clientWidth,
                            overflow: cs.overflow + "/" + cs.overflowX,
                            whiteSpace: cs.whiteSpace,
                            posisi: { kiri: Math.round(r2.left), kanan: Math.round(r2.right), lebar: Math.round(r2.width) }
                        });
                    }
                });

                // 2. Elemen yang keluar dari layar (kanan)
                const keluarKanan = [];
                document.querySelectorAll("*").forEach((el) => {
                    const cs = getComputedStyle(el);
                    if (cs.display === "none" || cs.visibility === "hidden") return;
                    if (cs.position === "fixed") return;
                    const r2 = el.getBoundingClientRect();
                    if (r2.width < 30 || r2.height < 15) return;
                    if (r2.right > window.innerWidth + 2 && r2.left < window.innerWidth) {
                        const teks = (el.textContent || "").replace(/\s+/g, " ").trim();
                        if (!teks) return;
                        keluarKanan.push({
                            tag: el.tagName.toLowerCase(),
                            id: el.id || "",
                            kelas: (el.className || "").toString().trim().split(/\s+/).slice(0, 3).join(" ").slice(0, 40),
                            teks: teks.slice(0, 46),
                            lewatBerapa: Math.round(r2.right - window.innerWidth),
                            lebar: Math.round(r2.width)
                        });
                    }
                });

                return {
                    masalah: masalah.sort((a, b) => b.kurang - a.kurang).slice(0, 14),
                    keluarKanan: keluarKanan.slice(0, 8),
                    gulirMendatar: document.documentElement.scrollWidth > document.documentElement.clientWidth,
                    scrollWidth: document.documentElement.scrollWidth,
                    clientWidth: document.documentElement.clientWidth
                };
            });

            console.log(`\n  ══════════════════════════════════════════════════════════════`);
            console.log(`  LAYAR ${w}px`);
            console.log(`  ══════════════════════════════════════════════════════════════`);
            console.log(`     gulir mendatar: ${r.gulirMendatar ? `❌ YA (${r.scrollWidth} vs ${r.clientWidth}, lebih ${r.scrollWidth - r.clientWidth}px)` : "✅ tidak"}`);

            if (r.masalah.length) {
                console.log(`\n     TEKS TERPOTONG (${r.masalah.length}):`);
                r.masalah.slice(0, 8).forEach((m) => {
                    console.log(`       ❌ <${m.tag}${m.id ? " id=" + m.id : ""} class="${m.kelas}">`);
                    console.log(`          "${m.teks}"`);
                    console.log(`          perlu ${m.perlu}px, ada ${m.ada}px (kurang ${m.kurang}px)  overflow:${m.overflow}  white-space:${m.whiteSpace}`);
                });
            } else {
                console.log(`\n     ✅ tidak ada teks terpotong`);
            }

            if (r.keluarKanan.length) {
                console.log(`\n     KELUAR LAYAR (kanan):`);
                r.keluarKanan.forEach((k) => console.log(`       ❌ <${k.tag}${k.id ? " id=" + k.id : ""} class="${k.kelas}"> lewat ${k.lewatBerapa}px  "${k.teks}"`));
            }

            await page.close();
        }
    } finally {
        await browser.close();
        server.close();
    }
})().catch((e) => { console.log("  ❌ " + e.message); process.exit(1); });
