#!/usr/bin/env python3
"""Hitung hash CSP dari berkas HTML di nexshop-frontend/ lalu tulis ke vercel.json.

Di VPS, hash dihasilkan audit-inline-csp.py dan ditulis ke konfigurasi nginx.
Di Vercel tidak ada nginx, jadi daftar hash yang sama harus ikut di header
vercel.json. Skrip ini yang menjaganya tetap sinkron: jalankan setiap kali ada
<script>/<style> inline yang berubah, lalu commit vercel.json.

Aturan hash mengikuti audit-inline-csp.py: baris baru dinormalkan ke LF dan
blok application/ld+json dilewati karena bukan skrip yang dieksekusi.
"""

from __future__ import annotations

import base64
import hashlib
import json
import pathlib
import re
import sys

AKAR = pathlib.Path(__file__).resolve().parent.parent
FRONTEND = AKAR / "nexshop-frontend"
VERCEL_JSON = AKAR / "vercel.json"

POLA = re.compile(r"<(script|style)\b([^>]*)>([\s\S]*?)</\1>", re.I)


def hash_dari(teks: str) -> str:
    sidik = hashlib.sha256(teks.encode("utf-8")).digest()
    return "'sha256-" + base64.b64encode(sidik).decode("ascii") + "'"


def kumpulkan() -> tuple[list[str], list[str], int]:
    skrip: set[str] = set()
    gaya: set[str] = set()
    jumlah_berkas = 0
    for berkas in sorted(FRONTEND.rglob("*.html")):
        if "node_modules" in berkas.parts:
            continue
        teks = berkas.read_text(encoding="utf-8", errors="replace").replace("\r\n", "\n")
        jumlah_berkas += 1
        for tag, attrs, isi in POLA.findall(teks):
            if re.search(r"\bsrc\s*=|\bhref\s*=", attrs, re.I):
                continue
            if re.search(r"application/ld\+json", attrs, re.I):
                continue
            if not isi.strip():
                continue
            (skrip if tag.lower() == "script" else gaya).add(hash_dari(isi))
    return sorted(skrip), sorted(gaya), jumlah_berkas


def kebijakan(skrip: list[str], gaya: list[str]) -> str:
    bagian = [
        "default-src 'self'",
        "worker-src 'self' blob:",
        "base-uri 'self'",
        "object-src 'none'",
        "frame-ancestors 'none'",
        "script-src 'self' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com "
        "https://challenges.cloudflare.com https://*.challenges.cloudflare.com "
        + " ".join(skrip),
        "script-src-attr 'none'",
        "style-src-elem 'self' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://fonts.googleapis.com "
        + " ".join(gaya),
        "style-src-attr 'unsafe-inline'",
        "font-src 'self' data: https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://fonts.gstatic.com",
        "img-src 'self' data: blob: https://thumb.wikimedia.org https://upload.wikimedia.org "
        "https://commons.wikimedia.org https://api.qrserver.com https://img.icons8.com "
        "https://cdn.aplikasikreasi.id https://cauklmkpjwsdwqoazqlx.supabase.co "
        "https://www.transparenttextures.com https://i0.wp.com https://api.duniagames.co.id "
        "https://static.promediateknologi.id https://asset.kompas.com https://awsimages.detik.net.id "
        "https://lh3.googleusercontent.com https://lh4.googleusercontent.com https://lh5.googleusercontent.com "
        "https://lh6.googleusercontent.com https://i.pinimg.com https://img3.tapimg.net",
        "media-src 'self' https://cauklmkpjwsdwqoazqlx.supabase.co",
        "connect-src 'self' https://nexshop.cloud https://challenges.cloudflare.com "
        "https://*.challenges.cloudflare.com https://cauklmkpjwsdwqoazqlx.supabase.co",
        "frame-src https://challenges.cloudflare.com https://*.challenges.cloudflare.com",
        "form-action 'self' https://my.ipaymu.com https://sandbox.ipaymu.com",
        "upgrade-insecure-requests",
    ]
    return "; ".join(bagian)


def main() -> int:
    skrip, gaya, jumlah_berkas = kumpulkan()
    if not VERCEL_JSON.exists():
        print("vercel.json belum ada", file=sys.stderr)
        return 1
    konfigurasi = json.loads(VERCEL_JSON.read_text(encoding="utf-8"))
    headers = konfigurasi.setdefault("headers", [])
    entri = next((h for h in headers if h.get("source") == "/(.*)"), None)
    if entri is None:
        entri = {"source": "/(.*)", "headers": []}
        headers.insert(0, entri)
    nilai = kebijakan(skrip, gaya)
    daftar = entri.setdefault("headers", [])
    csp = next((h for h in daftar if h.get("key") == "Content-Security-Policy"), None)
    if csp is None:
        daftar.insert(0, {"key": "Content-Security-Policy", "value": nilai})
    else:
        csp["value"] = nilai
    VERCEL_JSON.write_text(json.dumps(konfigurasi, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{jumlah_berkas} berkas HTML | {len(skrip)} hash script | {len(gaya)} hash style -> vercel.json")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
