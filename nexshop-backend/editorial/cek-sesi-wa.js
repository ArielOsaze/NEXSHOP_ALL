/*
  PERIKSA STATUS SESI WHATSAPP GATEWAY (via API resmi)
  ═══════════════════════════════════════════════════════════════════════

  Health endpoint melaporkan 0 sesi terhubung, padahal notifikasi order
  sukses beberapa jam sebelumnya. Skrip ini memanggil API gateway dengan
  kunci yang tersimpan di pengaturan untuk melihat status sebenarnya.

  PEMAKAIAN
    node cek-sesi-wa.js
*/

const { getWaApiConfig } = require("../config/settings");

(async () => {
    const { url, key, targetNumber } = await getWaApiConfig({ fresh: true });
    console.log("\n  gateway:", url);
    console.log("  nomor target admin:", targetNumber ? targetNumber.slice(0, 6) + "****" + targetNumber.slice(-3) : "(kosong)");

    const jalur = ["/status", "/sessions", "/session", "/api/status", "/api/sessions", "/instance", "/health"];
    for (const j of jalur) {
        try {
            const res = await fetch(url + j, { headers: { "X-API-Key": key }, signal: AbortSignal.timeout(8000) });
            const t = await res.text();
            console.log(`\n  ── ${j} → HTTP ${res.status} ──`);
            console.log("     " + t.slice(0, 400).replace(/\n/g, "\n     "));
        } catch (e) {
            console.log(`\n  ── ${j} → ${e.name === "TimeoutError" ? "timeout" : e.message.slice(0, 60)} ──`);
        }
    }
    console.log("");
})().catch((e) => console.log("  ❌ " + e.message));
