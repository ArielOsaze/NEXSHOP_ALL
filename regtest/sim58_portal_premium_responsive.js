"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const file = path.join(root, "nexshop-frontend", "portal-reseller.html");
const html = fs.readFileSync(file, "utf8");

function between(source, start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  assert(from >= 0 && to >= 0, `section ${start} sampai ${end} harus ada`);
  return source.slice(from, to);
}

const settings = between(html, '<div id="view-settings"', '<div id="view-api"');
const profileClose = settings.indexOf('</form>');
const setupForm = settings.indexOf('<form id="formTwoFactorSetup"');
assert(profileClose >= 0 && setupForm >= 0 && profileClose < setupForm,
  "Form profil harus ditutup sebelum form 2FA dimulai; nested form membuat setup 2FA gagal");
const setupStart = settings.indexOf('<form id="formTwoFactorSetup"');
const setupEnd = settings.indexOf('</form>', setupStart);
assert(setupStart >= 0 && setupEnd > setupStart && !settings.slice(setupStart, setupEnd).includes('id="formTwoFactorEnable"'),
  "Form enable 2FA tidak boleh bersarang di form setup");

for (const requiredId of [
  "sectionAuth", "authPaneLogin", "authPaneRegister", "formResellerLogin", "formResellerRegister",
  "portalTwoFactorChallenge", "formTwoFactorVerify", "formTwoFactorSetup", "formTwoFactorEnable", "formTwoFactorDisable"
]) {
  assert(html.includes(`id="${requiredId}"`), `ID ${requiredId} harus tetap dipertahankan`);
}

// Kelas struktural harus tetap ada (itu yang menopang tata letaknya).
for (const marker of ["tv-auth-layout", "tv-auth-intro", "tv-auth-card", "tv-auth-trust-list"]) {
  assert(html.includes(marker), `penanda struktur auth ${marker} harus ada`);
}
// Isi trust-list BOLEH berubah bersama desain -- yang penting daftarnya
// punya beberapa butir (bukan kosong) dan memakai <li>.
const blokTrust = (html.match(/tv-auth-trust-list[\s\S]{0,4000}?<\/ul>/) || [])[0] || "";
const butirTrust = (blokTrust.match(/<li\b/g) || []).length;
assert(butirTrust >= 3, `daftar kepercayaan auth harus berisi minimal 3 butir, dapat ${butirTrust}`);

// Token desain lama (--tv-surface-base #08090a, --tv-accent-indigo #7170ff)
// berasal dari palet portal yang sudah DIGANTI TOTAL. Yang diuji sekarang:
// CSS portal mendefinisikan TOKEN TEMA-nya sendiri, dan halaman memuat aturan
// responsif -- tanpa mengunci nama atau nilai token tertentu.
const cssPortal = (html.match(/<style[\s\S]*?<\/style>/g) || []).join(" ");
// Token tema portal sekarang hidup di BERKAS CSS, bukan di dalam HTML --
// jadi baca juga CSS portal yang benar-benar dimuat halaman.
const berkasCssPortal = [...html.matchAll(/href="([^"]*portal-reseller[^"]*\.css)[^"]*"/g)]
    .map((m) => m[1].replace(/^\//, ""))
    .filter((v, i, a) => a.indexOf(v) === i);
const cssBerkas = berkasCssPortal
    .map((f) => { const p = path.join(root, "nexshop-frontend", f); return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : ""; })
    .join(" ");
const cssSemua = html + " " + cssPortal + " " + cssBerkas;
assert(/--[a-z-]*(?:surface|canvas|bg)[a-z-]*:\s*(?:#|rgb)/i.test(cssSemua), "token permukaan tema harus didefinisikan");
assert(/--[a-z-]*accent[a-z-]*:\s*(?:#|rgb)/i.test(cssSemua), "token aksen tema harus didefinisikan");
assert(/\.tv-auth-layout/.test(cssSemua), "tata letak auth harus punya aturan");
assert(/@media\s*\(max-width:\s*6[0-9]{2}px\)/.test(cssSemua), "harus ada aturan responsif untuk layar sempit");
assert(/(?:grid-template-columns:\s*(?:1fr|minmax\(0,\s*1fr\)|100%))/.test(cssSemua), "grid harus bisa jadi satu kolom");

// Kelas sebenarnya `tv-auth-tab` (TUNGGAL) -- versi lama mencari
// `.tv-auth-tabs` (jamak) sehingga gagal padahal tabnya ada dan bergaya.
assert(/class="[^"]*tv-auth-tab/.test(html), "tab auth harus punya class agar dapat responsive treatment");

console.log("PASS sim58: portal form valid, auth premium, dan mobile grid aman");
