"use strict";

const fs = require("fs/promises");
const path = require("path");
const supabase = require("../config/db");

// Simple XML/HTML escape to prevent injection
function escapeHtml(unsafe) {
    if (!unsafe) return "";
    return String(unsafe)
         .replace(/&/g, "&amp;")
         .replace(/</g, "&lt;")
         .replace(/>/g, "&gt;")
         .replace(/"/g, "&quot;")
         .replace(/'/g, "&#039;");
}

function removeGeminiCitations(text) {
    if (!text || typeof text !== "string") return text;
    return text
        .replace(/\uE200cite[^\uE201]*\uE201/g, "")
        .replace(/【(?:cite|turn)[^】]*】/g, "");
}

// BUG FIX (audit Agustus 2026): sebelumnya kalau artikel tidak ditemukan,
// server langsung kirim `res.send("<h1>404 - Not Found</h1>...")` -- fragmen
// HTML mentah tanpa <html>/<head>/<body>, tanpa CSS, tanpa navigasi sama
// sekali. Kalau ada yang share link artikel yang salah/sudah dihapus, mereka
// dapat halaman rusak/polos alih-alih pengalaman 404 situs yang normal.
// Sekarang: tetap kirim template berita-artikel.html YANG SAMA (JS di
// halaman itu sendiri akan menampilkan state "tidak ditemukan" miliknya
// sendiri, sama seperti sebelum fitur SSR ini ada -- tidak ada perubahan
// perilaku untuk pengguna asli), cuma meta title/description-nya diganti
// jadi generik + status HTTP 404 (benar secara SEO, dan mencegah preview
// menyesatkan kalau link yang salah itu sempat di-share).
function injectNotFoundMeta(html) {
    let out = html;
    out = out.replace(
        /<title id="docTitle">.*?<\/title>/i,
        `<title id="docTitle">Artikel Tidak Ditemukan — NexShop News</title>`
    );
    out = out.replace(
        /<meta name="description" id="metaDesc" content="[^"]*">/i,
        `<meta name="description" id="metaDesc" content="Artikel yang kamu cari tidak ditemukan atau sudah tidak tersedia.">`
    );
    return out;
}

exports.renderArticle = async (req, res) => {
    const slug = req.params.slug;

    // Path ke frontend & baca template lebih dulu -- dipakai baik untuk
    // artikel ketemu MAUPUN untuk kasus 404/error (supaya user tetap dapat
    // halaman situs yang utuh, bukan fragmen polos, di semua kondisi).
    const frontendPath = process.env.FRONTEND_DIST_PATH
        || path.join(__dirname, "../../nexshop-frontend");
    const htmlPath = path.join(frontendPath, "berita-artikel.html");

    let html;
    try {
        html = await fs.readFile(htmlPath, "utf-8");
    } catch (err) {
        console.error(`[SSR Article] Gagal baca template di ${htmlPath}:`, err.message);
        return res.status(500).send("Template HTML tidak ditemukan.");
    }

    if (!slug) {
        return res.status(404).type("html").send(injectNotFoundMeta(html));
    }

    let article, dbError;
    try {
        const result = await supabase
            .from("news_articles")
            .select("*")
            .eq("slug", slug)
            .eq("status", "published")
            .lte("published_at", new Date().toISOString())
            .single();
        article = result.data;
        dbError = result.error;
    } catch (err) {
        dbError = err;
    }

    // BUG FIX: sebelumnya `error || !article` diperlakukan SAMA (selalu
    // 404) -- padahal error DB asli (koneksi gagal, dst) bukan berarti
    // artikelnya tidak ada, itu masalah server. Dibedakan sekarang: error
    // DB asli -> 500 + kirim template apa adanya (fallback aman, JS di
    // halaman tetap bisa coba fetch sendiri via API biasa). Artikel
    // benar-benar tidak ketemu (query sukses, hasil kosong) -> 404 + meta
    // generik.
    if (dbError && dbError.code !== "PGRST116") {
        // PGRST116 = "no rows found" dari .single() -- itu genuinely
        // not-found, bukan error server. Selain itu, anggap error server.
        console.error("[SSR Article] Query error:", dbError);
        return res.status(200).type("html").send(html);
    }

    if (!article) {
        return res.status(404).type("html").send(injectNotFoundMeta(html));
    }

    // Siapkan metadata
    const baseUrl = (process.env.FRONTEND_URL || "https://nexshop.cloud").replace(/\/$/, "");
    const canonicalUrl = `${baseUrl}/berita/${encodeURIComponent(article.slug)}`;
    const defaultImage = `${baseUrl}/api/seo/thumbnail?page=berita`; // Fallback live untuk kartu tautan berita

    let imageUrl = article.image_url;
    if (!imageUrl) {
        imageUrl = defaultImage;
    } else if (imageUrl.startsWith("/")) {
        imageUrl = `${baseUrl}${imageUrl}`;
    }

    const safeTitle = escapeHtml(removeGeminiCitations(`${article.title} - NexShop News`));
    const safeDesc = escapeHtml(removeGeminiCitations(article.excerpt || "Berita gaming dari NexShop News."));
    const safeImage = escapeHtml(imageUrl);
    const safeUrl = escapeHtml(canonicalUrl);
    const safePublished = escapeHtml(article.published_at || "");
    const safeModified = escapeHtml(article.updated_at || "");
    const safeAuthor = escapeHtml(removeGeminiCitations(article.author || ""));
    const safeSection = escapeHtml(removeGeminiCitations(article.category || "Gaming"));

    // Inject meta tags menggunakan Regex replacement pada template asli

    // 1. Title
    html = html.replace(
        /<title id="docTitle">.*?<\/title>/i,
        `<title id="docTitle">${safeTitle}</title>`
    );

    // 2. Description
    html = html.replace(
        /<meta name="description" id="metaDesc" content="[^"]*">/i,
        `<meta name="description" id="metaDesc" content="${safeDesc}">`
    );

    // 3. Canonical
    html = html.replace(
        /<link rel="canonical" id="linkCanonical" href="[^"]*">/i,
        `<link rel="canonical" id="linkCanonical" href="${safeUrl}">`
    );

    // 4. Open Graph
    html = html.replace(/<meta id="ogUrl"[^>]*content="[^"]*">/i, `<meta id="ogUrl" property="og:url" content="${safeUrl}">`);
    html = html.replace(/<meta id="ogTitle"[^>]*content="[^"]*">/i, `<meta id="ogTitle" property="og:title" content="${safeTitle}">`);
    html = html.replace(/<meta id="ogDesc"[^>]*content="[^"]*">/i, `<meta id="ogDesc" property="og:description" content="${safeDesc}">`);
    html = html.replace(/<meta id="ogImage"[^>]*content="[^"]*">/i, `<meta id="ogImage" property="og:image" content="${safeImage}">`);

    // 5. Twitter
    html = html.replace(/<meta id="twTitle"[^>]*content="[^"]*">/i, `<meta id="twTitle" name="twitter:title" content="${safeTitle}">`);
    html = html.replace(/<meta id="twDesc"[^>]*content="[^"]*">/i, `<meta id="twDesc" name="twitter:description" content="${safeDesc}">`);
    html = html.replace(/<meta id="twImage"[^>]*content="[^"]*">/i, `<meta id="twImage" name="twitter:image" content="${safeImage}">`);

    // 6. Article Meta
    html = html.replace(/<meta id="artPublished"[^>]*content="[^"]*">/i, `<meta id="artPublished" property="article:published_time" content="${safePublished}">`);
    html = html.replace(/<meta id="artModified"[^>]*content="[^"]*">/i, `<meta id="artModified" property="article:modified_time" content="${safeModified}">`);
    html = html.replace(/<meta id="artAuthor"[^>]*content="[^"]*">/i, `<meta id="artAuthor" property="article:author" content="${safeAuthor}">`);
    html = html.replace(/<meta id="artSection"[^>]*content="[^"]*">/i, `<meta id="artSection" property="article:section" content="${safeSection}">`);

    // Tambahkan atribut data-ssr agar frontend script.js tahu metadata ini sudah SSR
    html = html.replace(/<html lang="id" id="articleHtmlRoot">/i, `<html lang="id" id="articleHtmlRoot" data-ssr="true">`);

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(html);
};

