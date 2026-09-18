#!/usr/bin/env node
/**
 * Catat kesehatan jaringan VPS tiap beberapa menit, dan LAPORKAN saat memburuk.
 *
 * KENAPA
 *   Gangguan uplink di VPS ini bersifat episodik: saat diukur 100 koneksi
 *   berturut-turut hasilnya 0% hilang, tapi nstat mencatat 33030 SYN retransmit
 *   dalam 7,7 hari. Artinya pengukuran sesaat TIDAK BISA menangkapnya — yang
 *   dibutuhkan adalah catatan terus-menerus, sehingga kejadian berikutnya punya
 *   bukti berupa angka, bukan ingatan.
 *
 *   Catatan ini juga membuat retry di aplikasi bisa dinilai: kalau log ini
 *   menunjukkan gangguan pada jam tertentu, dan tidak ada error aplikasi pada
 *   jam itu, berarti retry bekerja.
 *
 * YANG DICATAT
 *   - SYN retransmit & TCP timeout (pertambahan sejak pemeriksaan terakhir)
 *   - waktu buka koneksi ke Supabase (p50 dari 10 percobaan)
 *   - jumlah koneksi gagal
 *
 * CARA PAKAI
 *   node net-monitor.js              -> sekali, cetak ringkasan
 *   node net-monitor.js --daemon     -> jalan terus, tulis ke berkas log
 *
 * BERKAS
 *   /var/log/nexshop-net-health.log   (satu baris JSON per pemeriksaan)
 */

"use strict";

const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const BACKEND = __dirname;
require(path.join(BACKEND, "node_modules", "dotenv")).config({ path: path.join(BACKEND, ".env") });

const HOST = new URL(process.env.SUPABASE_URL).host;
const LOG = process.env.NET_MONITOR_LOG || "/var/log/nexshop-net-health.log";
const INTERVAL_MS = Number(process.env.NET_MONITOR_INTERVAL_MS || 5 * 60 * 1000);
const PROBES = 10;

function sh(cmd) {
    try { return execSync(cmd, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); }
    catch { return ""; }
}

function counters() {
    const out = sh("nstat -az 2>/dev/null");
    const get = (n) => {
        const m = new RegExp(`^${n}\\s+(\\d+)`, "m").exec(out);
        return m ? Number(m[1]) : 0;
    };
    return {
        syn: get("TcpExtTCPSynRetrans"),
        lost: get("TcpExtTCPLostRetransmit"),
        timeout: get("TcpExtTCPTimeouts"),
        fails: get("TcpAttemptFails"),
    };
}

/** Nilai terakhir, supaya yang dicatat adalah PERTAMBAHAN bukan total. */
const STATE = "/var/lib/nexshop-net-monitor.json";

function loadState() {
    try { return JSON.parse(fs.readFileSync(STATE, "utf8")); }
    catch { return null; }
}

function saveState(obj) {
    try {
        fs.mkdirSync(path.dirname(STATE), { recursive: true });
        fs.writeFileSync(STATE, JSON.stringify(obj));
    } catch (_) { /* tidak fatal */ }
}

async function probe() {
    const times = [];
    let failed = 0;
    for (let i = 0; i < PROBES; i++) {
        const t0 = Date.now();
        try {
            await fetch(`https://${HOST}/storage/v1/`, { signal: AbortSignal.timeout(12000) });
            times.push(Date.now() - t0);
        } catch (_) { failed++; }
    }
    times.sort((a, b) => a - b);
    return {
        ok: times.length,
        failed,
        p50: times.length ? times[Math.floor(times.length / 2)] : null,
        max: times.length ? times[times.length - 1] : null,
    };
}

function verdict(entry, prev) {
    const synDelta = prev ? entry.syn - prev.syn : 0;
    const problems = [];
    if (entry.failed > 0) problems.push(`${entry.failed}/${PROBES} koneksi gagal`);
    if (entry.p50 !== null && entry.p50 > 500) problems.push(`p50 lambat ${entry.p50}ms`);
    if (synDelta > 3) problems.push(`${synDelta} SYN perlu diulang`);
    if (entry.timeoutDelta > 20) problems.push(`${entry.timeoutDelta} TCP timeout`);
    return problems;
}

async function once({ quiet = false } = {}) {
    const now = new Date();
    const c = counters();
    const prev = loadState();
    const p = await probe();

    const entry = {
        at: now.toISOString(),
        local: now.toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }),
        syn: c.syn,
        lost: c.lost,
        timeout: c.timeout,
        fails: c.fails,
        synDelta: prev ? c.syn - prev.syn : null,
        timeoutDelta: prev ? c.timeout - prev.timeout : null,
        probeOk: p.ok,
        probeFailed: p.failed,
        p50: p.p50,
        max: p.max,
        congestion: sh("sysctl -n net.ipv4.tcp_congestion_control"),
    };
    entry.problems = verdict(entry, prev);

    saveState({ syn: c.syn, lost: c.lost, timeout: c.timeout, fails: c.fails });

    try {
        fs.appendFileSync(LOG, JSON.stringify(entry) + "\n");
    } catch (error) {
        if (!quiet) console.error("tidak bisa menulis log:", error.message);
    }

    if (!quiet) {
        const status = entry.problems.length ? "PERLU DIPERHATIKAN" : "SEHAT";
        console.log(`[${entry.local}] ${status}`);
        console.log(`  koneksi   : ${entry.probeOk}/${PROBES} berhasil, p50 ${entry.p50}ms, max ${entry.max}ms`);
        console.log(`  SYN ulang : +${entry.synDelta ?? "?"} sejak pemeriksaan lalu`);
        console.log(`  TCP timeout: +${entry.timeoutDelta ?? "?"}`);
        console.log(`  congestion: ${entry.congestion}`);
        if (entry.problems.length) entry.problems.forEach((x) => console.log(`  !! ${x}`));
    }

    return entry;
}

async function main() {
    if (!process.argv.includes("--daemon")) {
        await once();
        return;
    }
    console.log(`net-monitor: memantau tiap ${INTERVAL_MS / 1000} detik -> ${LOG}`);
    for (;;) {
        try { await once({ quiet: true }); } catch (_) { /* lanjut saja */ }
        await new Promise((r) => setTimeout(r, INTERVAL_MS));
    }
}

main().catch((e) => { console.error("UNCAUGHT", e?.stack || e); process.exit(1); });
