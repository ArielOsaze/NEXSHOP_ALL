#!/usr/bin/env python3
"""Audit SEMUA hash inline di SEMUA halaman terhadap CSP nginx.

KENAPA SKRIP INI ADA
  Situs ini mengizinkan script/style inline lewat daftar hash SHA-256 di CSP.
  Begitu isi sebuah blok inline berubah — sekadar menambah `aria-label` pun
  cukup — hash-nya berubah, dan browser MEMBLOKIR seluruh blok itu.

  Ini sudah terjadi DUA KALI:
    1. marketplace.html  -> seluruh marketplace mati (katalog, cari, checkout).
    2. portal-reseller.html -> seluruh portal reseller mati (API_BASE tidak
       terdefinisi, halaman hanya berisi 223 karakter).

  Keduanya tidak terlihat dari server: halaman tetap menjawab HTTP 200. Yang
  tahu hanya browser. Karena itu masalah ini harus dicegah di sumbernya, bukan
  ditemukan setelah kejadian: skrip ini membandingkan setiap blok inline di
  setiap halaman terhadap CSP, dan melaporkan yang tidak diizinkan.

CARA PAKAI
  python3 audit-inline-csp.py            # laporkan saja
  python3 audit-inline-csp.py --apply    # tambahkan yang kurang (dengan backup
                                         # + nginx -t + rollback otomatis)

CATATAN PENTING
  Hash LAMA tidak dibuang saat menambah yang baru. Selama beberapa jam setelah
  deploy, sebagian browser masih memegang HTML lama dari cache; kalau hash lama
  dibuang, HTML lama + CSP baru juga diblokir. Dua-duanya diizinkan sekaligus.
"""

import base64
import hashlib
import os
import re
import shutil
import subprocess
import sys

CONF = "/etc/nginx/sites-available/nexshop"
BACKUP = "/tmp/nexshop-before-inline-csp.conf"
SITE = "/var/www/NEXSHOP_ALL/nexshop-frontend"

# Halaman yang disajikan nginx dan punya blok inline.
PAGES = [
    "marketplace.html",
    "portal-reseller.html",
    "index.html",
    "berita.html",
    "reseller.html",
    "admin/dashboard.html",
    "admin/login.html",
    "security.html",
]


def inline_blocks(text, tag):
    """Blok <script>/<style> tanpa src/href, yaitu yang perlu diizinkan CSP."""
    out = []
    pattern = re.compile(rf"<{tag}\b([^>]*)>([\s\S]*?)</{tag}>", re.I)
    for m in pattern.finditer(text):
        attrs, body = m.group(1), m.group(2)
        if re.search(r"\bsrc\s*=|\bhref\s*=", attrs, re.I):
            continue
        if re.search(r"application/ld\+json", attrs, re.I):
            continue
        if not body.strip():
            continue
        # nginx menghitung dengan newline gaya Unix.
        normalized = body.replace("\r\n", "\n")
        digest = hashlib.sha256(normalized.encode("utf-8")).digest()
        out.append((tag, "sha256-" + base64.b64encode(digest).decode(), body.strip()[:58].replace("\n", " ")))
    return out


def malformed(text):
    """Dua hash dalam satu pasang kutip -> Chrome mengabaikan KEDUANYA."""
    return re.findall(r"'sha256-[^']*\s+sha256-[^']*'", text)


def main():
    apply_changes = "--apply" in sys.argv

    csp_text = open(CONF).read()
    allowed = set(re.findall(r"sha256-[A-Za-z0-9+/=]{43}=", csp_text))
    print(f"CSP: {len(allowed)} hash diizinkan")
    print(f"kutip rusak di CSP: {len(malformed(csp_text))}")
    print()

    missing = []   # (hash, halaman, cuplikan)
    checked = 0
    for rel in PAGES:
        path = os.path.join(SITE, rel)
        if not os.path.exists(path):
            print(f"  {rel:26s} (tidak ada, dilewati)")
            continue
        raw = open(path, encoding="utf-8").read()
        blocks = inline_blocks(raw, "script") + inline_blocks(raw, "style")
        checked += len(blocks)
        bad = [(tag, h, head) for tag, h, head in blocks if h not in allowed]
        mark = "OK" if not bad else f"{len(bad)} TIDAK DIIZINKAN"
        print(f"  {rel:26s} {len(blocks):2d} blok inline   {mark}")
        for tag, h, head in bad:
            print(f"        <{tag}>  {h}")
            print(f"            {head}")
            missing.append((tag, h, rel, head))

    print()
    print(f"total blok inline diperiksa: {checked}")
    print(f"blok yang DIBLOKIR CSP      : {len(missing)}")

    if not missing:
        print("\nSemua blok inline diizinkan. Tidak ada yang perlu diubah.")
        return 0

    if not apply_changes:
        print("\nJalankan ulang dengan --apply untuk menambahkannya.")
        return 1

    # Sisipkan hash yang kurang ke direktif yang tepat.
    # script-src untuk <script>, style-src untuk <style>. Keduanya ada di CSP
    # situs ini; kalau sebuah hash script masuk ke style-src, ia tidak berguna.
    new_csp = csp_text
    added = 0
    for tag, h, rel, _head in missing:
        if h in new_csp:
            continue
        quoted = f"'{h}'"
        # Direktif HARUS cocok dengan jenis bloknya: hash <script> di direktif
        # style (atau sebaliknya) tidak berguna sama sekali.
        #
        # CATATAN: situs ini memakai style-src-ELEM, bukan style-src. Keduanya
        # diperiksa karena nama itu mudah berubah dan menebaknya salah membuat
        # hash-nya tidak berpengaruh sama sekali.
        if tag == "style":
            candidates = ["style-src-elem", "style-src"]
        else:
            candidates = ["script-src-elem", "script-src"]

        directive = None
        for cand in candidates:
            # \b mencegah "style-src" cocok dengan "style-src-elem".
            if re.search(rf"\b{cand}\s+[^;]*;", new_csp):
                directive = cand
                break
        if not directive:
            print(f"  GAGAL: tidak ada direktif {'/'.join(candidates)}")
            continue

        m = re.search(rf"(\b{directive}\s+)([^;]*);", new_csp)
        new_csp = new_csp[:m.end(2)] + " " + quoted + new_csp[m.end(2):]
        added += 1
        print(f"  + {directive}: {h}   ({rel})")

    if not added:
        print("  tidak ada yang ditambahkan")
        return 1

    shutil.copy(CONF, BACKUP)
    with open(CONF, "w") as fh:
        fh.write(new_csp)

    check = subprocess.run(["nginx", "-t"], capture_output=True, text=True)
    if check.returncode != 0:
        print("\n  nginx -t GAGAL - mengembalikan config semula")
        print("  " + (check.stderr or check.stdout).strip().replace("\n", "\n  ")[:500])
        shutil.copy(BACKUP, CONF)
        return 1

    after = set(re.findall(r"sha256-[A-Za-z0-9+/=]{43}=", new_csp))
    print(f"\n  nginx -t: OK")
    print(f"  hash: {len(allowed)} -> {len(after)}  (+{len(after) - len(allowed)})")
    print(f"  hash hilang: {len(allowed - after)}")
    print(f"  kutip rusak: {len(malformed(new_csp))}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
