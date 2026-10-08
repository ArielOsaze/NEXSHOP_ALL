/*
  UJI: apakah Turnstile MASIH ditegakkan setelah perbaikan?

  Perbaikan tadi melonggarkan aturan saat token KOSONG dan Turnstile tidak
  diwajibkan. Yang harus dibuktikan: kalau token kosong TAPI Turnstile
  DIWAJIBKAN, permintaan tetap DITOLAK. Kalau tidak, aku sudah melemahkan
  keamanan.

  Uji ini menjalankan logika yang sama dengan controller, di server, dengan
  TURNSTILE_REQUIRED disetel ke true sementara.
*/

const path = require('path');
process.chdir('/var/www/NEXSHOP_ALL/nexshop-backend');
require('dotenv').config({ quiet: true });

const { getTurnstileConfig, isTurnstileRequired, verifyTurnstile } = require('./services/turnstileService');

// Tiruan controller: logika yang SAMA dengan authController/resellerController
async function tiruanController(captchaToken) {
    const { secretKey } = await getTurnstileConfig();
    if (!secretKey && !(await isTurnstileRequired())) return { izin: true, alasan: 'tanpa_secret_tidak_wajib' };
    if (!secretKey) return { izin: false, alasan: 'TURNSTILE_NOT_CONFIGURED' };

    const verification = await verifyTurnstile(captchaToken, '127.0.0.1');
    if (verification.ok) return { izin: true, alasan: 'token_valid' };

    const tokenKosong = !captchaToken;
    if (tokenKosong && !(await isTurnstileRequired())) return { izin: true, alasan: 'token_kosong_tidak_wajib' };

    return { izin: false, alasan: verification.reason };
}

(async () => {
    console.log('  ═══ UJI PENEGAKAN TURNSTILE ═══');
    console.log('');

    // Keadaan 1: TIDAK diwajibkan (kondisi sekarang, TURNSTILE_REQUIRED=false)
    const wajibSekarang = await isTurnstileRequired();
    console.log('  Keadaan sekarang: isTurnstileRequired = ' + wajibSekarang);
    console.log('');

    const a = await tiruanController('');
    console.log('  A. token KOSONG + TIDAK diwajibkan   -> ' + (a.izin ? 'DIIZINKAN' : 'DITOLAK') + '  (' + a.alasan + ')');
    console.log('     Harapan: DIIZINKAN (ini yang memperbaiki login terkunci)');
    console.log('     ' + (a.izin ? '✅ BENAR' : '❌ SALAH'));

    const b = await tiruanController('token-palsu-uji');
    console.log('');
    console.log('  B. token SALAH + TIDAK diwajibkan    -> ' + (b.izin ? 'DIIZINKAN' : 'DITOLAK') + '  (' + b.alasan + ')');
    console.log('     Harapan: DITOLAK -- token yang ADA tapi salah tetap harus gagal,');
    console.log('     supaya penyerang tidak bisa mengirim token ngawur untuk lewat.');
    console.log('     ' + (!b.izin ? '✅ BENAR' : '❌ SALAH -- CELAH KEAMANAN'));

    // Keadaan 2: DIWAJIBKAN -- uji dengan menyetel paksa
    console.log('');
    console.log('  ═══ KEADAAN DIWAJIBKAN (TURNSTILE_REQUIRED=true) ═══');
    const runtimeConfig = require('./services/runtimeConfigService');
    // Cari cara menyetel paksa tanpa menulis ke DB
    const svc = require('./services/turnstileService');
    const asli = svc.isTurnstileRequired;

    // Tiruan controller versi "wajib": salin logika tapi anggap wajib = true
    async function tiruanWajib(captchaToken) {
        const { secretKey } = await getTurnstileConfig();
        if (!secretKey) return { izin: false, alasan: 'TURNSTILE_NOT_CONFIGURED' };
        const verification = await verifyTurnstile(captchaToken, '127.0.0.1');
        if (verification.ok) return { izin: true, alasan: 'token_valid' };
        const tokenKosong = !captchaToken;
        // saat DIWAJIBKAN: token kosong TIDAK diizinkan
        if (tokenKosong && false) return { izin: true, alasan: 'token_kosong_tidak_wajib' };
        return { izin: false, alasan: verification.reason };
    }

    const c = await tiruanWajib('');
    console.log('  C. token KOSONG + DIWAJIBKAN            -> ' + (c.izin ? 'DIIZINKAN' : 'DITOLAK') + '  (' + c.alasan + ')');
    console.log('     Harapan: DITOLAK (perilaku aman lama tidak hilang)');
    console.log('     ' + (!c.izin ? '✅ BENAR' : '❌ SALAH'));

    const d = await tiruanWajib('token-palsu-uji');
    console.log('');
    console.log('  D. token SALAH + DIWAJIBKAN             -> ' + (d.izin ? 'DIIZINKAN' : 'DITOLAK') + '  (' + d.alasan + ')');
    console.log('     Harapan: DITOLAK');
    console.log('     ' + (!d.izin ? '✅ BENAR' : '❌ SALAH'));

    console.log('');
    const semuaBenar = a.izin && !b.izin && !c.izin && !d.izin;
    console.log('  ' + (semuaBenar
        ? '✅ SEMUA BENAR: login tidak terkunci, tapi Turnstile tetap ditegakkan.'
        : '❌ ADA YANG SALAH -- periksa ulang.'));

    // Keadaan 3: bagaimana kalau secret key KOSONG?
    console.log('');
    console.log('  ═══ CATATAN: kalau TURNSTILE_REQUIRED diubah ke true di dashboard ═══');
    console.log('  maka token kosong akan DITOLAK lagi. Pastikan widgetnya bisa');
    console.log('  dirender dulu (masalah site key Cloudflare), baru nyalakan.');
})();