/**
 * GET /berita/rss.xml
 * Umpan RSS 2.0 portal berita.
 *
 * KENAPA ADA
 *   Portal berita sungguhan selalu punya RSS — pembaca bisa mengikuti berita
 *   lewat pembaca umpan (Feedly dsb.), dan layanan agregator bisa menarik
 *   artikel NexShop. Ini juga salah satu hal yang dicek calon pemasang iklan
 *   untuk menilai sebuah portal berita serius atau bukan.
 *
 * Isinya artikel terbit terbaru (maks 50), dengan judul, tautan, ringkasan,
 * waktu terbit, dan kategori. Semua data diambil dari basis data.
 */
exports.renderRss = async (req, res) => {
    try {
        const sekarang = new Date().toISOString();
        const { data } = await supabase
            .from("news_articles")
            .select("title, slug, excerpt, category, published_at, updated_at, image_url")
            .eq("status", "published")
            .lte("published_at", sekarang)
            .order("published_at", { ascending: false })
            .limit(50);

        const situs = "https://nexshop.cloud";
        const barang = (data || []).map((a) => {
            const tautan = `${situs}/berita/${encodeURIComponent(a.slug)}`;
            const ringkas = removeGeminiCitations(a.excerpt || "");
            return [
                "    <item>",
                `      <title>${escapeHtml(removeGeminiCitations(a.title || ""))}</title>`,
                `      <link>${tautan}</link>`,
                `      <guid isPermaLink="true">${tautan}</guid>`,
                a.published_at ? `      <pubDate>${new Date(a.published_at).toUTCString()}</pubDate>` : "",
                a.category ? `      <category>${escapeHtml(a.category)}</category>` : "",
                a.image_url ? `      <enclosure url="${escapeHtml(a.image_url)}" type="image/jpeg" />` : "",
                `      <description>${escapeHtml(ringkas)}</description>`,
                "    </item>"
            ].filter(Boolean).join("\n");
        }).join("\n");

        const xml = [
            '<?xml version="1.0" encoding="UTF-8"?>',
            '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
            "  <channel>",
            "    <title>NexShop News</title>",
            `    <link>${situs}/berita</link>`,
            "    <description>Berita gaming, esports, dan teknologi Indonesia — liputan original NexShop Editorial.</description>",
            "    <language>id-ID</language>",
            `    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>`,
            `    <atom:link href="${situs}/berita/rss.xml" rel="self" type="application/rss+xml" />`,
            barang,
            "  </channel>",
            "</rss>"
        ].filter(Boolean).join("\n");

        res.setHeader("Content-Type", "application/rss+xml; charset=utf-8");
        res.setHeader("Cache-Control", "public, max-age=600");
        res.send(xml);
    } catch (err) {
        console.error("renderRss error:", err && err.message);
        res.status(500).type("text/plain").send("Gagal memuat umpan RSS.");
    }
    };

