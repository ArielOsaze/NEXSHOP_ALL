/*
  UJI AKHIR: apakah login BENAR-BENAR BISA DIPAKAI?

  Ini inti keluhan aslinya. Rantai masalahnya dulu:
    widget Turnstile tidak render
      -> token kosong
        -> server MENOLAK semua login
          -> user tidak bisa masuk sama sekali

  Yang diuji sekarang (TANPA kredensial asli):
    1. Form login admin bisa DIKIRIM (tidak diblokir di sisi klien).
    2. Pesan yang diterima adalah pesan dari SERVER (mis. "Email atau
       password salah") -- BUKAN "Verifikasi keamanan gagal". Kalau server
       menjawab soal kredensial, artinya jalur login TERBUKA dan verifikasi
       tidak lagi memblokir.
    3. Portal reseller sama.
    4. Halaman publik /login juga.
    5. Tidak ada error JS di halaman.

  Kredensial yang dipakai SENGAJA SALAH -- kita hanya ingin tahu pesan apa
  yang keluar, bukan untuk masuk.
*/

const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((p) => fs.existsSync(p));
const puppeteer = require(path.join(ROOT, "node_modules", "puppeteer-core"));

const UJI = [
    {
        nama: "ADMIN LOGIN",
        url: "https://nexshop.cloud/admin/login",
        isi: async (page) => {
            await page.type("#email", "uji-bukan-akun@contoh.test", { delay: 12 });
            await page.type("#password", "KataSandiUji123!", { delay: 12 });
            await page.click('button[type="submit"]');
        },
        pesan: "#loginError"
    },
    {
        nama: "PORTAL RESELLER",
        url: "https://nexshop.cloud/portal-reseller",
        isi: async (page) => {
            await page.type("#loginEmail", "uji-bukan-akun@contoh.test", { delay: 12 });
            await page.type("#loginPassword", "KataSandiUji123!", { delay: 12 });
            await page.click('#formResellerLogin button[type="submit"]');
        },
        pesan: "#loginErrorMsg, #loginError, .auth-error"
    },
    {
        nama: "/login PUBLIK",
        url: "https://nexshop.cloud/login",
        isi: async (page) => {
            // ID yang benar: #email, #password, #loginButton (bukan <button type=submit>)
            await page.type("#email", "uji-bukan-akun@contoh.test", { delay: 12 });
            await page.type("#password", "KataSandiUji123!", { delay: 12 });
            await page.click("#loginButton");
        },
        pesan: "#loginStatus, #loginError, .auth-error, [role='alert']"
    }
];

(async () => {
    if (!CHROME) { console.log("  Chrome tidak ada -- dilewati"); return; }
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: "new",
        args: ["--no-sandbox", "--disable-setuid-sandbox"]
    });
    let lulus = 0, gagal = 0;
    try {
        for (const u of UJI) {
            const page = await browser.newPage();
            await page.setViewport({ width: 1440, height: 900 });
            const errorJs = [];
            page.on("pageerror", (e) => errorJs.push(String(e.message).slice(0, 90)));
            page.on("console", (m) => { if (m.type() === "error") errorJs.push("console: " + m.text().slice(0, 80)); });

            await page.goto(u.url, { waitUntil: "domcontentloaded", timeout: 60000 });
            await new Promise((r) => setTimeout(r, 5000));

            console.log("\n  ── " + u.nama + " ──");
            try {
                await u.isi(page);
                await new Promise((r) => setTimeout(r, 6000));
            } catch (e) {
                console.log("    ⚠ form tidak bisa diisi: " + String(e.message).slice(0, 70));
            }

            const h = await page.evaluate((sel) => {
                const els = [...document.querySelectorAll(sel)];
                const teks = els.map((e) => (e.innerText || e.textContent || "").trim()).filter(Boolean);
                return { pesan: teks, semua: document.body.innerText.slice(0, 400) };
            }, u.pesan);

            const gabung = (h.pesan.join(" | ") || "").toLowerCase();
            const body = h.semua.toLowerCase();

            const blokirVerifikasi = /verifikasi keamanan (gagal|tidak valid)|captcha|turnstile.*(wajib|harus)/i.test(gabung);
            const soalKredensial = /email atau password|password salah|kredensial|tidak ditemukan|salah\./i.test(gabung) || /email atau password/i.test(body);
            const pesanJelas = /tidak dapat dimuat.*tetap bisa masuk|tetap bisa masuk/i.test(gabung + body);

            console.log("    pesan   : " + (h.pesan.join(" | ").slice(0, 130) || "(tidak ada pesan)"));
            console.log("    error JS: " + (errorJs.length ? errorJs.slice(0, 2).join(" ; ") : "0"));

            if (blokirVerifikasi && !pesanJelas) {
                console.log("    ❌ GAGAL -- login DIBLOKIR oleh verifikasi");
                gagal++;
            } else if (soalKredensial) {
                console.log("    ✅ LULUS -- server menjawab soal kredensial, jalur login TERBUKA");
                lulus++;
            } else if (pesanJelas) {
                console.log("    ✅ LULUS -- verifikasi tidak tersedia TAPI user diberi tahu & tetap bisa lanjut");
                lulus++;
            } else {
                console.log("    ⚠ TIDAK JELAS -- periksa manual");
                gagal++;
            }
            await page.close();
        }
    } finally {
        await browser.close();
    }
    console.log("\n  ═══════════════════════════════");
    console.log("  LULUS: " + lulus + "   PERLU DIPERIKSA: " + gagal);
    console.log("  ═══════════════════════════════\n");
})();
