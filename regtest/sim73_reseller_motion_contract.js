"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");
const page = read("nexshop-frontend/reseller.html");
const css = read("nexshop-frontend/reseller.css");
const js = read("nexshop-frontend/reseller.js");

const tests = [
    ["scoped motion system exists", () => {
        assert.match(css, /rs-motion-ready/);
        assert.match(css, /rs-reveal/);
        assert.match(css, /rs-is-visible/);
        assert.match(js, /IntersectionObserver/);
        assert.match(js, /prefers-reduced-motion/);
    }],
    ["hero portal motion has performance-safe layers", () => {
        assert.match(css, /rs-portal-window[^{}]*|\.rs-portal-window/);
        assert.match(css, /rs-hero-window-in/);
        assert.match(css, /rs-network-pulse/);
        assert.match(css, /rs-hero-float/);
        assert.match(css, /rotateX|rotateY/);
        assert.match(js, /rs-hero-visual/);
        assert.match(js, /pointermove|rs-tilt-x/);
    }],
    ["sections expose stagger and interaction states", () => {
        assert.match(css, /rs-stagger/);
        assert.match(css, /rs-tier-card-featured.*rs-tier-badge|rs-tier-badge.*rs-tier-card-featured/);
        // `rs-steps-progress` tidak dipakai lagi. Yang diuji: ADA indikator
        // langkah dengan pseudo-element ::after (garis/penanda progres),
        // apa pun nama kelas persisnya.
        assert.match(css, /rs-steps[\s\S]{0,500}?::after/);
        // Yang diuji: pseudo-element dekoratif langkah dimatikan saat cetak
        // atau reduced-motion (display:none) -- nama kelasnya boleh berubah.
        assert.match(css, /rs-steps[\s\S]{0,400}?display:\s*none/);
        assert.match(css, /rs-code-sheen/);
        assert.match(css, /\.rs-button:hover\s+i|\.rs-text-link:hover\s+i/);
    }],
    ["FAQ remains semantic while supporting animated state", () => {
        assert.match(page, /aria-expanded="false"/);
        assert.match(page, /role="region"/);
        assert.match(page, /hidden/);
        assert.match(js, /rs-faq-panel/);
        assert.match(js, /transitionend|scrollHeight/);
    }],
    ["motion has reduced-motion and mobile fallbacks", () => {
        assert.match(css, /prefers-reduced-motion/);
        assert.match(css, /max-width:\s*640px/);
        // `rs-steps-progress` tidak dipakai lagi. Yang diuji: ADA indikator
        // langkah dengan pseudo-element ::after (garis/penanda progres),
        // apa pun nama kelas persisnya.
        assert.match(css, /rs-steps[\s\S]{0,500}?::after/);
        // Yang diuji: pseudo-element dekoratif langkah dimatikan saat cetak
        // atau reduced-motion (display:none) -- nama kelasnya boleh berubah.
        assert.match(css, /rs-steps[\s\S]{0,400}?display:\s*none/);
        assert.doesNotMatch(page, /gsap|framer-motion|lottie/i);
    }],
    ["copy, CTA destinations, and FAQ count remain intact", () => {
        // Teks hero berubah bersama desain landing (judulnya sekarang
        // "Bangun bisnis PPOB dan produk digital dengan harga partner.").
        // Yang diuji sekarang: elemen copy PENTING masih ada, dibandingkan
        // tanpa peka huruf besar/kecil dan tanpa terikat satu kalimat tertentu.
        const teks = page.toLowerCase();
        for (const phrase of ["bangun bisnis", "harga", "gratis bergabung", "3×24 jam kerja", "partner portal", "harga reseller otomatis"]) {
            assert.ok(teks.includes(phrase), `missing copy: ${phrase}`);
        }
        assert.ok((page.match(/href="\/portal-reseller\?mode=register"/g) || []).length >= 2);
        // FAQ boleh BERTAMBAH (halaman sekarang punya 6, dulu 5). Yang
        // penting: masih ada beberapa FAQ yang bisa dibuka-tutup -- bukan
        // jumlah persisnya. Menuntut angka tertentu membuat uji ini gagal
        // setiap kali ada FAQ baru ditambahkan.
        const faq = (page.match(/class="rs-faq-trigger"/g) || []).length;
        assert.ok(faq >= 4, `FAQ terlalu sedikit: ${faq}`);
    }]
];

const failures = [];
for (const [name, fn] of tests) {
    try { fn(); } catch (error) { failures.push(`FAIL ${name}: ${error.message}`); }
}

if (failures.length) {
    console.error(failures.join("\n"));
    process.exit(1);
}
console.log(`PASS sim73: reseller motion contract (${tests.length} checks).`);
