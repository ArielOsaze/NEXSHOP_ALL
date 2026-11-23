#!/usr/bin/env python3
"""Ganti ikon Font Awesome dengan Phosphor Duotone di seluruh halaman NexShop.

Font Awesome adalah ikon garis seragam yang membuat UI terasa generik.
Phosphor Duotone punya dua nada (isi + garis) sehingga punya karakter dan
konsisten di semua ukuran.

Skrip ini memetakan setiap nama FA yang dipakai ke nama Phosphor, memvalidasi
nama tujuan benar-benar ada di CSS Phosphor, lalu mengganti markup dan tautan
CSS-nya. Nama yang belum punya pasangan dilaporkan, tidak pernah didiamkan.
"""

from __future__ import annotations

import pathlib
import re
import sys

AKAR = pathlib.Path(__file__).resolve().parent.parent
FRONTEND = AKAR / "nexshop-frontend"
CSS_PH = AKAR / "tmp" / "ph-duotone.css"
CDN = "https://cdn.jsdelivr.net/npm/@phosphor-icons/web@2.1.1/src/duotone/style.css"

PETA = {
    "check": "check", "xmark": "x", "arrow-right": "arrow-right", "wallet": "wallet",
    "circle-check": "check-circle", "shield-halved": "shield-checkered",
    "magnifying-glass": "magnifying-glass", "spinner": "spinner-gap",
    "triangle-exclamation": "warning", "gamepad": "game-controller",
    "circle-info": "info", "chevron-right": "caret-right",
    "mobile-screen-button": "device-mobile", "star": "star", "lock": "lock",
    "arrow-left": "arrow-left", "receipt": "receipt", "plug": "plug",
    "credit-card": "credit-card", "clock-rotate-left": "clock-counter-clockwise",
    "circle-exclamation": "warning-circle", "bolt": "lightning",
    "user-check": "user-check", "qrcode": "qr-code", "cart-shopping": "shopping-cart",
    "building-columns": "bank", "award": "medal", "ticket": "ticket",
    "terminal": "terminal-window", "tag": "tag", "store": "storefront",
    "right-left": "arrows-left-right", "key": "key", "headset": "headset",
    "gem": "diamond", "eye": "eye", "code": "code", "circle-xmark": "x-circle",
    "chart-line": "chart-line", "bars": "list", "user": "user",
    "rotate-left": "arrow-counter-clockwise", "plus": "plus",
    "paper-plane": "paper-plane-tilt", "moon": "moon", "money-bill-wave": "money",
    "list-ul": "list-dashes", "lightbulb": "lightbulb", "gift": "gift",
    "file-invoice": "file-text", "chevron-left": "caret-left", "camera": "camera",
    "bullhorn": "megaphone", "box-open": "package", "bell": "bell",
    "table-cells-large": "table", "sitemap": "tree-structure", "server": "hard-drives",
    "scale-balanced": "scales", "road": "road-horizon", "mobile-screen": "device-mobile",
    "magnifying-glass-minus": "magnifying-glass-minus", "link": "link", "globe": "globe",
    "file-invoice-dollar": "file-text", "file-arrow-down": "file-arrow-down",
    "crown": "crown", "compact-disc": "disc", "coins": "coins",
    "circle-question": "question", "circle-plus": "plus-circle",
    "circle-notch": "circle-notch", "circle-dot": "circle",
    "check-circle": "check-circle", "cart-plus": "shopping-cart-simple",
    "brackets-curly": "brackets-curly", "boxes-stacked": "stack", "box": "package",
    "bag-shopping": "bag", "arrows-rotate": "arrows-clockwise",
    "arrow-rotate-left": "arrow-counter-clockwise", "arrow-right-from-bracket": "sign-out",
    "arrow-down": "arrow-down", "wifi": "wifi-high", "user-shield": "shield-check",
    "users": "users", "tv": "television", "ticket-simple": "ticket", "tags": "tag",
    "sun": "sun", "star-half-stroke": "star-half", "sim-card": "sim-card",
    "shop": "storefront", "share-nodes": "share-network", "shapes": "shapes",
    "route": "path", "rocket": "rocket-launch", "right-to-bracket": "sign-in",
    "ranking-star": "ranking", "puzzle-piece": "puzzle-piece", "play": "play",
    "piggy-bank": "piggy-bank", "phone": "phone", "pen-to-square": "pencil-simple",
    "newspaper": "newspaper", "medal": "medal", "location-dot": "map-pin",
    "layer-group": "stack", "laptop-code": "laptop", "handshake-angle": "handshake",
    "handshake": "handshake", "hand-pointer": "hand-pointing",
    "hand-holding-dollar": "hand-coins", "grid-2": "grid-four", "fire": "fire",
    "filter": "funnel", "file-pdf": "file-pdf", "file-lines": "file-text",
    "envelope": "envelope", "download": "download-simple", "dice-d20": "dice-five",
    "diagram-project": "tree-structure", "desktop": "desktop", "copy": "copy",
    "comment-dots": "chat-circle-dots", "clock": "clock", "clipboard-list": "clipboard-text",
    "calculator": "calculator", "bug": "bug", "bookmark": "bookmark-simple",
    "bell-slash": "bell-slash", "arrow-up-right-from-square": "arrow-square-out",
    "arrow-up": "arrow-up", "arrow-trend-up": "trend-up", "arrow-trend-down": "trend-down",
}

