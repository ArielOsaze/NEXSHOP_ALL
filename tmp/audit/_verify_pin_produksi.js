/* Verifikasi di PRODUKSI: alur PIN topup deposit, dari sisi pengguna.
 *
 * KENAPA DI PRODUKSI
 *   Yang menentukan adalah server yang benar-benar melayani. Harness lokal
 *   membuktikan kode di repo; ini membuktikan yang DISAJIKAN.
 *
 * YANG DIPERIKSA
 *   1. script.js produksi memuat perbaikan (resetKonfirmasi, pemulihan PIN).
 *   2. Di browser nyata sebagai pengunjung: metode khusus tidak muncul.
 *   3. Alur lengkap sebagai pemilik (data disuntik di halaman produksi, tanpa
 *      menyentuh server): buka wizard, pilih metode, maju ke langkah 3,
 *      pastikan field PIN TERLIHAT, isi PIN, picu render ulang, pastikan PIN
 *      masih ada.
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
            res.on("end", () => resolve({ status: res.statusCode, body: b }));
        }).on("error", () => resolve({ status: 0, body: "" }));
    });
}

(async () => {
    let gagal = 0;
    const cek = (nama, benar, detail = "") => { console.log(`  ${benar ? "BENAR" : "SALAH"}  ${nama}${detail ? "  " + detail : ""}`); if (!benar) gagal++; };

    console.log("════════ 1. ASET PRODUKSI ════════");
    const js = await ambil("/script.js");
    cek("script.js tersedia", js.status === 200);
    cek("memuat opsi resetKonfirmasi", js.body.includes("resetKonfirmasi"));
    cek("memulihkan nilai PIN setelah render", js.body.includes("pinSebelumnya"));
    cek("field PIN di renderTwSummary (bukan grid metode)", /renderTwSummary[\s\S]{0,4000}checkoutDirectTvPin/.test(js.body));
    const html = await ambil("/");
    const m = html.body.match(/script\.js\?v=([^"']+)/);
    console.log("  cache-buster:", m ? m[1] : "(tidak ada)");
    cek("cache-buster diperbarui", !!m && m[1].includes("pin-bertahan"));

    console.log("\n════════ 2. BROWSER PRODUKSI: PENGUNJUNG BIASA ════════");
    const browser = await puppeteer.launch({ headless: true, executablePath: chrome, protocolTimeout: 240000, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
    {
        const page = await browser.newPage();
        await page.setViewport({ width: 1440, height: 1000 });
        await page.goto("https://nexshop.cloud/", { waitUntil: "networkidle2", timeout: 120000 });
        await new Promise((r) => setTimeout(r, 3500));

        const out = await page.evaluate(() => {
            const daftar = typeof paymentMethodsFor === "function" ? paymentMethodsFor(null).map((x) => x.id) : [];
            return { daftar, boleh: typeof canUseDirectTokoVoucherDeposit === "function" ? canUseDirectTokoVoucherDeposit(null) : null };
        });
        console.log("  metode:", out.daftar.join(", "));
        cek("pengunjung tidak melihat metode khusus", !out.daftar.includes("tokovoucher_deposit"));
        cek("pengunjung tidak boleh memakainya", out.boleh === false);
        await page.close();
    }

    console.log("\n════════ 3. BROWSER PRODUKSI: ALUR PEMILIK (data disuntik di halaman) ════════");
    {
        const page = await browser.newPage();
        const errs = [];
        page.on("pageerror", (e) => errs.push(String(e.message).slice(0, 100)));

        await page.setViewport({ width: 1440, height: 1000 });
        await page.goto("https://nexshop.cloud/", { waitUntil: "domcontentloaded" });
        /* Suntik data pemilik ke localStorage - ini hanya mengubah sisi browser
           uji, tidak menyentuh server, dan tidak bisa dipakai untuk memesan
           karena backend memverifikasi ulang dari DB. */
        await page.evaluate(() => {
            localStorage.setItem("nexshop-public-token", "token-uji-lokal");
            localStorage.setItem("nexshop_user", JSON.stringify({ id: 1 }));
            localStorage.setItem("nexshop_cookie_consent", "v1.all");
        });
        await page.goto("https://nexshop.cloud/", { waitUntil: "networkidle2", timeout: 120000 });
        await new Promise((r) => setTimeout(r, 3500));

        const out = await page.evaluate(async () => {
            /* Paksa currentUser jadi pemilik DI HALAMAN saja. */
            if (typeof currentUser !== "undefined") {
                currentUser = { id: 1, fullname: "Ariel Budi", email: "nexshop.my.id@gmail.com", role: "admin" };
            }
            const boleh = typeof canUseDirectTokoVoucherDeposit === "function" ? canUseDirectTokoVoucherDeposit(currentUser) : null;

            /* Buka wizard seperti pengguna. */
            document.getElementById("topup")?.classList.add("hidden");
            document.getElementById("topupDetail")?.classList.remove("hidden");

            twState.product = { kode_produk: "ML86", nama: "ML 86", harga_jual: 25000, checkout_contract: { target: { visible: true, required: true }, server_id: { required: false } } };
            twState.userId = "12345678"; twState.serverId = ""; twState.needsNominal = false;
            twState.promo = null; twState.payment = "tokovoucher_deposit"; twState.kategori = "Gaming";
            if (typeof goToTwStep === "function") goToTwStep(2);
            await new Promise((r) => setTimeout(r, 400));
            if (typeof goToTwStep === "function") goToTwStep(3);
            await new Promise((r) => setTimeout(r, 900));

            const pin = () => document.getElementById("checkoutDirectTvPin");
            const el = pin();
            const kotak = el ? el.getBoundingClientRect() : null;
            const panel = el ? el.closest(".tw-panel")?.dataset.panel : null;

            /* Isi PIN, lalu picu render ulang yang nyata terjadi. */
            let pinSetelahRender = null;
            let centangSetelahRender = null;
            if (el) {
                el.value = "999888";
                el.dispatchEvent(new Event("input", { bubbles: true }));
                document.getElementById("twConfirmCheck").checked = true;
                renderTwSummary();
                renderTopupPaymentGrid();
                await new Promise((r) => setTimeout(r, 400));
                pinSetelahRender = pin()?.value ?? null;
                centangSetelahRender = document.getElementById("twConfirmCheck")?.checked ?? null;
            }

            return {
                boleh,
                fieldAda: !!el,
                panel,
                ukuran: kotak ? `${Math.round(kotak.width)}x${Math.round(kotak.height)}` : null,
                terlihat: kotak ? kotak.width > 20 && kotak.height > 10 : false,
                pinSetelahRender,
                centangSetelahRender
            };
        });

        console.log("  pemilik boleh   :", out.boleh);
        console.log("  field PIN ada   :", out.fieldAda, "| panel:", out.panel, "| ukuran:", out.ukuran);
        console.log("  PIN setelah render ulang:", JSON.stringify(out.pinSetelahRender));
        console.log("  centang setelah render  :", out.centangSetelahRender);
        console.log("  error konsol    :", errs.length ? errs.join(" | ") : "tidak ada");

        cek("pemilik boleh memakai metode", out.boleh === true);
        cek("field PIN ada di panel 3", out.fieldAda === true && out.panel === "3");
        cek("field PIN TERLIHAT di produksi", out.terlihat === true, out.ukuran || "");
        cek("PIN bertahan setelah render ulang", out.pinSetelahRender === "999888", `nilai=${JSON.stringify(out.pinSetelahRender)}`);
        cek("centang bertahan", out.centangSetelahRender === true);
        cek("tidak ada error konsol", errs.length === 0);

        await page.close();
    }

    await browser.close();
    console.log("\n" + (gagal === 0 ? "SEMUA BENAR - PIN tidak lagi hilang di produksi" : `${gagal} PEMERIKSAAN GAGAL`));
    process.exit(gagal === 0 ? 0 : 1);
})().catch((e) => { console.error(e.stack || e); process.exit(2); });
