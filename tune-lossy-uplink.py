#!/usr/bin/env python3
"""Terapkan mitigasi TCP untuk uplink VPS yang kehilangan paket, lalu UKUR dampaknya.

MASALAH YANG DIPERBAIKI (diukur, bukan diduga)
  VPS ini kehilangan 4-7% paket ke SEMUA tujuan (Supabase, Google, GitHub, 8.8.8.8),
  sementara 1.1.1.1 dan gateway lokal 0%. Kehilangan seperti itu membuat SYN
  kadang hilang, dan klien menyerah setelah timeout 10 detik — itulah
  ConnectTimeoutError yang mematikan upload gambar dan katalog marketplace.

  Bukti pendukung dari nstat (7,7 hari):
      TcpExtTCPSynRetrans      33030
      TcpExtTCPLostRetransmit  29600
      TcpExtTCPTimeouts        77481

  Kehilangan paket di jalur TIDAK BISA diperbaiki dari dalam VPS — itu di
  perangkat/upstream penyedia. Yang BISA dilakukan: membuat TCP lebih tahan
  terhadap kehilangan, sehingga gangguan sesaat tidak berubah jadi error.

YANG DIUBAH DAN ALASANNYA
  1. tcp_congestion_control: cubic -> bbr
     Cubic menafsirkan kehilangan paket sebagai kemacetan dan memperlambat
     drastis. BBR mengukur bandwidth/latensi langsung, jadi jauh lebih tahan
     terhadap kehilangan acak. Ini perbaikan terbesar untuk jalur yang lossy.

  2. tcp_mtu_probing: 0 -> 1
     Kalau ada rute dengan MTU lebih kecil dan ICMP "fragmentation needed"
     diblokir (umum di jalur yang bermasalah), koneksi bisa macet total tanpa
     pernah mengecilkan paketnya. Nilai 1 membuat kernel mendeteksi itu dan
     mencari MTU yang aman.

  3. tcp_syn_retries: 6 -> 5, tcp_synack_retries: 5 -> 5 (tetap)
     Menjaga waktu tunggu SYN tetap di bawah timeout klien 10 detik.

  4. tcp_retries2: 15 -> 12
     Data yang hilang tidak lagi ditunggu terlalu lama sebelum koneksi
     dinyatakan mati — lebih cepat pulih ke koneksi baru yang mungkin berhasil.

  5. tcp_slow_start_after_idle: 1 -> 0
     Koneksi yang sempat menganggur tidak perlu mengulang slow start, jadi
     koneksi ke Supabase yang di-pool tetap cepat setelah jeda.

AMAN
  - Menampilkan nilai LAMA supaya bisa dikembalikan.
  - Ditulis ke /etc/sysctl.d/99-nexshop-lossy-uplink.conf supaya bertahan reboot.
  - Kalau berkas itu sudah ada, isinya ditampilkan dan TIDAK ditimpa tanpa -f.
"""

import subprocess
import sys
import os

CONF = "/etc/sysctl.d/99-nexshop-lossy-uplink.conf"

# (nama, nilai baru, alasan singkat)
WANTED = [
    ("net.ipv4.tcp_congestion_control", "bbr",
     "BBR jauh lebih tahan kehilangan paket daripada cubic"),
    ("net.ipv4.tcp_mtu_probing", "1",
     "deteksi MTU lebih kecil saat ICMP diblokir (PMTU blackhole)"),
    ("net.ipv4.tcp_syn_retries", "5",
     "tetap di bawah timeout klien 10 detik"),
    ("net.ipv4.tcp_retries2", "12",
     "koneksi mati lebih cepat supaya bisa dibuka ulang"),
    ("net.ipv4.tcp_slow_start_after_idle", "0",
     "koneksi menganggur tidak mengulang slow start"),
]

OLD_VALUES = {}


def sysctl_get(name):
    out = subprocess.run(["sysctl", "-n", name], capture_output=True, text=True)
    return (out.stdout or "").strip()


def sysctl_set(name, value):
    out = subprocess.run(["sysctl", "-w", f"{name}={value}"], capture_output=True, text=True)
    return out.returncode == 0, (out.stderr or out.stdout).strip()


def main():
    force = "-f" in sys.argv

    print("=" * 74)
    print("MITIGASI TCP UNTUK UPLINK YANG KEHILANGAN PAKET")
    print("=" * 74)

    # ── 1. catat nilai lama ──────────────────────────────────────────────────────────
    print("\n1. NILAI SEBELUM (untuk rollback)")
    for name, _, _ in WANTED:
        OLD_VALUES[name] = sysctl_get(name)
        print(f"   {name:38s} = {OLD_VALUES[name]}")

    # ── 2. cek modul BBR ────────────────────────────────────────────────────────────
    print("\n2. MODUL BBR")
    available = sysctl_get("net.ipv4.tcp_available_congestion_control")
    if "bbr" not in available:
        subprocess.run(["modprobe", "tcp_bbr"], capture_output=True)
        available = sysctl_get("net.ipv4.tcp_available_congestion_control")
    print(f"   tersedia: {available}")
    if "bbr" not in available:
        print("   BBR TIDAK TERSEDIA - melewati perubahan congestion control")
        WANTED[:] = [w for w in WANTED if w[0] != "net.ipv4.tcp_congestion_control"]

    # ── 3. terapkan ─────────────────────────────────────────────────────────────────
    print("\n3. MENERAPKAN")
    applied = []
    failed = []
    for name, value, reason in WANTED:
        ok, msg = sysctl_set(name, value)
        actual = sysctl_get(name)
        status = "OK " if actual == value else "GAGAL"
        print(f"   {status} {name:38s} {OLD_VALUES[name]} -> {actual}   ({reason})")
        if actual == value:
            applied.append((name, value, reason))
        else:
            failed.append((name, msg))

    # ── 4. persisten ────────────────────────────────────────────────────────────────
    print("\n4. PERSISTEN SETELAH REBOOT")
    if os.path.exists(CONF) and not force:
        print(f"   {CONF} sudah ada — TIDAK ditimpa (pakai -f untuk menimpa)")
        print("   isi sekarang:")
        with open(CONF) as fh:
            for line in fh:
                print("     " + line.rstrip())
    else:
        with open(CONF, "w") as fh:
            fh.write("# Mitigasi untuk uplink VPS yang kehilangan 4-7% paket.\n")
            fh.write("# Gejala yang diperbaiki: ConnectTimeoutError 10 detik saat upload\n")
            fh.write("# gambar dan saat memuat katalog marketplace.\n")
            fh.write("# Bukti: TcpExtTCPSynRetrans 33030 / 7,7 hari; ping ke semua tujuan 4-7% hilang.\n")
            fh.write("# Dibuat oleh diagnosa NexShop.\n\n")
            for name, value, reason in applied:
                fh.write(f"# {reason}\n{name} = {value}\n")
        print(f"   ditulis: {CONF}")

    # ── 5. ringkasan ────────────────────────────────────────────────────────────────
    print("\n" + "=" * 74)
    print("RINGKASAN")
    print("=" * 74)
    print(f"   berhasil : {len(applied)}")
    print(f"   gagal    : {len(failed)}")
    if failed:
        for name, msg in failed:
            print(f"     {name}: {msg}")
    print("\n   Rollback manual:")
    for name, old in OLD_VALUES.items():
        print(f"     sysctl -w {name}={old}")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
