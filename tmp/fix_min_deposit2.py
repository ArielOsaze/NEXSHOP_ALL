import pathlib

def rep(path, pairs):
    p = pathlib.Path(path)
    s = p.read_text(encoding='utf-8')
    for old, new in pairs:
        if old not in s:
            print(f"  ! {path}: tidak ketemu -> {old[:60]}")
            continue
        s = s.replace(old, new)
    p.write_text(s, encoding='utf-8')

# ── Landing: index.html ────────────────────────────────────────────────
rep('nexshop-frontend/index.html', [
    ('<span class="nx-preset-val">Rp 10.000</span>', '<span class="nx-preset-val">Rp 100.000</span>'),
    ('Min. Rp 10.000 • Maks. Rp 10.000.000', 'Min. Rp 100.000 • Maks. Rp 10.000.000'),
])

# ── Landing: marketplace.html ──────────────────────────────────────────
rep('nexshop-frontend/marketplace.html', [
    ('<span class="nx-preset-val">Rp 10.000</span>', '<span class="nx-preset-val">Rp 100.000</span>'),
    ('Min. Rp 10.000 • Maks. Rp 10.000.000', 'Min. Rp 100.000 • Maks. Rp 10.000.000'),
    ('errorText.textContent = "Minimal top up Rp 10.000";', 'errorText.textContent = "Minimal top up Rp 100.000";'),
    ('if (textSpan) textSpan.textContent = "Minimal Rp 10.000";', 'if (textSpan) textSpan.textContent = "Minimal Rp 100.000";'),
    ('helperText.textContent = "Min. Rp 10.000 • Maks. Rp 10.000.000";', 'helperText.textContent = "Min. Rp 100.000 • Maks. Rp 10.000.000";'),
])

# ── script.js (dipakai landing utama) ──────────────────────────────────
rep('nexshop-frontend/script.js', [
    ('if (amount < 10000) {\n            errorText.textContent = "Minimal top up Rp 10.000";',
     'if (amount < 100000) {\n            errorText.textContent = "Minimal top up Rp 100.000";'),
    ('if (textSpan) textSpan.textContent = "Minimal Rp 10.000";', 'if (textSpan) textSpan.textContent = "Minimal Rp 100.000";'),
    ('helperText.textContent = "Min. Rp 10.000 • Maks. Rp 10.000.000";', 'helperText.textContent = "Min. Rp 100.000 • Maks. Rp 10.000.000";'),
])

# ── Dokumen reseller ───────────────────────────────────────────────────
rep('nexshop-frontend/docs-reseller.html', [
    ('Nominal deposit minimal Rp 10.000.', 'Nominal deposit minimal Rp 100.000.'),
    ('isi saldo minimal Rp 10.000 melalui Partner Portal', 'isi saldo minimal Rp 100.000 melalui Partner Portal'),
])

# ── marketplace: validasi topup (baris ~3382) ──────────────────────────
p = pathlib.Path('nexshop-frontend/marketplace.html')
s = p.read_text(encoding='utf-8')
s = s.replace('if (amount < 10000) {', 'if (amount < 100000) {')
p.write_text(s, encoding='utf-8')

print('selesai landing + docs')
