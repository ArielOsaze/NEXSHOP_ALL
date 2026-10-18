import pathlib

# ── 1. Grafik: garis bantu terlihat + data nol tampil sebagai empty state ──
p = pathlib.Path('nexshop-frontend/portal-reseller.html')
s = p.read_text(encoding='utf-8')
s = s.replace('ctx.strokeStyle = "rgba(255, 255, 255, 0.07)";', 'ctx.strokeStyle = "rgba(17, 24, 39, 0.08)";')
old_kosong = 'const dataKosong = !dailyData || !dailyData.length;'
new_kosong = ('const dataKosong = !dailyData || !dailyData.length ||\n'
              '                dailyData.every(d => !(Number(d && d.count) || 0));')
assert old_kosong in s
s = s.replace(old_kosong, new_kosong, 1)
p.write_text(s, encoding='utf-8')
print('chart: grid + empty-state ok')

# ── 2. CSS tambahan ────────────────────────────────────────────────────
css = pathlib.Path('nexshop-frontend/portal-exact-2026.css')
css.write_text(css.read_text(encoding='utf-8') + '''

/* ── Perbaikan dari tangkapan layar pengguna ─────────────────────────── */

/* Merek sidebar harus putih di semua lebar. */
.rs-portal-page .tv-brand-name {
    color: #FFFFFF !important;
    -webkit-text-fill-color: #FFFFFF !important;
}

.rs-portal-page .tv-brand-sub {
    color: #A8BBD2 !important;
    -webkit-text-fill-color: #A8BBD2 !important;
}

/* Teks terpilih jangan menutupi tombol. */
.rs-portal-page ::selection {
    background: rgba(46, 127, 203, .22) !important;
    color: inherit !important;
}

.rs-portal-page .tv-btn-deposit-action:focus-visible,
.rs-portal-page .tv-nav-link:focus-visible,
.rs-portal-page .tvd-quick-row button:focus-visible {
    outline: 2px solid #2E7FCB !important;
    outline-offset: 2px !important;
}

/* Tombol aksi: label selalu terbaca, tidak putih-di-atas-putih. */
.rs-portal-page .tv-btn-deposit-action {
    color: #1F2937 !important;
    -webkit-text-fill-color: #1F2937 !important;
}

.rs-portal-page .tv-btn-deposit-action svg {
    stroke: currentColor !important;
}

/* ── Halaman Tingkat kemitraan rapi ──────────────────────────────────── */
#view-tiers #tvTierGrid {
    display: grid !important;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)) !important;
    gap: 16px !important;
    padding: 0 24px 24px !important;
}

#view-tiers .tv-portal-tier-card {
    display: flex !important;
    flex-direction: column !important;
    margin: 0 !important;
    padding: 20px !important;
    background: #FFFFFF !important;
    border: 1px solid #E9EBF1 !important;
    border-radius: 12px !important;
    box-shadow: 0 1px 2px rgba(16, 24, 40, .04) !important;
}

#view-tiers .tv-portal-tier-heading {
    display: flex !important;
    align-items: center !important;
    gap: 10px !important;
    margin-bottom: 10px !important;
}

#view-tiers .tv-portal-tier-title {
    margin: 0 !important;
    color: #0F172A !important;
    font-size: 15px !important;
    font-weight: 800 !important;
    text-transform: uppercase !important;
    letter-spacing: .4px !important;
}

#view-tiers .tv-tier-silver .tv-portal-tier-title { color: #64748B !important; }
#view-tiers .tv-tier-gold .tv-portal-tier-title { color: #9A7B1F !important; }
#view-tiers .tv-tier-platinum .tv-portal-tier-title { color: #475467 !important; }

#view-tiers .tv-portal-tier-discount {
    margin: 0 0 8px !important;
    color: #0F172A !important;
    font-size: 22px !important;
    font-weight: 800 !important;
}

#view-tiers .tv-portal-tier-description,
#view-tiers .tv-tier-requirement {
    margin: 0 0 8px !important;
    color: #4B5563 !important;
    -webkit-text-fill-color: #4B5563 !important;
    font-size: 13px !important;
    line-height: 1.5 !important;
}

#view-tiers .tv-tier-requirement {
    display: flex !important;
    align-items: flex-start !important;
    gap: 8px !important;
    margin-top: auto !important;
    padding-top: 10px !important;
}

#view-tiers .tv-tier-requirement svg {
    width: 16px !important;
    height: 16px !important;
    flex: 0 0 16px !important;
    margin-top: 2px !important;
    fill: none !important;
    stroke: #6B7280 !important;
    stroke-width: 1.6 !important;
}

/* Subjudul duplikat di halaman tingkatan disembunyikan. */
#view-tiers .tv-section-title {
    display: none !important;
}

/* ── Form deposit: rapi dan jelas ────────────────────────────────────── */
#view-deposit .tv-btn-deposit-action {
    min-height: 40px !important;
    padding: 0 16px !important;
    border-radius: 10px !important;
}

#view-deposit .form-label {
    color: #0F172A !important;
    font-size: 12.5px !important;
    font-weight: 700 !important;
    letter-spacing: .3px !important;
}

#view-deposit .form-control {
    height: 44px !important;
    border-radius: 10px !important;
    font-variant-numeric: tabular-nums !important;
}
''', encoding='utf-8')
print('css ok')
