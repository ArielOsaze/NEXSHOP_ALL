#!/usr/bin/env python3
"""Tambahkan hash CSP baru untuk script inline marketplace.html ke config nginx LIVE.

KENAPA INI PERLU SEGERA
  CSP di nginx memakai hash SHA-256 dari tiap <script> inline. Begitu isi
  marketplace.html berubah (menambah field nominal), hash-nya ikut berubah dan
  hash LAMA tidak lagi cocok. Akibatnya browser MEMBLOKIR seluruh script
  marketplace: halaman tampil, tapi tidak ada tombol, pencarian, atau checkout
  yang berfungsi. Jadi ini bukan sekadar "test merah" — halamannya rusak.

KENAPA HASH LAMA DIPERTAHANKAN
  Selama beberapa jam setelah deploy, sebagian browser masih memegang HTML lama
  dari cache. Kalau hash lama dibuang, HTML lama + CSP baru juga diblokir. Dua
  hash diizinkan sekaligus supaya kedua versi jalan; yang lama bisa dibuang nanti.

AMAN
  - Backup dibuat sebelum menulis.
  - `nginx -t` diperiksa dengan exit code nginx sendiri (bukan lewat pipe).
  - Rollback otomatis kalau validasi gagal.
  - Melaporkan jumlah hash sebelum/sesudah supaya kehilangan hash lain terlihat.
"""

import re
import shutil
import subprocess
import sys

CONF = "/etc/nginx/sites-available/nexshop"
BACKUP = "/tmp/nexshop-before-csp.conf"

OLD = "sha256-I+pcZ7reHq/Dm9DP22LqKYJuGVzAF0DkGPeFJCS6+Vo="
NEW = "sha256-kV2uHhAdz3CbJvGhQryhdVUsJ1A0GxpL+9r+NV9fCLE="


def hash_count(text):
    return len(re.findall(r"sha256-[A-Za-z0-9+/=]{43}=", text))


def main():
    src = open(CONF).read()

    if NEW in src:
        print("  hash baru sudah ada; tidak ada yang perlu diubah")
        return 0

    if OLD not in src:
        print("  GAGAL: hash lama tidak ditemukan, jadi titik sisipnya tidak jelas")
        print("         (jangan menebak; periksa config secara manual)")
        return 2

    before = hash_count(src)

    # Sisipkan hash baru tepat sebelum hash lama, di dalam script-src.
    src = src.replace(OLD, f"{NEW} {OLD}", 1)

    shutil.copy(CONF, BACKUP)
    with open(CONF, "w") as handle:
        handle.write(src)

    check = subprocess.run(["nginx", "-t"], capture_output=True, text=True)
    if check.returncode != 0:
        print("  nginx -t GAGAL - mengembalikan config semula")
        print("  " + (check.stderr or check.stdout).strip().replace("\n", "\n  ")[:400])
        shutil.copy(BACKUP, CONF)
        return 1

    after = hash_count(src)
    print("  nginx -t: OK")
    print(f"  jumlah hash CSP : {before} -> {after} (+{after - before})")
    print(f"  hash baru ada   : {NEW in src}")
    print(f"  hash lama tetap : {OLD in src}")

    # Pastikan tidak ada hash lain yang hilang.
    old_hashes = set(re.findall(r"sha256-[A-Za-z0-9+/=]{43}=", open(BACKUP).read()))
    new_hashes = set(re.findall(r"sha256-[A-Za-z0-9+/=]{43}=", src))
    lost = old_hashes - new_hashes
    print(f"  hash hilang     : {len(lost)}" + (f" -> {lost}" if lost else " (tidak ada)"))
    return 0 if not lost else 3


if __name__ == "__main__":
    sys.exit(main())