/**
* GET /berita/sitemap.xml
* Peta situs khusus berita.
*
* KENAPA ADA
*   sitemap.xml utama hanya memuat halaman tetap (beranda, marketplace, dan
*   beberapa halaman lain). Ratusan artikel berita TIDAK ada di sana,
*   sehingga mesin pencari harus menemukannya lewat tautan saja. Portal
*   berita sungguhan selalu menyediakan peta situs berita terpisah supaya
*   seluruh artikel terdaftar.
*
*   Berkas ini dibuat saat diminta (bukan berkas tetap) supaya selalu
*   memuat artikel terbaru tanpa perlu diperbarui manual.
*/
/**
 * GET /berita/news-sitemap.xml
 * Peta situs format Google News. Berbeda dari sitemap biasa:
 *   - hanya artikel 48 jam terakhir (batas Google News)
 *   - memakai namespace news: dengan nama media + bahasa
 * Sitemap ini yang membuat artikel baru cepat terindeks di Google News.
 */
exports.renderGoogleNewsSitemap = async (req, res) => {
try {
const situs = "https://nexshop.cloud";
const batas = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();

const { data, error } = await supabase
    .from("news_articles")
    .select("slug,title,published_at")
    .eq("status", "published")
    .gte("published_at", batas)
    .lte("published_at", new Date().toISOString())
    .order("published_at", { ascending: false })
    .limit(1000);
if (error) throw error;

const baris = (a) => [
    "  <url>",
    `    <loc>${escapeHtml(`${situs}/berita/${encodeURIComponent(a.slug)}`)}</loc>`,
    "    <news:news>",
    "      <news:publication>",
    "        <news:name>NexShop News</news:name>",
    "        <news:language>id</news:language>",
    "      </news:publication>",
    `      <news:publication_date>${new Date(a.published_at).toISOString()}</news:publication_date>`,
    `      <news:title>${escapeHtml(a.title || "")}</news:title>`,
    "    </news:news>",
    "  </url>"
].join("\n");

res.type("application/xml").send([
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">',
    ...(data || []).map(baris),
    "</urlset>"
].join("\n"));
} catch (err) {
console.error("renderGoogleNewsSitemap error:", err && err.message);
res.status(500).type("text/plain").send("Gagal memuat peta situs berita.");
}
};

