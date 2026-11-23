"use strict";

/**
 * Penyimpanan sesi GoBiz.
 *
 * Di Vercel filesystem tidak persisten, jadi sesi disimpan di Supabase
 * Storage (bucket privat). Di mesin lokal tetap ada salinan berkas supaya
 * mudah diperiksa dan dipakai saat offline.
 */

const fs = require("fs");
const path = require("path");

const BUCKET = "nexshop-private";
const FILE = "gobiz-session.json";
const LOKAL = path.join(__dirname, "..", ".gobiz-session.json");

function dasar() {
    return String(process.env.SUPABASE_URL || "").replace(/\/$/, "");
}

function kunci() {
    return process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
}

function header(extra) {
    const k = kunci();
    return Object.assign({ apikey: k, Authorization: `Bearer ${k}` }, extra || {});
}

async function pastikanBucket() {
    const r = await fetch(`${dasar()}/storage/v1/bucket`, {
        method: "POST",
        headers: header({ "Content-Type": "application/json" }),
        body: JSON.stringify({ id: BUCKET, name: BUCKET, public: false })
    });
    // 400/409 = sudah ada; bukan masalah.
    if (![200, 201, 400, 409].includes(r.status)) {
        console.log("[gobizStore] gagal membuat bucket:", r.status);
    }
}

async function simpan(obj) {
    const isi = JSON.stringify(obj);
    try { fs.writeFileSync(LOKAL, isi, { mode: 0o600 }); } catch { /* opsional */ }

    if (!dasar() || !kunci()) return;
    await pastikanBucket();
    const r = await fetch(`${dasar()}/storage/v1/object/${BUCKET}/${FILE}`, {
        method: "POST",
        headers: header({ "Content-Type": "application/json", "x-upsert": "true" }),
        body: isi
    });
    if (![200, 201].includes(r.status)) {
        console.log("[gobizStore] gagal simpan sesi:", r.status, (await r.text()).slice(0, 120));
    }
}

async function baca() {
    if (dasar() && kunci()) {
        try {
            const r = await fetch(`${dasar()}/storage/v1/object/${BUCKET}/${FILE}`, { headers: header() });
            if (r.ok) {
                const teks = await r.text();
                const obj = JSON.parse(teks);
                if (obj && obj.access_token) return obj;
            }
        } catch { /* jatuh ke berkas lokal */ }
    }
    try {
        if (!fs.existsSync(LOKAL)) return null;
        const obj = JSON.parse(fs.readFileSync(LOKAL, "utf8"));
        return obj && obj.access_token ? obj : null;
    } catch {
        return null;
    }
}

async function hapus() {
    try { fs.unlinkSync(LOKAL); } catch { /* abaikan */ }
    if (!dasar() || !kunci()) return;
    try {
        await fetch(`${dasar()}/storage/v1/object/${BUCKET}/${FILE}`, { method: "DELETE", headers: header() });
    } catch { /* abaikan */ }
}

module.exports = { simpan, baca, hapus };
