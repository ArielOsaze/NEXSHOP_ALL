/* Apa PERSIS yang bocor dari /api/topup/products?
 *
 * Ditemukan: endpoint ini menjawab 5 MB tanpa login dan memuat
 * source_status, manual_category_override, manual_name_override, serta
 * kata "secret". Perlu diketahui field mana saja dan apakah harga modal
 * (harga_beli) ikut - itu yang paling merugikan.
 *
 * Skrip ini mengambil jawabannya, menganalisis kunci yang ada, lalu
 * mencetak contoh SATU produk dengan seluruh kuncinya (nilai yang panjang
 * dipotong) supaya bisa dinilai tanpa membaca 5 MB.
 */
const https = require("https");

function ambil(jalur) {
    return new Promise((resolve) => {
        https.get({ hostname: "nexshop.cloud", path: jalur, timeout: 40000 }, (res) => {
            let b = "";
            res.on("data", (c) => (b += c));
            res.on("end", () => resolve({ status: res.statusCode, body: b }));
        }).on("error", (e) => resolve({ status: 0, body: "", err: String(e) }));
    });
}

(async () => {
    const r = await ambil("/api/topup/products");
    console.log("HTTP", r.status, "| ukuran:", (r.body.length / 1024 / 1024).toFixed(2), "MB");

    let json;
    try {
        json = JSON.parse(r.body);
    } catch (e) {
        console.log("bukan JSON:", e.message);
        return;
    }

    /* Temukan array produk di mana pun posisinya. */
    let produk = null;
    const telusuri = (o, jalur = "$") => {
        if (produk || !o) return;
        if (Array.isArray(o) && o.length && typeof o[0] === "object" && o[0] !== null) {
            produk = o; console.log("array produk ditemukan di", jalur, "| jumlah:", o.length);
            return;
        }
        if (typeof o === "object") for (const [k, v] of Object.entries(o)) telusuri(v, `${jalur}.${k}`);
    };
    telusuri(json);

    if (!produk) { console.log("tidak ada array produk; kunci teratas:", Object.keys(json)); return; }

    /* Kumpulkan semua kunci yang muncul. */
    const kunci = new Set();
    for (const p of produk.slice(0, 400)) {
        if (p && typeof p === "object") Object.keys(p).forEach((k) => kunci.add(k));
    }
    const daftar = [...kunci].sort();
    console.log("\n════ SEMUA KUNCI PRODUK (" + daftar.length + ") ════");
    console.log(daftar.join(", "));

    /* Field internal yang berbahaya kalau sampai ke publik. */
    const berbahaya = daftar.filter((k) => /harga_beli|modal|margin|cost|source_|manual_|secret|member_code|internal|supplier/i.test(k));
    console.log("\n════ KUNCI INTERNAL / BERBAHAYA ════");
    if (!berbahaya.length) console.log("  (tidak ada)");
    for (const k of berbahaya) {
        const contoh = produk.find((p) => p && p[k] !== undefined);
        console.log(`  ${k} = ${JSON.stringify(contoh?.[k])?.slice(0, 90)}`);
    }

    /* Contoh satu produk utuh. */
    const contoh = produk.find((p) => p && p.harga_beli !== undefined) || produk[0];
    console.log("\n════ CONTOH PRODUK (nilai dipotong 70 char) ════");
    for (const [k, v] of Object.entries(contoh)) {
        const t = JSON.stringify(v);
        console.log(`  ${k.padEnd(30)} ${t === undefined ? "undefined" : t.slice(0, 70)}`);
    }

    /* Apakah "secret" muncul di dalam NILAI, bukan nama kunci? */
    const kemunculan = [];
    for (const p of produk.slice(0, 200)) {
        for (const [k, v] of Object.entries(p || {})) {
            if (typeof v === "string" && /secret|member_code/i.test(v)) kemunculan.push(`${k} = ${v.slice(0, 80)}`);
        }
    }
    console.log("\n════ 'secret'/'member_code' DI DALAM NILAI ════");
    console.log(kemunculan.length ? kemunculan.slice(0, 6).join("\n") : "  (tidak ada - kemungkinan hanya bagian dari kata lain)");
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
