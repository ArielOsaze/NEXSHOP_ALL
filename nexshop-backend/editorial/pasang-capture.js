/*
  PASANG TANGKAPAN SITUS RESMI KE BERITA XINET/NEXSHOP
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO:
    "xinet atau nexshop harusnya pake capture web yg berhubungan lah dri
     xinet.id sama nexshop.cloud"

  Tiga berita yang membahas Xinet dan NexShop diganti fotonya dengan
  tangkapan layar situs resmi. Foto lain (Wikimedia) tidak dipakai lagi
  untuk berita ini karena tangkapan situs resmi jauh lebih berhubungan:
  yang tampil memang halaman produk yang sedang dibahas.

  Kredit ditulis sesuai sumbernya: situs resmi perusahaan.
*/

const lib = require("./lib-berita.js");

const PASANG = [
    {
        id: 115,
        berkas: "/images/xinet-situs-resmi.webp",
        kredit: "Tangkapan layar situs resmi Xinet (xinet.id)",
        alt: "Halaman utama situs resmi Xinet menampilkan nama perusahaan dan bidang usahanya"
    },
    {
        id: 286,
        berkas: "/images/xinet-situs-resmi.webp",
        kredit: "Tangkapan layar situs resmi Xinet (xinet.id)",
        alt: "Halaman utama situs resmi Xinet dengan penjelasan pendekatan produk perusahaan"
    },
    {
        id: 287,
        berkas: "/images/nexshop-situs-resmi.webp",
        kredit: "Tangkapan layar situs resmi NexShop (nexshop.cloud)",
        alt: "Halaman utama NexShop sebagai platform transaksi produk digital"
    }
];

(async () => {
    const sb = lib.db();

    console.log(`\n  ═══ PASANG TANGKAPAN SITUS RESMI ═══\n`);

    let berhasil = 0, gagal = 0;

    for (const p of PASANG) {
        const { data: b } = await sb.from("news_articles")
            .select("id,title,image_url,image_credit")
            .eq("id", p.id)
            .single();

        if (!b) { console.log(`  ⏭  id ${p.id} tidak ada\n`); continue; }

        const { error } = await sb.from("news_articles").update({
            image_url: p.berkas,
            image_credit: p.kredit,
            image_alt: p.alt
        }).eq("id", p.id);

        if (error) {
            gagal++;
            console.log(`  ❌ id ${p.id}  ${error.message.slice(0, 60)}\n`);
        } else {
            berhasil++;
            console.log(`  ✅ id ${p.id}  ${b.title.slice(0, 56)}`);
            console.log(`     foto lama : ${b.image_url ? b.image_url.slice(0, 66) : "(kosong)"}`);
            console.log(`     foto baru : ${p.berkas}`);
            console.log(`     kredit    : ${p.kredit}\n`);
        }
    }

    // ── Verifikasi: pastikan tidak ada lagi berita Xinet/NexShop
    //    yang memakai foto Wikimedia ──
    const { data: cek } = await sb.from("news_articles")
        .select("id,title,image_url,image_credit")
        .or("title.ilike.%Xinet%,title.ilike.%NexShop%")
        .order("id");

    console.log(`  ═══ VERIFIKASI ═══\n`);
    let masihWikimedia = 0;
    (cek || []).forEach((b) => {
        const wm = (b.image_url || "").includes("wikimedia");
        if (wm) masihWikimedia++;
        console.log(`  ${wm ? "❌" : "✅"} [${b.id}] ${b.title.slice(0, 50)}`);
        console.log(`      ${b.image_url || "(kosong)"}`);
        console.log(`      ${b.image_credit || "(tanpa kredit)"}`);
    });

    console.log(`\n     dipasang         : ${berhasil}`);
    console.log(`     gagal            : ${gagal}`);
    console.log(`     masih Wikimedia  : ${masihWikimedia}  (harus 0)`);
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
