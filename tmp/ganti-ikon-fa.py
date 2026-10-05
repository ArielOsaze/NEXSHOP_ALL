"""Ganti sisa ikon FontAwesome di portal-reseller.html dengan SVG sendiri.

Alasan: ikon FontAwesome generik adalah salah satu tanda "AI slop" paling
kelihatan, dan di halaman ini masih ada 25 sisa yang membuat tampilan
campur-campur (sebagian SVG, sebagian FontAwesome).

SVG dibuat dengan satu gaya: garis 1.8, sudut membulat, viewBox 24x24 —
sama seperti ikon yang sudah dipakai di halaman ini.
"""
import re
from collections import Counter

p = 'nexshop-frontend/portal-reseller.html'
s = open(p, encoding='utf-8').read()
awal = len(s)

# Peta: kelas FontAwesome -> SVG sendiri
SVG = {
    "fa-solid fa-gauge-high": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.4 18.4a8.4 8.4 0 1 1 15.2 0"/><path d="m12 13.6 3.6-3.6"/><circle cx="12" cy="14.4" r="1.4"/></svg>',
    "fa-solid fa-boxes-stacked": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.6 8.2 12 4.4l8.4 3.8-8.4 3.8z"/><path d="M3.6 12.2 12 16l8.4-3.8"/><path d="M3.6 16.2 12 20l8.4-3.8"/></svg>',
    "fa-solid fa-receipt": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.6 3.6h12.8v16.8l-2.6-1.6-2.6 1.6-2.6-1.6-2.6 1.6-2.4-1.5z"/><path d="M9 8.4h6"/><path d="M9 12h6"/><path d="M9 15.6h3.6"/></svg>',
    "fa-solid fa-ellipsis": '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="18" cy="12" r="1.5"/></svg>',
    "fa-solid fa-chevron-down tv-nav-more-chevron": '<svg viewBox="0 0 24 24" aria-hidden="true" class="tv-nav-more-chevron"><path d="m6 9.6 6 6 6-6"/></svg>',
    "fa-solid fa-chevron-down": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9.6 6 6 6-6"/></svg>',
    "fa-solid fa-gear": '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.2 14.4a1.6 1.6 0 0 0 .32 1.76l.06.06a1.9 1.9 0 1 1-2.7 2.7l-.06-.06a1.6 1.6 0 0 0-1.76-.32 1.6 1.6 0 0 0-1 1.46v.18a1.9 1.9 0 1 1-3.8 0v-.1a1.6 1.6 0 0 0-1.04-1.46 1.6 1.6 0 0 0-1.76.32l-.06.06a1.9 1.9 0 1 1-2.7-2.7l.06-.06a1.6 1.6 0 0 0 .32-1.76 1.6 1.6 0 0 0-1.46-1H3.4a1.9 1.9 0 1 1 0-3.8h.1a1.6 1.6 0 0 0 1.46-1.04 1.6 1.6 0 0 0-.32-1.76l-.06-.06a1.9 1.9 0 1 1 2.7-2.7l.06.06a1.6 1.6 0 0 0 1.76.32h.08a1.6 1.6 0 0 0 1-1.46V3.4a1.9 1.9 0 1 1 3.8 0v.1a1.6 1.6 0 0 0 1 1.46 1.6 1.6 0 0 0 1.76-.32l.06-.06a1.9 1.9 0 1 1 2.7 2.7l-.06.06a1.6 1.6 0 0 0-.32 1.76v.08a1.6 1.6 0 0 0 1.46 1h.18a1.9 1.9 0 1 1 0 3.8h-.1a1.6 1.6 0 0 0-1.46 1z"/></svg>',
    "fa-solid fa-right-from-bracket": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.4 4.8h3.2a1.6 1.6 0 0 1 1.6 1.6v11.2a1.6 1.6 0 0 1-1.6 1.6h-3.2"/><path d="M9.6 12h9.6"/><path d="m13.2 8.4 3.6 3.6-3.6 3.6"/><path d="M4.8 4.8v14.4"/></svg>',
    "fa-brands fa-whatsapp": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.8 20.2l1.3-4.4a8.2 8.2 0 1 1 3.2 3.1z"/><path d="M8.6 8.4c.3-.7.6-.7 1-.7h.5c.2 0 .4 0 .6.5l.8 1.9c.1.3 0 .5-.1.7l-.6.7c-.1.2-.2.4 0 .7a6 6 0 0 0 2.7 2.4c.3.1.5.1.7-.1l.7-.8c.2-.2.4-.2.6-.1l1.8.9c.4.2.5.3.5.5v.6c0 .6-.5 1.2-1.1 1.3-.5.1-1.2.1-2-.2a10 10 0 0 1-4.6-4c-.5-.8-.8-1.6-.8-2.3 0-.7.2-1.3.5-1.7z"/></svg>',
    "fa-regular fa-calendar": '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5.6" width="16" height="14.4" rx="2"/><path d="M4 10h16"/><path d="M8.4 3.6v3.6"/><path d="M15.6 3.6v3.6"/></svg>',
    "fa-solid fa-file-arrow-down": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.6 3.6H7.2a1.6 1.6 0 0 0-1.6 1.6v13.6a1.6 1.6 0 0 0 1.6 1.6h9.6a1.6 1.6 0 0 0 1.6-1.6V8.4z"/><path d="M13.6 3.6v4.8h4.8"/><path d="M12 11.4v5"/><path d="m9.8 14.4 2.2 2.2 2.2-2.2"/></svg>',
    "fa-solid fa-table-list": '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4.4" width="16" height="15.2" rx="2"/><path d="M4 9.2h16"/><path d="M9.6 9.2v10.4"/><path d="M4 14h16"/></svg>',
    "fa-solid fa-gamepad": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.6 8.4h8.8a5.2 5.2 0 0 1 0 10.4H7.6a5.2 5.2 0 0 1 0-10.4Z"/><path d="M8.4 12v2.4"/><path d="M7.2 13.2h2.4"/><circle cx="15.6" cy="13.2" r=".9"/></svg>',
    "fa-solid fa-table-cells-large": '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4.4" width="16" height="15.2" rx="2"/><path d="M4 12h16"/><path d="M12 4.4v15.2"/></svg>',
    "fa-solid fa-list": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.4 6.4h11.2"/><path d="M8.4 12h11.2"/><path d="M8.4 17.6h11.2"/><path d="M4.8 6.4h.01"/><path d="M4.8 12h.01"/><path d="M4.8 17.6h.01"/></svg>',
    "fa-solid fa-qrcode": '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="6.4" height="6.4" rx="1.2"/><rect x="13.6" y="4" width="6.4" height="6.4" rx="1.2"/><rect x="4" y="13.6" width="6.4" height="6.4" rx="1.2"/><path d="M13.6 13.6h2.8v2.8h-2.8z"/><path d="M19.2 19.2h.8"/><path d="M13.6 19.6h2.4"/></svg>',
    "fa-solid fa-arrow-right": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.8 12h14.4"/><path d="m14.4 6.4 5.6 5.6-5.6 5.6"/></svg>',
    "fa-solid fa-magnifying-glass": '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.4"/><path d="m15.8 15.8 4.2 4.2"/></svg>',
    "fa-solid fa-rotate": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.6a8 8 0 1 0-2.4 5.6"/><path d="M20 4.8v6.8h-6.8"/></svg>',
    "fa-solid fa-arrows-rotate": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.6a8 8 0 1 0-2.4 5.6"/><path d="M20 4.8v6.8h-6.8"/><path d="M4 12.4a8 8 0 0 0 2.4 5.6"/><path d="M4 19.2v-6.8h6.8"/></svg>',
    "fa-solid fa-cart-shopping": '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9.6" cy="19.2" r="1.4"/><circle cx="17.6" cy="19.2" r="1.4"/><path d="M3.2 4.4h2.8l2 10.4h9.6l2-7.6H6.4"/></svg>',
    "fa-solid fa-check": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5.6 12.4 4.4 4.4 8.4-9.6"/></svg>',
    "fa-solid fa-circle-check": '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.4"/><path d="m8.4 12.4 2.4 2.4 4.8-5.2"/></svg>',
    "fa-solid fa-circle-info": '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.4"/><path d="M12 11.2v5"/><path d="M12 7.8h.01"/></svg>',
    "fa-solid fa-headset": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.4 14v-2a7.6 7.6 0 0 1 15.2 0v2"/><rect x="3.2" y="13.6" width="3.6" height="5.6" rx="1.6"/><rect x="17.2" y="13.6" width="3.6" height="5.6" rx="1.6"/><path d="M19 19.2v.8a2 2 0 0 1-2 2h-3.2"/></svg>',
    "fa-solid fa-xmark": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6.4 6.4 11.2 11.2"/><path d="m17.6 6.4-11.2 11.2"/></svg>',
    "fa-solid fa-spinner mkt-spin": '<svg viewBox="0 0 24 24" aria-hidden="true" class="pr-spin"><circle cx="12" cy="12" r="8.4" stroke-dasharray="34 14"/></svg>',
    "fa-solid fa-spinner fa-spin": '<svg viewBox="0 0 24 24" aria-hidden="true" class="pr-spin"><circle cx="12" cy="12" r="8.4" stroke-dasharray="34 14"/></svg>',
    "fa-solid fa-spinner": '<svg viewBox="0 0 24 24" aria-hidden="true" class="pr-spin"><circle cx="12" cy="12" r="8.4" stroke-dasharray="34 14"/></svg>',
    "fa-solid fa-hourglass-half mkt-spin": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.4 4.6h9.2"/><path d="M7.4 19.4h9.2"/><path d="M8.4 4.6c0 3.4 3.6 4.6 3.6 7.4s-3.6 4-3.6 7.4"/><path d="M15.6 4.6c0 3.4-3.6 4.6-3.6 7.4s3.6 4 3.6 7.4"/></svg>',
}

n = 0
for lama, baru in SVG.items():
    pola = re.compile(r'<i class="' + re.escape(lama) + r'"[^>]*></i>')
    s, c = pola.subn(baru, s)
    n += c

open(p, 'w', encoding='utf-8').write(s)

sisa = re.findall(r'<i class="((?:fa|fas|far|fab)[^"]*)"', s)
print(f"  ikon diganti: {n}")
print(f"  sisa ikon FontAwesome: {len(sisa)}")
if sisa:
    for k, v in Counter(sisa).most_common(12):
        print(f"    {v:2d}x  {k}")
print(f"  HTML: {awal:,} -> {len(s):,} karakter")
