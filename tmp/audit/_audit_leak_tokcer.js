/* AUDIT KEBOCORAN: apakah "Saldo Deposit Tokcer" bisa dipakai/dilihat umum?
 *
 * PRINSIP YANG DIUJI
 *   Penjaga di frontend hanya KOSMETIK - siapa pun bisa memanggil API
 *   langsung dengan curl. Jadi yang menentukan adalah backend. Audit ini
 *   menguji backend sebagai penyerang, bukan sebagai pengguna baik.
 *
 * YANG DISERANG
 *   1. POST /api/topup/direct-tokovoucher tanpa token sama sekali
 *   2. ... dengan token pengguna biasa (customer)
 *   3. ... dengan token reseller
 *   4. ... dengan token staff (bukan admin)
 *   5. ... dengan token admin TAPI bukan akun owner (id/fullname/email beda)
 *   6. GET /api/topup/admin/balance sebagai pengguna biasa (saldo supplier!)
 *   7. GET /api/topup/admin/products sebagai pengguna biasa (harga beli!)
 *
 *   Setiap serangan HARUS ditolak. Kalau ada satu yang lolos, itu kebocoran.
 *
 * CARA KERJA
 *   Server tiruan memakai middleware ASLI dari repo (bukan tiruan), jadi yang
 *   diuji adalah kode yang benar-benar berjalan di produksi.
 */
const fs = require("fs");
const path = require("path");
const http = require("http");
const express = require(path.join(__dirname, "..", "..", "nexshop-backend", "node_modules", "express"));
const jwt = require(path.join(__dirname, "..", "..", "nexshop-backend", "node_modules", "jsonwebtoken"));

const BACKEND = path.join(__dirname, "..", "..", "nexshop-backend");
const JWT_SECRET = "uji-rahasia-jangan-dipakai-di-produksi";

/* Supabase tiruan: cukup untuk middleware yang membaca ulang identitas user. */
const USERS = {
    1: { id: 1, fullname: "Ariel Budi", email: "nexshop.my.id@gmail.com", role: "admin", email_verified: true, is_blacklisted: false, phone: "6287792634063", phone_normalized: "+6287792634063" },
    2: { id: 2, fullname: "Budi Pembeli", email: "budi@contoh.test", role: "customer", email_verified: true, is_blacklisted: false, phone: "628111111111", phone_normalized: "+628111111111" },
    3: { id: 3, fullname: "Siti Reseller", email: "siti@contoh.test", role: "reseller", email_verified: true, is_blacklisted: false, phone: "628222222222", phone_normalized: "+628222222222" },
    4: { id: 4, fullname: "Staff Uji", email: "staff@contoh.test", role: "staff", email_verified: true, is_blacklisted: false, phone: "628333333333", phone_normalized: "+628333333333" },
    /* Admin TAPI bukan owner: role admin, email beda. */
    5: { id: 5, fullname: "Admin Lain", email: "admin.lain@contoh.test", role: "admin", email_verified: true, is_blacklisted: false, phone: "628444444444", phone_normalized: "+628444444444" },
    /* Owner tapi belum verifikasi email. */
    6: { id: 1, fullname: "Ariel Budi", email: "nexshop.my.id@gmail.com", role: "admin", email_verified: false, is_blacklisted: false, phone: "6287792634063", phone_normalized: "+6287792634063" },
    /* Owner tapi di-blacklist. */
    7: { id: 1, fullname: "Ariel Budi", email: "nexshop.my.id@gmail.com", role: "admin", email_verified: true, is_blacklisted: true, phone: "6287792634063", phone_normalized: "+6287792634063" }
};

/* Suntikkan tiruan modul config/db SEBELUM middleware aslinya dimuat. */
const Module = require("module");
const asli = Module.prototype.require;
Module.prototype.require = function (nama) {
    if (nama.endsWith("config/db") || nama.endsWith("../config/db") || nama === "./db") {
        return {
            from(table) {
                const q = {
                    select() { return q; },
                    eq(kolom, nilai) {
                        if (kolom === "id") q._id = Number(nilai);
                        return q;
                    },
                    async maybeSingle() {
                        const u = USERS[q._id];
                        return { data: u || null, error: null };
                    }
                };
                return q;
            }
        };
    }
    return asli.apply(this, arguments);
};

