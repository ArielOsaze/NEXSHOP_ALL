"""Pasang penjaga test-order di kedua blok notifikasi topup.

Kedua blok isinya identik tapi indentasinya beda (satu di dalam try, satu di
luar), jadi replace_all tidak bisa dipakai — nanti ditulis ulang dengan
indentasi yang salah. Skrip ini mengganti per-blok dengan indentasi aslinya.
"""

import io
import re
import sys

PATH = r"C:\Users\ariel\Documents\NexShop 1.2\nexshop-backend\controllers\topupController.js"

with io.open(PATH, encoding="utf-8") as fh:
    src = fh.read()

# Cocokkan blok `if (finalStatus === "sukses") { ... }` yang memuat
# sendTelegramNotification + sendWhatsAppNotification + processNotificationEvent.
pattern = re.compile(
    r'(?P<indent>[ \t]*)if \(finalStatus === "sukses"\) \{\n'
    r'(?P<inner>[ \t]*)sendTelegramNotification\(\n'
    r'.*?\n'
    r'(?P<inner2>[ \t]*)sendWhatsAppNotification\(\n'
    r'.*?\n'
    r'.*?processNotificationEvent\(order\.id, "success"\)\.catch\(e => console\.log\("Gagal trigger notif WA Topup:", e\)\);\n'
    r'(?P=indent)\}',
    re.DOTALL,
)

matches = list(pattern.finditer(src))
print("blok notifikasi ditemukan:", len(matches))
if len(matches) != 2:
    print("HARAP HENTI: jumlah blok tidak sesuai dugaan (harus 2).")
    sys.exit(1)


def rebuild(match):
    indent = match.group("indent")
    inner = indent + "    "
    inner2 = inner + "    "

    # Ambil teks asli dari tiap panggilan supaya template pesannya tidak berubah.
    block = match.group(0)
    tg = re.search(r'sendTelegramNotification\(\n(.*?)\n' + re.escape(inner) + r'\);', block, re.DOTALL)
    wa = re.search(r'sendWhatsAppNotification\(\n(.*?)\n' + re.escape(inner) + r'\);', block, re.DOTALL)
    if not tg or not wa:
        raise SystemExit("gagal mengekstrak template pesan")

    tg_body = tg.group(1)
    wa_body = wa.group(1)

    return (
        f'{indent}if (finalStatus === "sukses") {{\n'
        f'{inner}// Pertahanan berlapis: jalur test sudah berhenti sebelum ke sini,\n'
        f'{inner}// tapi cek ulang supaya tidak ada test order yang lolos ke\n'
        f'{inner}// notifikasi admin lewat jalur lain (mis. reconcile / poller).\n'
        f'{inner}if ((await readOrderMode(order.id, "topup_orders")) === ORDER_MODES.TEST) {{\n'
        f'{inner2}console.log(`Notifikasi topup dilewati: ${{order.id}} adalah test order.`);\n'
        f'{inner}}} else {{\n'
        f'{inner2}sendTelegramNotification(\n'
        f'{tg_body}\n'
        f'{inner2});\n'
        f'{inner2}sendWhatsAppNotification(\n'
        f'{wa_body}\n'
        f'{inner2});\n'
        f'\n'
        f'{inner2}// Fonnte user WA delivery idempotency\n'
        f'{inner2}const {{ processNotificationEvent }} = require(\'../services/notificationDeliveryService\');\n'
        f'{inner2}processNotificationEvent(order.id, "success").catch(e => console.log("Gagal trigger notif WA Topup:", e));\n'
        f'{inner}}}\n'
        f'{indent}}}'
    )


new_src, count = pattern.subn(rebuild, src)
print("blok diganti:", count)

with io.open(PATH, "w", encoding="utf-8", newline="") as fh:
    fh.write(new_src)
print("selesai")