exports.renderNewsSitemap = async (req, res) => {
try {
const situs = "https://nexshop.cloud";
const semua = [];
let dari = 0;

// Ambil seluruh artikel terbit (dibatasi 5000 URL sesuai batas sitemap)
while (semua.length < 5000) {
    const { data, error } = await supabase
        .from("news_articles")
        .select("slug,updated_at,published_at,category")
        .eq("status", "published")
        .lte("published_at", new Date().toISOString())
        .order("published_at", { ascending: false })
        .range(dari, dari + 999);
    if (error) throw error;
    if (!data || !data.length) break;
    semua.push(...data);
    dari += data.length;
    if (data.length < 1000) break;
}

const url = (loc, lastmod, changefreq, priority) => [
    "  <url>",
    `    <loc>${escapeHtml(loc)}</loc>`,
    lastmod ? `    <lastmod>${new Date(lastmod).toISOString().slice(0, 10)}</lastmod>` : "",
    `    <changefreq>${changefreq}</changefreq>`,
    `    <priority>${priority}</priority>`,
    "  </url>"
].filter(Boolean).join("\n");

const kategori = [...new Set(semua.map((a) => a.category).filter(Boolean))];

const isi = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    url(`${situs}/berita`, new Date().toISOString(), "hourly", "0.9"),
    url(`${situs}/berita/indeks`, new Date().toISOString(), "daily", "0.6"),
    ...kategori.map((k) => url(`${situs}/berita/kategori/${encodeURIComponent(String(k).toLowerCase().replace(/\s+/g, "-"))}`, null, "daily", "0.7")),
    ...semua.map((a) => url(`${situs}/berita/${encodeURIComponent(a.slug)}`, a.updated_at || a.published_at, "weekly", "0.8")),
    "</urlset>"
].join("\n");

res.setHeader("Content-Type", "application/xml; charset=utf-8");
res.setHeader("Cache-Control", "public, max-age=900");
res.send(isi);
} catch (err) {
console.error("renderNewsSitemap error:", err && err.message);
res.status(500).type("text/plain").send("Gagal memuat peta situs.");
}
};
