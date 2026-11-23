#!/usr/bin/env python3
"""Pindahkan proyek NexShop ke akun Vercel milik pengguna (token dari env).

Dipakai setelah `VERCEL_TOKEN` diisi token akun yang benar:

    VERCEL_TOKEN=xxx python scripts/vercel-migrate.py

Yang dilakukan:
  1. Membuat/menemukan proyek `nexshop` di akun token tersebut.
  2. Menulis .vercel/project.json agar CLI menunjuk ke proyek itu.
  3. Mendorong seluruh kunci dari nexshop-backend/.env (production + preview).
  4. Mematikan Deployment Protection supaya URL publik bisa dibuka.
  5. Mencetak perintah deploy berikutnya (deploy dijalankan terpisah agar
     keluarannya bisa dipantau).

Nilai rahasia tidak pernah dicetak.
"""

from __future__ import annotations

import json
import os
import pathlib
import subprocess
import sys
import urllib.error
import urllib.request

AKAR = pathlib.Path(__file__).resolve().parent.parent
ENV = AKAR / "nexshop-backend" / ".env"
TOKEN = os.environ.get("VERCEL_TOKEN", "").strip()
API = "https://api.vercel.com"


def panggil(method: str, path: str, body: dict | None = None):
    req = urllib.request.Request(
        API + path,
        method=method,
        headers={"Authorization": "Bearer " + TOKEN, "Content-Type": "application/json"},
        data=json.dumps(body).encode() if body is not None else None,
    )
    try:
        with urllib.request.urlopen(req) as r:
            return r.status, json.loads(r.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()[:300]


def utama() -> int:
    if not TOKEN:
        print("VERCEL_TOKEN kosong", file=sys.stderr)
        return 1

    kode, user = panggil("GET", "/v2/user")
    if kode != 200:
        print("token tidak valid:", kode, user, file=sys.stderr)
        return 1
    nama = (user.get("user") or {}).get("username") or (user.get("user") or {}).get("name")
    print("akun token:", nama)

    kode, proyek = panggil("GET", f"/v9/projects?limit=100")
    daftar = proyek.get("projects", []) if kode == 200 else []
    cocok = next((p for p in daftar if p.get("name") == "nexshop"), None)
    if cocok:
        pid = cocok["id"]
        print("proyek ditemukan:", pid[:14])
    else:
        kode, buat = panggil("POST", "/v11/projects", {"name": "nexshop", "framework": None})
        if kode not in (200, 201):
            print("gagal membuat proyek:", kode, buat, file=sys.stderr)
            return 1
        pid = buat["id"]
        print("proyek dibuat:", pid[:14])

    (AKAR / ".vercel").mkdir(exist_ok=True)
    (AKAR / ".vercel" / "project.json").write_text(
        json.dumps({"projectId": pid, "orgId": (cocok or buat).get("accountId", "")}, indent=2),
        encoding="utf-8",
    )

    # secret
    env = {}
    for baris in ENV.read_text(encoding="utf-8", errors="replace").splitlines():
        if "=" in baris and not baris.strip().startswith("#"):
            k, v = baris.split("=", 1)
            env[k.strip()] = v.strip().strip('"').strip("'")
    env["NODE_ENV"] = "production"
    env["PORT"] = "3000"

    gagal = []
    for k, v in env.items():
        for lingkungan in ("production", "preview"):
            req = urllib.request.Request(
                f"{API}/v10/projects/{pid}/env?upsert=true",
                method="POST",
                headers={"Authorization": "Bearer " + TOKEN, "Content-Type": "application/json"},
                data=json.dumps({"key": k, "value": v, "type": "encrypted", "target": [lingkungan]}).encode(),
            )
            try:
                with urllib.request.urlopen(req):
                    pass
            except urllib.error.HTTPError as e:
                gagal.append(f"{k}:{lingkungan} {e.code}")
    print(f"secret terkirim: {len(env) * 2 - len(gagal)} | gagal: {len(gagal)}")
    for g in gagal[:5]:
        print("  ", g)

    kode, _ = panggil("PATCH", f"/v9/projects/{pid}", {"ssoProtection": None})
    print("deployment protection dimatikan:", kode == 200)

    print("\nlanjutkan dengan:")
    print(f"  VERCEL_TOKEN=<token> npx vercel deploy --prod --yes --token $VERCEL_TOKEN")
    return 0


if __name__ == "__main__":
    raise SystemExit(utama())
