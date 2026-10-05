/* Buktikan submit memakai endpoint yang BENAR + mengirim PIN.
 *
 * YANG PALING PENTING DI SINI
 *   Kalau permintaan "Saldo Deposit Tokcer" nyasar ke /api/topup (bukan
 *   /api/topup/direct-tokovoucher), backend akan membuat pesanan yang
 *   MENUNGGU PEMBAYARAN padahal pembeli mengira sudah dibayar dari saldo
 *   deposit. Jadi endpoint-nya harus dibuktikan, bukan diasumsikan.
 *
 * TIGA KASUS
 *   1. Pemilik + PIN diisi    -> POST ke /topup/direct-tokovoucher, body memuat security_pin
 *   2. Pemilik tanpa PIN      -> TIDAK ada permintaan sama sekali, muncul pesan
 *   3. Customer memaksa metode -> TIDAK ada permintaan sama sekali
 */
const fs = require("fs");
const path = require("path");
const http = require("http");
const puppeteer = require(path.join(__dirname, "..", "..", "nexshop-backend", "node_modules", "puppeteer-core"));

const chrome = ["C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"].find(fs.existsSync);
const FRONTEND = path.join(__dirname, "..", "..", "nexshop-frontend");
const PORT = 3000;

const CSP = [
    "default-src 'self'",
    "script-src 'self' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://challenges.cloudflare.com",
    "script-src-attr 'none'",
    "style-src-elem 'self' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com 'unsafe-inline'",
    "style-src-attr 'none'",
    "font-src 'self' data: https://cdn.jsdelivr.net https://cdnjs.cloudflare.com",
    "img-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'"
].join("; ");

const PRODUK = [{
    id: 1, kode_produk: "ML86", nama: "Mobile Legends 86 Diamond", kategori: "Gaming",
    harga_jual: 25000, butuh_server_id: false, target_kind: "player_id",
    order_category: "game", operator_logo: null, item_icon: null, sort_order: 0,
    checkout_contract: { version: "tokovoucher-v1", target: { visible: true, required: true }, server_id: { required: false } }
}];