# Kelas yang bukan nama ikon.
BUKAN_IKON = {"fa-solid", "fa-regular", "fa-brands", "fas", "far", "fab", "fa-fw", "fa-lg", "fa-sm", "fa-xs", "fa-2x", "fa-spin"}


def tersedia() -> set[str]:
    teks = CSS_PH.read_text(encoding="utf-8", errors="replace")
    return {m.group(1) for m in re.finditer(r"\.ph-([a-z0-9-]+):before", teks)}


def nama_ikon(kelas: str) -> str | None:
    """Ambil token 'fa-xxx' yang merupakan nama ikon, bukan kelas utilitas."""
    for token in kelas.split():
        if token.startswith("fa-") and token not in BUKAN_IKON:
            return token[3:]
    return None


def berkas_sasaran() -> list[pathlib.Path]:
    return list(FRONTEND.rglob("*.html")) + list(FRONTEND.rglob("*.js"))


def main() -> int:
    ada = tersedia()
    dipakai: set[str] = set()
    for berkas in berkas_sasaran():
        teks = berkas.read_text(encoding="utf-8", errors="replace")
        for kelas in re.findall(r'class="([^"]*)"', teks):
            if "fa-solid" in kelas or "fas" in kelas.split():
                nama = nama_ikon(kelas)
                if nama:
                    dipakai.add(nama)

    hilang = sorted(n for n in dipakai if n not in PETA)
    salah = sorted((n, PETA[n]) for n in dipakai if n in PETA and PETA[n] not in ada)
    print(f"ikon FA dipakai : {len(dipakai)}")
    print(f"tanpa pasangan  : {len(hilang)} {hilang}")
    print(f"nama PH salah   : {len(salah)} {salah}")
    if "--cek" in sys.argv:
        return 1 if (hilang or salah) else 0

    diganti = 0
    ditulis = 0

    for berkas in berkas_sasaran():
        asli = berkas.read_text(encoding="utf-8", errors="replace")
        potongan: list[str] = []
        posisi = 0

        for m in re.finditer(r'class="([^"]*)"', asli):
            kelas = m.group(1)
            if "fa-solid" not in kelas and "fas" not in kelas.split():
                continue
            nama = nama_ikon(kelas)
            tujuan = PETA.get(nama) if nama else None
            if not tujuan:
                continue
            sisa = " ".join(k for k in kelas.split() if k not in BUKAN_IKON and k != f"fa-{nama}")
            kelas_baru = "ph-duotone ph-" + tujuan + (" " + sisa if sisa else "")
            potongan.append(asli[posisi:m.start()])
            potongan.append('class="' + kelas_baru + '"')
            posisi = m.end()
            diganti += 1

        if potongan:
            potongan.append(asli[posisi:])
            teks = "".join(potongan)
            teks = re.sub(r'<link[^>]*font-awesome[^>]*>\s*', '<link rel="stylesheet" href="' + CDN + '">\n', teks, flags=re.I)
            berkas.write_text(teks, encoding="utf-8", newline="\n")
            ditulis += 1

    print(f"ikon diganti    : {diganti}")
    print(f"berkas ditulis  : {ditulis}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
