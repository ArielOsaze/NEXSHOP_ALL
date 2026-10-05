/* Verifikasi di PRODUKSI: metode Saldo Deposit Tokcer di alur topup.
 *
 * YANG DIPERIKSA
 *   1. script.js produksi benar-benar memuat metode + penjaganya.
 *   2. index.html produksi memakai cache-buster yang baru (kalau tidak,
 *      pengunjung masih memakai script.js lama dari cache dan tidak akan
 *      pernah melihat fiturnya).
 *   3. Di browser nyata sebagai PENGUNJUNG BIASA: metode tidak muncul.
 *   4. Di browser nyata sebagai pemilik: metode muncul + field PIN ada.
 *
 * Untuk nomor 4, sesi pemilik tidak bisa dipalsukan dari luar (dan memang
 * tidak boleh). Jadi yang diperiksa adalah bahwa kode penjaganya benar-benar
 * sampai ke produksi dan berperilaku benar saat diberi data pemilik di
 * halaman produksi - tanpa menyentuh server.
 */
const https = require("https");
const fs = require("fs");
const path = require("path");
const puppeteer = require(path.join(__dirname, "..", "..", "nexshop-backend", "node_modules", "puppeteer-core"));

const chrome = ["C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"].find(fs.existsSync);

function ambil(jalur) {
    return new Promise((resolve) => {
        https.get({ hostname: "nexshop.cloud", path: jalur, timeout: 45000 }, (res) => {
            let b = "";
            res.on("data", (c) => (b += c));
            res.on("end", () => resolve({ status: res.statusCode, body: b, len: b.length }));
        }).on("error", (e) => resolve({ status: 0, body: "", len: 0, err: String(e).slice(0, 50) }));
    });
}

(async () => {
    let gagal = 0;
    const cek = (nama, benar) => { console.log(`  ${benar ? "BENAR" : "SALAH"}  ${nama}`); if (!benar) gagal++; };

    /* ── 1 & 2: aset produksi ── */
    console.log("════════ ASET PRODUKSI ════════");
    const js = await ambil("/script.js");
    cek("script.js tersedia", js.status === 200 && js.len > 100000);
    cek("memuat DIRECT_TOKOVOUCHER_METHOD", js.body.includes("DIRECT_TOKOVOUCHER_METHOD"));
    cek("memuat canUseDirectTokoVoucherDeposit", js.body.includes("canUseDirectTokoVoucherDeposit"));
    cek("memuat paymentMethodsFor", js.body.includes("paymentMethodsFor"));
    cek("menembak endpoint direct-tokovoucher", js.body.includes("/topup/direct-tokovoucher"));
    cek("TIDAK lagi memanggil closeModal(", !/closeModal\(/.test(js.body.replace(/\/\*[\s\S]*?\*\//g, "")));
    cek("memakai closeGameDetail(", js.body.includes("closeGameDetail();"));

    const html = await ambil("/");
    const m = html.body.match(/script\.js\?v=([^"']+)/);
    console.log("  cache-buster script.js di produksi:", m ? m[1] : "(tidak ditemukan)");
    cek("cache-buster diperbarui (bukan 20260916)", !!m && !m[1].includes("20260916"));

    /* ── 3: pengunjung biasa di browser nyata ── */
    console.log("\n════════ BROWSER: PENGUNJUNG BIASA ════════");
    const browser = await puppeteer.launch({ headless: true, executablePath: chrome, protocolTimeout: 240000, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
    {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 1000 });
        await page.goto("https://nexshop.cloud/", { waitUntil: "networkidle2", timeout: 120000 });
        await new Promise((r) => setTimeout(r, 3500));

        const out = await page.evaluate(() => {
            const daftar = typeof paymentMethodsFor === "function"
                ? paymentMethodsFor(typeof currentUser !== "undefined" ? currentUser : null).map((x) => x.id)
                : ["(fungsi tidak ada)"];
            return {
                daftar,
                boleh: typeof canUseDirectTokoVoucherDeposit === "function"
                    ? canUseDirectTokoVoucherDeposit(typeof currentUser !== "undefined" ? currentUser : null) : null,
                pinAda: !!document.getElementById("checkoutDirectTvPin")
            };
        });
        console.log("  metode tampil:", out.daftar.join(", "));
        cek("pengunjung biasa TIDAK melihat tokovoucher_deposit", !out.daftar.includes("tokovoucher_deposit"));
        cek("pengunjung biasa tidak boleh memakainya", out.boleh === false);
        cek("tidak ada field PIN di DOM pengunjung", out.pinAda === false);

        /* ── 4: penjaga diberi data pemilik, di halaman produksi ── */
        console.log("\n════════ PENJAGA DIBERI DATA PEMILIK (di halaman produksi) ════════");
        const sebagaiPemilik = await page.evaluate(() => {
            const pemilik = { id: 1, fullname: "Ariel Budi", email: "nexshop.my.id@gmail.com", role: "admin" };
            const bukanPemilik = [
                { nama: "customer biasa", u: { id: 2, fullname: "Budi", email: "budi@x.test", role: "customer" } },
                { nama: "staff", u: { id: 4, fullname: "Staff", email: "staff@x.test", role: "staff" } },
                { nama: "admin lain", u: { id: 5, fullname: "Admin Lain", email: "lain@x.test", role: "admin" } },
                { nama: "id sama, email beda", u: { id: 1, fullname: "Ariel Budi", email: "lain@x.test", role: "admin" } },
                { nama: "id sama, nama beda", u: { id: 1, fullname: "Nama Lain", email: "nexshop.my.id@gmail.com", role: "admin" } },
                { nama: "tanpa user", u: null }
            ];
            const f = typeof canUseDirectTokoVoucherDeposit === "function" ? canUseDirectTokoVoucherDeposit : null;
            if (!f) return { error: "fungsi tidak ada" };
            return {
                pemilik: f(pemilik),
                metodePemilik: typeof paymentMethodsFor === "function" ? paymentMethodsFor(pemilik).map((x) => x.id) : [],
                lainnya: bukanPemilik.map((x) => ({ nama: x.nama, boleh: f(x.u) }))
            };
        });

        if (sebagaiPemilik.error) {
            cek("fungsi penjaga ada di produksi", false);
        } else {
            cek("pemilik boleh memakainya", sebagaiPemilik.pemilik === true);
            cek("metode muncul untuk pemilik", sebagaiPemilik.metodePemilik.includes("tokovoucher_deposit"));
            for (const l of sebagaiPemilik.lainnya) {
                cek(`${l.nama} TIDAK boleh`, l.boleh === false);
            }
        }

        await page.close();
    }

    await browser.close();

    console.log("\n" + (gagal === 0 ? "SEMUA BENAR - fitur ada dan tidak bocor ke umum" : `${gagal} PEMERIKSAAN GAGAL`));
    process.exit(gagal === 0 ? 0 : 1);
})().catch((e) => { console.error(e.stack || e); process.exit(2); });
