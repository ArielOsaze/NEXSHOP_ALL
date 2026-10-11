/*
  UJI PORTAL PADA BANYAK UKURAN LAYAR
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO:
    "ini juga masih banyak yg ga rapi ... poisisnya ga sesuai ga imbang"

  PADA GAMBAR YANG DIKIRIM, terlihat panel kiri TERPOTONG di tepi layar:
      "...tuk jualan di toko atau..."
      "...ra langsung berlaku..."
      "...ashboard."
      "...ual"
  Teks-teks itu terpotong di KIRI, artinya halaman meluber ke luar layar.

  Tapi pengukuran di lebar 1440px menunjukkan "meluber 0". Kemungkinan
  pemilik toko membuka di jendela yang LEBIH SEMPIT.

  Karena itu halaman diuji di BANYAK lebar: 1440, 1366, 1280, 1024, 820, 390.
  Yang diperiksa:
    - apakah ada elemen keluar batas layar (meluber)
    - apakah ada teks terpotong
    - apakah tata letak tetap seimbang
*/

const puppeteer = require("puppeteer-core");
const fs = require("fs");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = "https://nexshop.cloud";

const LEBAR = [
    { w: 1440, h: 900, nama: "Laptop besar" },
    { w: 1366, h: 768, nama: "Laptop umum" },
    { w: 1280, h: 800, nama: "Laptop kecil" },
    { w: 1024, h: 768, nama: "Tablet lebar" },
    { w: 820, h: 1180, nama: "Tablet" },
    { w: 390, h: 844, nama: "Ponsel" }
];

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--hide-scrollbars"]
    });

    for (const tab of ["masuk", "daftar"]) {
        console.log(`\n\n  ${"═".repeat(62)}`);
        console.log(`  ══ PORTAL RESELLER — TAB ${tab.toUpperCase()}`);
        console.log(`  ${"═".repeat(62)}`);

        for (const L of LEBAR) {
            const page = await browser.newPage();
            await page.setViewport({ width: L.w, height: L.h });

            try {
                await page.goto(`${BASE}/portal-reseller`, { waitUntil: "networkidle2", timeout: 45000 });
                await new Promise((r) => setTimeout(r, 1800));

                await page.evaluate(() => {
                    document.querySelectorAll("button, a").forEach((el) => {
                        const t = (el.textContent || "").trim().toLowerCase();
                        if (["terima semua", "hanya esensial"].includes(t)) { try { el.click(); } catch (e) {} }
                    });
                });
                await new Promise((r) => setTimeout(r, 700));

                if (tab === "daftar") {
                    await page.evaluate(() => {
                        for (const el of document.querySelectorAll("button, a, [role='tab'], div[onclick]")) {
                            const t = (el.textContent || "").trim().toLowerCase();
                            if (t.includes("daftar baru") || t.includes("kyc")) { el.click(); return; }
                        }
                    });
                    await new Promise((r) => setTimeout(r, 2200));
                }

                const h = await page.evaluate(() => {
                    const tampil = (el) => {
                        const r = el.getBoundingClientRect();
                        const g = getComputedStyle(el);
                        return r.width > 4 && r.height > 4 && g.display !== "none" && g.visibility !== "hidden";
                    };

                    // Elemen yang keluar batas
                    const keluar = [];
                    for (const el of [...document.querySelectorAll("div, section, p, h1, h2, h3, span, li, form, aside, img")]) {
                        if (!tampil(el)) continue;
                        const r = el.getBoundingClientRect();
                        if (r.width < 40 || r.height < 12) continue;
                        if (r.left < -1 || r.right > window.innerWidth + 1) {
                            const teks = (el.innerText || "").trim().replace(/\s+/g, " ").slice(0, 46);
                            keluar.push({
                                kelas: String(el.className || "").slice(0, 44),
                                kiri: Math.round(r.left), kanan: Math.round(r.right),
                                lebar: Math.round(r.width),
                                teks
                            });
                        }
                    }

                    // Teks yang terpotong (scrollWidth > clientWidth, atau ellipsis)
                    const terpotong = [];
                    for (const el of [...document.querySelectorAll("p, h1, h2, h3, h4, span, li, label, td, th, div")]) {
                        if (!tampil(el)) continue;
                        const g = getComputedStyle(el);
                        if (el.children.length > 0 && !(el.innerText || "").trim()) continue;

                        const t = (el.innerText || "").trim();
                        if (t.length < 12) continue;

                        const terpotongCSS = g.textOverflow === "ellipsis" &&
                            el.scrollWidth > el.clientWidth + 2;
                        const meluberIsi = el.scrollWidth > el.clientWidth + 4 && g.overflow !== "visible";

                        if (terpotongCSS || meluberIsi) {
                            terpotong.push({
                                kelas: String(el.className || "").slice(0, 40),
                                teks: t.slice(0, 44),
                                tampil: el.clientWidth, perlu: el.scrollWidth
                            });
                        }
                    }

                    // Kolom tidak seimbang
                    const kolom = [];
                    for (const el of [...document.querySelectorAll("div, section")]) {
                        const g = getComputedStyle(el);
                        if (g.display !== "grid" && g.display !== "flex") continue;
                        if (!tampil(el)) continue;
                        const r = el.getBoundingClientRect();
                        if (r.width < 300) continue;
                        const anak = [...el.children].filter(tampil);
                        if (anak.length < 2) continue;
                        const lebarAnak = anak.map((a) => Math.round(a.getBoundingClientRect().width));
                        const sisa = Math.round(r.width - lebarAnak.reduce((s, x) => s + x, 0));
                        if (sisa > 80) kolom.push({ kelas: String(el.className || "").slice(0, 42), wadah: Math.round(r.width), lebarAnak, sisa });
                    }

                    // Apakah tata letak jadi satu kolom (menumpuk) di layar sempit
                    const layout = document.querySelector(".tv-auth-layout, .tv-guest-auth-wrap");
                    const gayaLayout = layout ? getComputedStyle(layout.parentElement || layout).display : "?";

                    return {
                        keluar: keluar.slice(0, 6),
                        jumlahKeluar: keluar.length,
                        terpotong: terpotong.slice(0, 6),
                        jumlahTerpotong: terpotong.length,
                        kolom: kolom.slice(0, 5),
                        gulirMendatar: document.documentElement.scrollWidth > window.innerWidth + 2,
                        lebarDokumen: document.documentElement.scrollWidth,
                        layout: gayaLayout
                    };
                });

                const tanda = (h.jumlahKeluar > 0 || h.gulirMendatar || h.jumlahTerpotong > 0) ? "❌" : "✅";
                console.log(`\n  ${tanda} ${String(L.w).padStart(4)}px  ${L.nama}`);
                console.log(`     gulir mendatar : ${h.gulirMendatar ? "ADA ❌" : "tidak ✅"}   (dokumen ${h.lebarDokumen}px)`);
                console.log(`     elemen keluar  : ${h.jumlahKeluar}`);
                h.keluar.slice(0, 3).forEach((k) =>
                    console.log(`        kiri ${String(k.kiri).padStart(5)} kanan ${String(k.kanan).padStart(5)}  "${k.teks.slice(0, 40)}"  <${k.kelas}>`));
                console.log(`     teks terpotong : ${h.jumlahTerpotong}`);
                h.terpotong.slice(0, 3).forEach((t) =>
                    console.log(`        tampil ${t.tampil}px, perlu ${t.perlu}px  "${t.teks.slice(0, 36)}"`));
                if (h.kolom.length) {
                    console.log(`     kolom berongga : ${h.kolom.length}`);
                    h.kolom.slice(0, 2).forEach((k) =>
                        console.log(`        wadah ${k.wadah}px, sisa ${k.sisa}px  [${k.lebarAnak.join(" + ")}]`));
                }

                if (L.w === 1366 || L.w === 390) {
                    const nama2 = `tmp/PORTAL-${tab}-${L.w}.png`;
                    await page.screenshot({ path: nama2 });
                    console.log(`        📷 ${nama2}`);
                }
            } catch (e) {
                console.log(`  ❌ ${L.w}px -- ${e.message.slice(0, 60)}`);
            }

            await page.close();
        }
    }

    await browser.close();
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
