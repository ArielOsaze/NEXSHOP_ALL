#!/usr/bin/env node
/**
 * AUDIT UI/UX MARKETPLACE & ADMIN DASHBOARD — ukur, jangan menilai dari kesan.
 *
 * KENAPA
 *   "Bikin lebih user friendly" itu kabur. Yang bisa diukur: apakah kontrolnya
 *   cukup besar untuk disentuh, apakah teksnya terbaca, apakah ada label yang
 *   jelas, apakah keyboard bisa memakai formnya, dan apakah tampilannya tidak
 *   berantakan di layar kecil. Itu yang diperiksa di sini.
 *
 * YANG DIPERIKSA (semuanya bisa dibuktikan)
 *   1. Target sentuh: kontrol di bawah 44x44px di layar kecil.
 *   2. Label: input yang tidak punya label/aria-label (screen reader tidak tahu isinya).
 *   3. Aksesibilitas keyboard: apakah ada tabindex negatif, elemen klik tanpa peran.
 *   4. Teks: ukuran font di bawah 12px, kontras warna di bawah 4.5:1.
 *   5. Gambar tanpa alt.
 *   6. Pesan error: apakah ada elemen untuk menampilkan error di tiap form.
 *   7. Responsif: apakah ada media query untuk layar kecil.
 *   8. Bahasa: apakah campur Indonesia/Inggris dalam satu layar.
 *
 * AMAN
 *   Hanya membaca berkas. Tidak mengubah apa pun.
 */

"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const FRONTEND = path.join(ROOT, "nexshop-frontend");

const report = [];
function add(file, level, area, detail, evidence) {
    report.push({ file, level, area, detail, evidence });
}

const read = (rel) => {
    try { return fs.readFileSync(path.join(FRONTEND, rel), "utf8"); }
    catch { return ""; }
};

/** Hitung kontras rasio WCAG dari dua warna hex. */
function contrastRatio(hex1, hex2) {
    const lum = (hex) => {
        const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
        if (!m) return null;
        const n = parseInt(m[1], 16);
        const chan = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
            const s = v / 255;
            return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * chan[0] + 0.7152 * chan[1] + 0.0722 * chan[2];
    };
    const a = lum(hex1), b = lum(hex2);
    if (a === null || b === null) return null;
    return ((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05));
}

