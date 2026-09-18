#!/usr/bin/env python3
"""Perbaiki hash CSP marketplace yang kutipnya rusak.

MASALAH YANG DIPERBAIKI
  Penyisipan sebelumnya mengganti teks `sha256-OLD=` dengan `sha256-NEW= sha256-OLD=`,
  padahal di CSP keduanya dibungkus KUTIP TUNGGAL di LUAR teks itu:

      ... 'sha256-OLD=' ; ...

  Hasilnya jadi:

      ... 'sha256-NEW= sha256-OLD=' ; ...

  Hash baru kehilangan kutip pembuka, hash lama kehilangan kutip penutup, dan Chrome
  menolak keduanya:

      The source list ... contains an invalid source: ''sha256-NEW='
      The source list ... contains an invalid source: 'sha256-OLD''

  Akibatnya SELURUH script inline marketplace diblokir — halaman tampil tapi tidak
  ada tombol, pencarian, atau checkout yang berfungsi.

PERBAIKANNYA
  Mengganti fragmen rusak itu dengan DUA entri yang masing-masing berkutip lengkap.

AMAN
  - Backup sebelum menulis.
  - `nginx -t` diperiksa lewat exit code nginx sendiri.
  - Rollback otomatis kalau gagal.
  - Memastikan TIDAK ADA hash lain yang hilang, dan melaporkan jumlah kutip yang cacat.
"""

import re
import shutil
import subprocess
import sys

CONF = "/etc/nginx/sites-available/nexshop"
BACKUP = "/tmp/nexshop-before-cspfix.conf"

NEW = "sha256-kV2uHhAdz3CbJvGhQryhdVUsJ1A0GxpL+9r+NV9fCLE="
JSONLD = "sha256-19vTgbLlgLEgnIeSOo6p1ldqQw7aWmaunrVFgC7Q1FM="
OLD = "sha256-I+pcZ7reHq/Dm9DP22LqKYJuGVzAF0DkGPeFJCS6+Vo="

# Fragmen rusak: hash baru dan lama menempel dalam SATU pasang kutip.
BROKEN = f"'{NEW} {OLD}'"
FIXED = f"'{JSONLD}' '{NEW}' '{OLD}'"


def malformed_sources(text):
    """Cari entri yang kehilangan kutip: mis. 'sha256-x= sha256-y=' dalam satu pasang kutip."""
    return re.findall(r"'sha256-[^']*\ssha256-[^']*'", text)


def main():
    src = open(CONF).read()

    if BROKEN not in src:
        if FIXED in src:
            print("  fragmen sudah benar; tidak ada yang perlu diubah")
            return 0
        if NEW in src and OLD in src and JSONLD not in src:
            # Kutip sudah benar, tapi hash JSON-LD belum ada. Sisipkan sebelum hash marketplace.
            src = src.replace(f"'{NEW}'", f"'{JSONLD}' '{NEW}'", 1)
            shutil.copy(CONF, BACKUP)
            with open(CONF, "w") as handle:
                handle.write(src)
            check2 = subprocess.run(["nginx", "-t"], capture_output=True, text=True)
            if check2.returncode != 0:
                print("  nginx -t GAGAL - rollback")
                shutil.copy(BACKUP, CONF)
                return 1
            print("  nginx -t: OK")
            print(f"  hash JSON-LD ditambahkan: {JSONLD in src}")
            return 0
        print("  GAGAL: fragmen rusak tidak ditemukan — periksa manual, jangan menebak")
        print("  contoh kutip cacat yang terlihat:", malformed_sources(src)[:3])
        return 2

    before_hashes = set(re.findall(r"sha256-[A-Za-z0-9+/=]{43}=", src))

    src = src.replace(BROKEN, FIXED, 1)

    shutil.copy(CONF, BACKUP)
    with open(CONF, "w") as handle:
        handle.write(src)

    check = subprocess.run(["nginx", "-t"], capture_output=True, text=True)
    if check.returncode != 0:
        print("  nginx -t GAGAL - mengembalikan config semula")
        print("  " + (check.stderr or check.stdout).strip().replace("\n", "\n  ")[:400])
        shutil.copy(BACKUP, CONF)
        return 1

    after_hashes = set(re.findall(r"sha256-[A-Za-z0-9+/=]{43}=", src))
    lost = before_hashes - after_hashes
    malformed = malformed_sources(src)

    print("  nginx -t: OK")
    print(f"  fragmen diperbaiki : {BROKEN in src is False}")
    print(f"  hash baru berkutip  : {FIXED in src}")
    print(f"  jumlah hash         : {len(before_hashes)} -> {len(after_hashes)}")
    print(f"  hash hilang         : {len(lost)}" + (f" -> {lost}" if lost else " (tidak ada)"))
    print(f"  kutip masih cacat   : {len(malformed)}" + (f" -> {malformed}" if malformed else " (tidak ada)"))
    return 0 if not lost and not malformed else 3


if __name__ == "__main__":
    sys.exit(main())