const { requireDirectTokoVoucherBuyer, isAuthorizedDirectTokoVoucherBuyer } = require(path.join(BACKEND, "middleware", "directTokovoucherPurchaseMiddleware"));
const authMiddleware = require(path.join(BACKEND, "middleware", "authMiddleware"));
const adminMiddleware = require(path.join(BACKEND, "middleware", "adminMiddleware"));

/* Token per peran. */
function token(klaim, secret) {
    return jwt.sign(klaim, secret || JWT_SECRET, { expiresIn: "1h" });
}

const TOKENS = {
    "tanpa token": null,
    "customer": token({ id: 2, role: "customer" }),
    "reseller": token({ id: 3, role: "reseller" }),
    "staff": token({ id: 4, role: "staff" }),
    "admin bukan owner": token({ id: 5, role: "admin" }),
    "owner belum verifikasi email": token({ id: 6, role: "admin" }),
    "owner di-blacklist": token({ id: 7, role: "admin" }),
    "owner sah": token({ id: 1, role: "admin" }),
    "token ditandatangani kunci lain": token({ id: 1, role: "admin" }, "kunci-palsu")
};

(async () => {
    process.env.JWT_SECRET = JWT_SECRET;

    const app = express();
    app.use(express.json());

    /* Endpoint yang meniru rantai penjaga PRODUKSI, memakai middleware asli. */
    app.post("/api/topup/direct-tokovoucher",
        authMiddleware,
        requireDirectTokoVoucherBuyer,
        (req, res) => res.status(201).json({ message: "LOLOS - order dibuat", buyer: req.directTokoVoucherBuyer?.email })
    );

    /* Saldo supplier: adminMiddleware (bukan owner-only, tapi tetap harus admin). */
    app.get("/api/topup/admin/balance", authMiddleware, adminMiddleware,
        (req, res) => res.json({ data: { saldo: 250000 } })
    );

    /* Daftar produk admin: berisi harga_beli (harga modal). */
    app.get("/api/topup/admin/products", authMiddleware, adminMiddleware,
        (req, res) => res.json({ items: [{ kode_produk: "ML86", harga_beli: 20000, harga_jual: 25000 }] })
    );

    const server = await new Promise((r) => {
        const s = app.listen(0, () => r(s));
    });
    const port = server.address().port;

    function panggil(jalur, metode, t) {
        return new Promise((resolve) => {
            const opt = { hostname: "127.0.0.1", port, path: jalur, method: metode, headers: {} };
            if (t) opt.headers.Authorization = `Bearer ${t}`;
            const req = http.request(opt, (res) => {
                let b = "";
                res.on("data", (c) => (b += c));
                res.on("end", () => resolve({ status: res.statusCode, body: b.slice(0, 150) }));
            });
            req.on("error", (e) => resolve({ status: 0, body: String(e).slice(0, 80) }));
            if (metode === "POST") req.end("{}"); else req.end();
        });
    }

    console.log("════════════════════════════════════════════════════════════════");
    console.log("1. POST /api/topup/direct-tokovoucher  (beli pakai saldo supplier)");
    console.log("════════════════════════════════════════════════════════════════");
    let bocor = 0;
    for (const [nama, t] of Object.entries(TOKENS)) {
        const r = await panggil("/api/topup/direct-tokovoucher", "POST", t);
        const boleh = nama === "owner sah";
        const lolos = r.status === 201;
        const benar = boleh ? lolos : !lolos;
        if (!benar) bocor++;
        console.log(`  ${nama.padEnd(32)} HTTP ${String(r.status).padEnd(4)} ${benar ? "BENAR" : ">>> BOCOR <<<"}  ${r.body.slice(0, 70)}`);
    }

    console.log("\n════════════════════════════════════════════════════════════════");
    console.log("2. GET /api/topup/admin/balance  (SALDO SUPPLIER)");
    console.log("════════════════════════════════════════════════════════════════");
    for (const [nama, t] of Object.entries(TOKENS)) {
        const r = await panggil("/api/topup/admin/balance", "GET", t);
        /* adminMiddleware = rolesFor("operational") = ["admin", "staff"].
         * Jadi staff MEMANG boleh membuka endpoint ini - itu desainnya, bukan
         * kebocoran. Yang harus ditolak hanya yang bukan admin/staff.
         *
         * Catatan: ini permukaan DASHBOARD (butuh login), bukan permukaan
         * publik. Yang menentukan kebocoran ke umum adalah audit endpoint
         * publik, bukan yang ini. */
        /* "owner di-blacklist" TIDAK masuk daftar boleh: user yang di-blacklist
         * memang harus ditolak (403), dan itulah yang terjadi - perilaku benar. */
        const boleh = /^(admin bukan owner|owner sah|owner belum verifikasi email|staff)$/.test(nama);
        const lolos = r.status === 200;
        const benar = boleh ? lolos : !lolos;
        if (!benar) bocor++;
        console.log(`  ${nama.padEnd(32)} HTTP ${String(r.status).padEnd(4)} ${benar ? "BENAR" : ">>> BOCOR <<<"}  ${lolos ? r.body.slice(0, 60) : ""}`);
    }

    console.log("\n════════════════════════════════════════════════════════════════");
    console.log("3. GET /api/topup/admin/products  (berisi HARGA MODAL harga_beli)");
    console.log("════════════════════════════════════════════════════════════════");
    for (const [nama, t] of Object.entries(TOKENS)) {
        const r = await panggil("/api/topup/admin/products", "GET", t);
        /* "owner di-blacklist" TIDAK masuk daftar boleh: user yang di-blacklist
         * memang harus ditolak (403), dan itulah yang terjadi - perilaku benar. */
        const boleh = /^(admin bukan owner|owner sah|owner belum verifikasi email|staff)$/.test(nama);
        const lolos = r.status === 200;
        const benar = boleh ? lolos : !lolos;
        if (!benar) bocor++;
        const hargaBocor = lolos && /harga_beli/.test(r.body);
        console.log(`  ${nama.padEnd(32)} HTTP ${String(r.status).padEnd(4)} ${benar ? "BENAR" : ">>> BOCOR <<<"}${hargaBocor ? "  (berisi harga_beli)" : ""}`);
    }

    console.log("\n════════════════════════════════════════════════════════════════");
    console.log("4. UJI LANGSUNG: isAuthorizedDirectTokoVoucherBuyer()");
    console.log("════════════════════════════════════════════════════════════════");
    const kasus = [
        ["owner sah", USERS[1], true],
        ["customer", USERS[2], false],
        ["reseller", USERS[3], false],
        ["staff", USERS[4], false],
        ["admin lain", USERS[5], false],
        ["owner belum verifikasi", USERS[6], false],
        ["owner di-blacklist", USERS[7], false],
        ["id sama tapi email beda", { ...USERS[1], email: "lain@contoh.test" }, false],
        ["id sama tapi nama beda", { ...USERS[1], fullname: "Nama Lain" }, false],
        ["email huruf besar", { ...USERS[1], email: "NEXSHOP.MY.ID@GMAIL.COM" }, true],
        ["null", null, false],
        ["undefined", undefined, false],
        ["objek kosong", {}, false]
    ];
    for (const [nama, u, harus] of kasus) {
        const hasil = isAuthorizedDirectTokoVoucherBuyer(u);
        const benar = hasil === harus;
        if (!benar) bocor++;
        console.log(`  ${nama.padEnd(32)} -> ${String(hasil).padEnd(5)} ${benar ? "BENAR" : ">>> SALAH <<<"}`);
    }

    console.log("\n════════════════════════════════════════════════════════════════");
    console.log(bocor === 0
        ? "KESIMPULAN: tidak ada kebocoran. Semua jalur non-owner ditolak."
        : `KESIMPULAN: ${bocor} KEBOCORAN DITEMUKAN - harus diperbaiki.`);
    console.log("════════════════════════════════════════════════════════════════");

    server.close();
    process.exit(bocor === 0 ? 0 : 1);
})().catch((e) => { console.error(e.stack || e); process.exit(2); });
