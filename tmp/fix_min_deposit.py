import pathlib, re

def edit(path, pairs, count_check=True):
    p = pathlib.Path(path)
    s = p.read_text(encoding='utf-8')
    for old, new in pairs:
        if old not in s:
            print(f"  ! tidak ketemu di {path}: {old[:70]}")
            continue
        s = s.replace(old, new, 1 if count_check else -1)
    p.write_text(s, encoding='utf-8')

print("== backend ==")
edit('nexshop-backend/controllers/walletController.js', [
    ('if (!amount || isNaN(amount) || amount < 10000) {\n        return res.status(400).json({ message: "Nominal topup minimal Rp 10.000" });',
     'if (!amount || isNaN(amount) || amount < 100000) {\n        return res.status(400).json({ message: "Minimal deposit Rp 100.000" });'),
])

edit('nexshop-backend/controllers/topupController.js', [
    ('if (!Number.isSafeInteger(nominal) || nominal < 1000 || nominal > 100000000) {\n        return res.status(400).json({ message: "Nominal deposit harus bilangan bulat antara Rp1.000 dan Rp100.000.000." });',
     'if (!Number.isSafeInteger(nominal) || nominal < 100000 || nominal > 100000000) {\n        return res.status(400).json({ message: "Minimal deposit Rp 100.000 (maksimal Rp100.000.000)." });'),
])

print("== portal ==")
edit('nexshop-frontend/portal-reseller.html', [
    ('<input type="number" id="inputDepositAmount" value="100000" min="20000" step="10000" class="form-control" data-csp-style="sf2644808982644">',
     '<input type="number" id="inputDepositAmount" value="100000" min="100000" step="10000" class="form-control" data-csp-style="sf2644808982644">\n                                <small class="ax-bantuan">Minimal deposit Rp 100.000.</small>'),
    ('<button type="button" class="tv-btn-deposit-action" data-csp-onclick="h3c768efc9077c5">Rp 50.000</button>\n                                <button type="button" class="tv-btn-deposit-action" data-csp-onclick="h2470867054c99e">Rp 100.000</button>',
     '<button type="button" class="tv-btn-deposit-action" data-csp-onclick="h2470867054c99e">Rp 100.000</button>'),
    ('Minimal deposit Rp 10.000. Tidak ada batas masa berlaku saldo.',
     'Minimal deposit Rp 100.000. Tidak ada batas masa berlaku saldo.'),
    ('if (!amount || amount < 10000) {\n                showToast("Nominal deposit minimal Rp 10.000");',
     'if (!amount || amount < 100000) {\n                showToast("Nominal deposit minimal Rp 100.000");'),
])

print("== landing ==")
for f in ['nexshop-frontend/index.html', 'nexshop-frontend/marketplace.html']:
    p = pathlib.Path(f)
    s = p.read_text(encoding='utf-8')
    before = s
    s = s.replace('<span class="nx-preset-val">Rp 50.000</span>', '<span class="nx-preset-val">Rp 100.000</span>')
    if s != before:
        print(f"  preset 50k -> 100k di {f}")
    p.write_text(s, encoding='utf-8')

print("selesai")
