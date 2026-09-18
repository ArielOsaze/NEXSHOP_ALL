#!/usr/bin/env python3
"""Tambahkan hash CSP untuk script inline marketplace yang berubah.

KENAPA INI KRITIS
  nginx mengizinkan script inline lewat daftar hash SHA-256. Begitu isi
  marketplace.html berubah, hash-nya berubah, dan hash lama tidak lagi cocok
  -> browser MEMBLOKIR seluruh JavaScript marketplace: halaman tampil tapi
  tidak ada katalog, pencarian, atau checkout. Ini sudah pernah terjadi dan
  mematikan marketplace sampai diperbaiki.

KENAPA HASH LAMA DIPERTAHANKAN
  Selama beberapa jam setelah deploy, sebagian browser masih memegang HTML
  lama dari cache. Kalau hash lama dibuang, HTML lama + CSP baru juga
  diblokir. Dua hash diizinkan sekaligus supaya kedua versi jalan.

AMAN
  - Backup sebelum menulis.
  - `nginx -t` diperiksa lewat exit code nginx sendiri (bukan lewat pipe,
    yang pernah membuat rollback tidak jalan).
  - Rollback otomatis kalau validasi gagal.
  - Melaporkan jumlah hash sebelum/sesudah dan memastikan tidak ada yang hilang.
"""

import re
import shutil
import subprocess
import sys

CONF = "/etc/nginx/sites-available/nexshop"
BACKUP = "/tmp/nexshop-before-promo-csp.conf"

NEW = "sha256-4scArDHLgtg3NM86s/yBTxzDQaJnKQa8g2PpSSdX3A8="   # marketplace.html (versi promo)
OLD = "sha256-kV2uHhAdz3CbJvGhQryhdVUsJ1A0GxpL+9r+NV9fCLE="   # marketplace.html (versi sebelumnya)


def hashes(text):
    return set(re.findall(r"sha256-[A-Za-z0-9+/=]{43}=", text))


def malformed(text):
    # Entri yang kehilangan kutip: dua hash menempel dalam satu pasang kutip.
    # Kesalahan ini pernah terjadi dan membuat Chrome mengabaikan KEDUANYA.
    return re.findall(r"'sha256-[^']*\s+sha256-[^']*'", text)


def main():
    src = open(CONF).read()

    if NEW in src:
        print("  hash baru sudah ada; tidak ada yang perlu diubah")
        return 0

    if OLD not in src:
        print("  GAGAL: hash lama tidak ditemukan, jadi titik sisipnya tidak jelas")
        return 2

    before = hashes(src)
    before_bad = malformed(src)

    # Kutip pembuka+penutup lengkap: satu hash per pasang kutip.
    src = src.replace(f"'{OLD}'", f"'{NEW}' '{OLD}'", 1)

    shutil.copy(CONF, BACKUP)
    with open(CONF, "w") as handle:
        handle.write(src)

    check = subprocess.run(["nginx", "-t"], capture_output=True, text=True)
    if check.returncode != 0:
        print("  nginx -t GAGAL - mengembalikan config semula")
        print("  " + (check.stderr or check.stdout).strip().replace("\n", "\n  ")[:400])
        shutil.copy(BACKUP, CONF)
        return 1

    after = hashes(src)
    lost = before - after
    bad = malformed(src)

    print("  nginx -t: OK")
    print(f"  hash baru berkutip : {chr(39) + NEW + chr(39) in src}")
    print(f"  hash lama tetap    : {chr(39) + OLD + chr(39) in src}")
    print(f"  jumlah hash        : {len(before)} -> {len(after)}")
    print(f"  hash hilang        : {len(lost)}" + (f" -> {lost}" if lost else " (tidak ada)"))
    print(f"  kutip rusak        : {len(bad)}" + (f" -> {bad}" if bad else " (tidak ada)"))
    if before_bad:
        print(f"  (sebelumnya sudah ada {len(before_bad)} kutip rusak)")

    return 0 if not lost and not bad else 3


if __name__ == "__main__":
    sys.exit(main())