(async () => {
    let peranAktif = "pemilik";
    const permintaan = [];

    const server = http.createServer((req, res) => {
        const u = new URL(req.url, "http://localhost");
        if (u.pathname.startsWith("/api/")) {
            const p = u.pathname.replace(/^\/api/, "");
            let body = "";
            req.on("data", (c) => (body += c));
            req.on("end", () => {
                permintaan.push({ metode: req.method, jalur: p, body: body.slice(0, 400) });

                if (p === "/topup/direct-tokovoucher") {
                    res.writeHead(201, { "Content-Type": "application/json" });
                    return res.end(JSON.stringify({ message: "diproses", order_id: "TPDIRECT001", payment_method: "tokovoucher_deposit", status: "processing" }));
                }
                if (p === "/topup") {
                    res.writeHead(200, { "Content-Type": "application/json" });
                    return res.end(JSON.stringify({ message: "order biasa", order_id: "TPBIASA001", paymentUrl: "https://contoh.test/bayar" }));
                }

                const user = peranAktif === "pemilik"
                    ? { id: 1, fullname: "Ariel Budi", email: "nexshop.my.id@gmail.com", role: "admin", has_verified_phone: true, phone: "6287792634063" }
                    : { id: 2, fullname: "Budi Pembeli", email: "budi@contoh.test", role: "customer", has_verified_phone: true, phone: "628111111111" };

                const MOCK = {
                    "/users/me": { user },
                    "/topup/catalog/games": { items: [{ slug: "mobile-legends", name: "Mobile Legends", logo: null, product_count: 1, min_price: 25000 }], total: 1, has_more: false },
                    "/topup/catalog/group/game/slug/mobile-legends/products": { products: PRODUK, operator: "Mobile Legends", category: "Gaming" },
                    "/topup/products": PRODUK,
                    "/wallet/me": { balance: 0 },
                    "/settings/store": { store_name: "NexShop", contact_whatsapp: "6287792634063" },
                    "/topup/check-nickname": { valid: true, nickname: "Pemain Uji" }
                };
                const hit = Object.keys(MOCK).find((k) => p === k || p.startsWith(k));
                res.writeHead(200, { "Content-Type": "application/json" });
                return res.end(JSON.stringify(hit ? MOCK[hit] : { success: true, data: [], items: [] }));
            });
            return;
        }
        let f = decodeURIComponent(u.pathname);
        if (f === "/" || f === "") f = "/index.html";
        const full = path.join(FRONTEND, f);
        if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) return res.writeHead(404).end();
        const e = path.extname(full);
        const t = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp", ".png": "image/png", ".ico": "image/x-icon", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf" };
        const hdr = { "Content-Type": t[e] || "application/octet-stream" };
        if (e === ".html") hdr["Content-Security-Policy"] = CSP;
        res.writeHead(200, hdr).end(fs.readFileSync(full));
    });
    await new Promise((r) => server.listen(PORT, r));

    const browser = await puppeteer.launch({ headless: true, executablePath: chrome, protocolTimeout: 180000, args: ["--no-sandbox", "--disable-dev-shm-usage"] });

    for (const kasus of ["pemilik_dengan_pin", "pemilik_tanpa_pin", "customer_memaksa"]) {
        peranAktif = kasus.startsWith("pemilik") ? "pemilik" : "customer";
        permintaan.length = 0;

        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 1000 });
        await page.goto(`http://localhost:${PORT}/`, { waitUntil: "domcontentloaded" });
        await page.evaluate((peran) => {
            localStorage.setItem("nexshop-public-token", "token-uji");
            localStorage.setItem("nexshop_user", JSON.stringify({ id: peran === "pemilik" ? 1 : 2 }));
            localStorage.setItem("nexshop_cookie_consent", "v1.all");
        }, peranAktif);
        await page.goto(`http://localhost:${PORT}/`, { waitUntil: "networkidle2", timeout: 90000 });
        await new Promise((r) => setTimeout(r, 2500));

        /* Siapkan state wizard langsung, lalu jalankan submit handler-nya. */
        const hasil = await page.evaluate(async (kasus) => {
            if (typeof refreshCurrentUserProfile === "function") {
                try { await refreshCurrentUserProfile(); } catch { /* ignore */ }
            }

            /* Isi state minimal supaya submit bisa berjalan. */
            twState.product = { kode_produk: "ML86", checkout_contract: { target: { visible: true, required: true }, server_id: { required: false } } };
            twState.userId = "12345678";
            twState.serverId = "";
            twState.needsNominal = false;
            twState.nominal = null;
            twState.promo = null;
            twState.payment = "tokovoucher_deposit";
            twState.vaBank = "bca";
            twState.step = 2;

            /* Buka langkah 2 supaya field PIN dirender. */
            if (typeof goToTwStep === "function") goToTwStep(2);
            await new Promise((r) => setTimeout(r, 400));




            /* Pengiriman terjadi di LANGKAH 3: langkah 2 hanya memilih metode,
             * lalu tombol "Lanjut" memindahkan ke langkah 3 dan tombol yang
             * sama berubah jadi "Bayar Sekarang". Jadi harus dua kali klik -
             * persis seperti yang dilakukan pengguna. */
            const btn = document.getElementById("twNextBtn");
            if (btn) btn.click();                 // step 2 -> 3
            await new Promise((r) => setTimeout(r, 600));
            /* Centang konfirmasi HARUS dilakukan setelah masuk langkah 3.
             * goToTwStep(3) merender ulang bagian pembayaran, dan render itu
             * mengganti isi grid - termasuk menghapus centang yang dipasang
             * sebelum perpindahan. Persis seperti pengguna: pindah dulu,
             * baru centang. */
            /* PIN diisi DI SINI: field-nya baru tergambar setelah langkah 3,
             * dan render itulah yang menghapus nilai yang diisi sebelumnya.
             * Urutan ini sama dengan pengguna sungguhan: pindah ke langkah 3,
             * isi PIN, lalu tekan Bayar. */
            const pinEl = document.getElementById("checkoutDirectTvPin");
            if (pinEl && kasus === "pemilik_dengan_pin") pinEl.value = "999888";

            const cek = document.getElementById("twConfirmCheck");
            if (cek) cek.checked = true;

            const btn2 = document.getElementById("twNextBtn");
            if (btn2) btn2.click();               // step 3 -> kirim
            await new Promise((r) => setTimeout(r, 2500));

            /* Laporkan keadaan sebenarnya supaya kegagalan bisa dilacak,
               bukan ditebak. */
            const jejak = {
                step: typeof twState !== "undefined" ? twState.step : null,
                payment: typeof twState !== "undefined" ? twState.payment : null,
                confirmChecked: !!document.getElementById("twConfirmCheck")?.checked,
                errorStep3: (document.getElementById("twStep3Error")?.textContent || "").trim(),
                btnText: document.getElementById("twNextBtn")?.textContent?.trim() || "",
                fungsiSubmitAda: typeof submitTopupOrder === "function"
            };

            return {
                pinAda: !!document.getElementById("checkoutDirectTvPin"),
                errorText: (document.getElementById("twStep1Error")?.textContent || "").trim(),
                pesanError: (document.querySelector("#twStep2Error")?.textContent || "").trim(),
                jejak
            };
        }, kasus);

        await new Promise((r) => setTimeout(r, 1200));

        const keDirect = permintaan.filter((p) => p.jalur === "/topup/direct-tokovoucher");
        const keBiasa = permintaan.filter((p) => p.jalur === "/topup");

        console.log(`\n════════ KASUS: ${kasus} ════════`);
        console.log("  field PIN ada       :", hasil.pinAda);
        console.log("  POST /direct-tokovoucher:", keDirect.length);
        console.log("  POST /topup (biasa)     :", keBiasa.length);
        if (keDirect.length) {
            let b = {};
            try { b = JSON.parse(keDirect[0].body); } catch { /* ignore */ }
            console.log("  body: kode_produk =", b.kode_produk, "| payment_method =", b.payment_method, "| security_pin =", b.security_pin ? "(terisi)" : "(kosong)");
        }
        console.log("  pesan error ditampilkan :", hasil.errorText || hasil.pesanError || "(tidak ada)");
        console.log("  jejak state             :", JSON.stringify(hasil.jejak));

        /* Penilaian. */
        if (kasus === "pemilik_dengan_pin") {
            const ok = keDirect.length === 1 && keBiasa.length === 0 && /"security_pin":"999888"/.test(keDirect[0].body);
            console.log("  ->", ok ? "BENAR: endpoint tepat + PIN terkirim" : "SALAH");
        } else {
            const ok = keDirect.length === 0 && keBiasa.length === 0;
            console.log("  ->", ok ? "BENAR: tidak ada permintaan dikirim" : `SALAH: ${keDirect.length + keBiasa.length} permintaan terkirim`);
        }

        await page.close();
    }

    await browser.close();
    server.close();
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