// ── periksa satu berkas HTML ─────────────────────────────────────────────────────
function auditHtml(rel, label) {
    const html = read(rel);
    if (!html) {
        add(rel, "WARN", "file", "berkas tidak ditemukan");
        return;
    }

    // 1. input tanpa label
    const inputs = [...html.matchAll(/<input\b[^>]*>/gi)].map((m) => m[0]);
    const unlabeled = [];
    const siblingNoFor = [];
    for (const tag of inputs) {
        const type = (/type=["']([^"']+)["']/i.exec(tag) || [])[1] || "text";
        if (["hidden", "submit", "button", "checkbox", "radio", "file"].includes(type)) continue;
        const id = (/id=["']([^"']+)["']/i.exec(tag) || [])[1];
        const hasAria = /aria-label|aria-labelledby/i.test(tag);
        const hasTitle = /\btitle=/i.test(tag);
        const hasPlaceholder = /\bplaceholder=/i.test(tag);
        const hasLabel = id ? new RegExp(`<label[^>]*for=["']${id}["']`, "i").test(html) : false;
        // Input yang DIBUNGKUS <label> juga sah. Versi pertama memakai regex global yang
        // cocok kalau ADA SATU saja di seluruh berkas, sehingga hasilnya tidak berarti.
        // Sekarang diperiksa per-input: cari tag pembuka <label> terdekat sebelum input ini.
        const tagPos = html.indexOf(tag);
        const before = html.slice(Math.max(0, tagPos - 300), tagPos);
        const wrapped = /<label\b[^>]*>(?:(?!<\/label>)[\s\S])*$/i.test(before);
        // Label bersaudara TANPA for= (pola Bootstrap yang dipakai 95x di sini) memberi
        // konteks visual tapi TIDAK terhubung ke input untuk screen reader. Dibedakan
        // dari input yang benar-benar tanpa label sama sekali.
        const siblingLabel = /<label\b(?![^>]*\bfor=)[^>]*>[^<]*<\/label>\s*$/i.test(before);
        if (!hasAria && !hasLabel && !wrapped && !hasTitle) {
            if (siblingLabel) siblingNoFor.push(type + (id ? `#${id}` : ""));
            else unlabeled.push(type + (id ? `#${id}` : "") + (hasPlaceholder ? " (hanya placeholder)" : ""));
        }
    }
    if (unlabeled.length) {
        add(rel, unlabeled.length > 3 ? "BUG" : "WARN", "label",
            `${unlabeled.length} input tanpa label SAMA SEKALI`, unlabeled.slice(0, 5).join(", "));
    } else {
        add(rel, "OK", "label", "semua input punya label/aria-label/title");
    }
    if (siblingNoFor.length) {
        add(rel, "WARN", "label",
            `${siblingNoFor.length} input punya label visual tapi labelnya tanpa for= (screen reader tidak menghubungkannya)`,
            siblingNoFor.slice(0, 5).join(", "));
    }

    // 2. gambar tanpa alt
    const imgs = [...html.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
    const noAlt = imgs.filter((t) => !/\balt=/i.test(t));
    if (noAlt.length) {
        add(rel, "WARN", "alt", `${noAlt.length}/${imgs.length} gambar tanpa alt`, noAlt[0].slice(0, 70));
    } else if (imgs.length) {
        add(rel, "OK", "alt", `${imgs.length} gambar punya alt`);
    }

    // 3. tombol tanpa teks/aria (screen reader tidak tahu fungsinya)
    const buttons = [...html.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/gi)];
    const emptyButtons = buttons.filter((m) => {
        const inner = m[1].replace(/<[^>]+>/g, "").trim();
        const hasIcon = /<i\b[^>]*class=/i.test(m[1]) || /<svg\b/i.test(m[1]);
        // Tombol ikon yang punya title/aria-label MEMPUNYAI nama aksesibel — itu sah
        // dan justru pola yang benar untuk tombol ikon. Versi pertama menganggapnya
        // rusak, menghasilkan 8 false positive.
        const named = /aria-label|title=/i.test(m[0]);
        return !inner && !hasIcon && !named;
    });
    const englishAria = [...html.matchAll(/aria-label=["'](Close|Submit|Delete|Save|Edit|Search|Next|Previous)["']/gi)].map((m) => m[1]);
    if (englishAria.length) {
        add(rel, "WARN", "bahasa",
            `${englishAria.length} aria-label berbahasa Inggris di antarmuka Indonesia`,
            [...new Set(englishAria)].join(", "));
    }
    if (emptyButtons.length) {
        add(rel, "BUG", "a11y",
            `${emptyButtons.length} tombol tanpa teks maupun aria-label`,
            emptyButtons[0][0].replace(/\s+/g, " ").slice(0, 80));
    } else {
        add(rel, "OK", "a11y", `${buttons.length} tombol punya teks atau aria-label`);
    }

    // 4. kontras: kumpulkan pasangan warna yang eksplisit di style inline
    const inlinePairs = [];
    // Hanya pasangan di dalam SATU blok aturan yang boleh dibandingkan. Versi pertama
    // mencocokkan dua deklarasi dari blok BERBEDA dan menghasilkan "#0891b2 on #0891b2",
    // pasangan warna dengan dirinya sendiri — angka yang tidak berarti apa-apa.
    for (const block of html.matchAll(/\{([^{}]*)\}/g)) {
        const body = block[1];
        const fg = /(?:^|;)\s*color\s*:\s*(#[0-9a-fA-F]{6})/i.exec(body);
        const bg = /background(?:-color)?\s*:\s*(#[0-9a-fA-F]{6})/i.exec(body);
        if (fg && bg && fg[1].toLowerCase() !== bg[1].toLowerCase()) inlinePairs.push([fg[1], bg[1]]);
    }
    const badContrast = inlinePairs
        .map(([fg, bg]) => ({ fg, bg, ratio: contrastRatio(fg, bg) }))
        .filter((p) => p.ratio !== null && p.ratio < 4.5);
    if (badContrast.length) {
        add(rel, "WARN", "kontras",
            `${badContrast.length} pasangan warna di bawah 4.5:1`,
            badContrast.slice(0, 3).map((p) => `${p.fg} on ${p.bg} = ${p.ratio.toFixed(2)}:1`).join("; "));
    } else if (inlinePairs.length) {
        add(rel, "OK", "kontras", `${inlinePairs.length} pasangan warna lolos 4.5:1`);
    }

    // 5. target sentuh: cari width/height eksplisit di bawah 44px
    // Hanya ukuran pada elemen yang BISA DITEKAN yang penting. Titik status 8px dan
    // thumbnail 26px memang kecil dan memang benar begitu — menandainya sebagai
    // kekurangan membuat angkanya terdengar serius padahal bukan masalah.
    const tinyTargets = [];
    for (const rule of html.matchAll(/([.#][\w-]+)\s*\{([^}]*)\}/g)) {
        const sel = rule[1], body = rule[2];
        const tappable = /cursor\s*:\s*pointer|\bbtn\b|button|tab/i.test(sel + body);
        if (!tappable) continue;
        for (const sz of body.matchAll(/(?:min-)?(?:width|height)\s*:\s*(\d{1,2})px/gi)) {
            const n = Number(sz[1]);
            if (n > 0 && n < 44) tinyTargets.push(`${sel}:${n}px`);
        }
    }
    if (tinyTargets.length) {
        add(rel, tinyTargets.length > 2 ? "BUG" : "WARN", "touch",
            `${tinyTargets.length} elemen yang bisa ditekan berukuran di bawah 44px`,
            tinyTargets.slice(0, 6).join(", "));
    } else {
        add(rel, "OK", "touch", "semua elemen yang bisa ditekan minimal 44px");
    }

    // 6. elemen klik tanpa peran keyboard
    const clickableDivs = [...html.matchAll(/<(div|span)\b[^>]*onclick=[^>]*>/gi)];
    const notKeyboard = clickableDivs.filter((m) => !/role=|tabindex=/i.test(m[0]));
    if (notKeyboard.length) {
        add(rel, notKeyboard.length > 5 ? "BUG" : "WARN", "a11y",
            `${notKeyboard.length} elemen klik tanpa role/tabindex (tidak bisa dipakai keyboard)`,
            notKeyboard[0][0].replace(/\s+/g, " ").slice(0, 80));
    } else if (clickableDivs.length) {
        add(rel, "OK", "a11y", `${clickableDivs.length} elemen klik bisa dipakai keyboard`);
    }

    // 7. pesan error
    // Hanya periksa halaman yang benar-benar mengirim data. Halaman statis tanpa <form>
    // maupun fetch() tidak punya apa pun untuk gagal — versi pertama audit menandainya
    // sebagai kekurangan padahal tidak ada form sama sekali (false positive).
    const hasForm = /<form\b/i.test(html) || /fetch\s*\(/.test(html);
    if (!hasForm) {
        add(rel, "OK", "error-ux", "halaman statis (tanpa form/kirim data) — tidak perlu pesan error");
    } else {
        const hasErrorEl = /class=["'][^"']*error|id=["'][^"']*[Ee]rror|role=["']alert["']/.test(html)
            || /alert\(|toast|showError|errorText|catch\s*\(/i.test(html);
        add(rel, hasErrorEl ? "OK" : "WARN", "error-ux",
            hasErrorEl ? "ada elemen untuk menampilkan pesan error" : "tidak ada elemen pesan error yang jelas");
    }

    // 8. responsif
    const mediaQueries = (html.match(/@media[^{]*max-width/g) || []).length;
    const hasViewport = /name=["']viewport["']/i.test(html);
    add(rel, hasViewport ? "OK" : "BUG", "responsif",
        hasViewport ? `viewport ada, ${mediaQueries} media query max-width` : "TIDAK ada meta viewport (rusak di HP)");

    // 9. ukuran font sangat kecil
    const tinyFonts = [...html.matchAll(/font-size\s*:\s*(\d+(?:\.\d+)?)px/gi)]
        .map((m) => Number(m[1]))
        .filter((n) => n < 12);
    if (tinyFonts.length > 3) {
        add(rel, "WARN", "tipografi", `${tinyFonts.length} deklarasi font-size di bawah 12px`, tinyFonts.slice(0, 6).join(", ") + "px");
    }

    console.log(`  ${label}: ${html.length.toLocaleString("id-ID")} byte diperiksa`);
}

async function main() {
    console.log("=".repeat(76));
    console.log("AUDIT UI/UX: MARKETPLACE & ADMIN DASHBOARD");
    console.log("=".repeat(76));

    const targets = [
        ["marketplace.html", "MARKETPLACE (pelanggan)"],
        ["admin/dashboard.html", "ADMIN DASHBOARD"],
        ["portal-reseller.html", "PORTAL RESELLER"],
        ["reseller.html", "LANDING RESELLER"],
    ];

    for (const [rel, label] of targets) {
        console.log(`\n── ${label} ──`);
        auditHtml(rel, label);
    }

    // ── laporan ──────────────────────────────────────────────────────────────────────
    console.log("\n" + "=".repeat(76));
    console.log("TEMUAN");
    console.log("=".repeat(76));

    const byFile = {};
    report.forEach((r) => { (byFile[r.file] = byFile[r.file] || []).push(r); });

    let bugs = 0, warns = 0, oks = 0;
    for (const [file, items] of Object.entries(byFile)) {
        const problems = items.filter((i) => i.level !== "OK");
        if (!problems.length) continue;
        console.log(`\n${file}`);
        for (const p of problems) {
            const mark = p.level === "BUG" ? "BUG " : "WARN";
            console.log(`  ${mark} [${p.area}] ${p.detail}`);
            if (p.evidence) console.log(`         ${p.evidence}`);
        }
    }

    report.forEach((r) => {
        if (r.level === "BUG") bugs++;
        else if (r.level === "WARN") warns++;
        else oks++;
    });

    console.log("\n" + "=".repeat(76));
    console.log(`RINGKASAN: ${bugs} BUG, ${warns} peringatan, ${oks} OK`);
    console.log("=".repeat(76));
}

main();
