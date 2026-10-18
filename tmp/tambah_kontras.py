import pathlib

p = pathlib.Path('nexshop-frontend/portal-dash-2026.js')
s = p.read_text(encoding='utf-8')

if 'function perbaikiKontras(' not in s:
    fungsi = '''    // ── Penjaga kontras: hitung latar efektif lalu pilih warna teks terbaik ──
    function perbaikiKontras() {
        var SELEKTOR = [
            ".tv-brand-title span", ".tv-brand-sub", ".tv-brand-tag", ".pr-navlabel", ".pr-sidebar-version",
            ".tv-nav-link", ".tv-nav-link *", ".tv-user-avatar", ".tv-user-name", ".tv-badge-role", ".tv-badge-tier",
            ".tv-section-title", ".tv-section-title span", ".tv-portal-tier-title", ".tv-portal-tier-discount",
            ".tv-btn-deposit-action", ".tv-btn-deposit-action span", ".tv-deposit-method-option",
            ".tvd-stat small", ".tvd-stat-top span", ".tvd-date", ".tvd-page-head p", ".tvd-page-crumb",
            ".tvd-balance-label", ".tvd-balance-note", ".tvd-level-link", ".tvd-level-note", ".tv-portal-password-link",
            "#btnLoginSubmit", "#btnLoginSubmit span", "#btnSubmitDeposit", "#btnSubmitDeposit span",
            ".tv-auth-card-title", ".tv-auth-card-subtitle", ".ax-bantuan", ".tv-auth-tab"
        ];

        function latar(el) {
            var e = el;
            while (e && e.nodeType === 1) {
                var c = getComputedStyle(e);
                var g = c.backgroundImage || "";
                if (g && g !== "none") {
                    var m = g.match(/rgba?\\(([\\d.]+),\\s*([\\d.]+),\\s*([\\d.]+)/);
                    if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
                }
                var bg = c.backgroundColor || "";
                var m2 = bg.match(/rgba?\\(([\\d.]+),\\s*([\\d.]+),\\s*([\\d.]+)(?:,\\s*([\\d.]+))?\\)/);
                if (m2 && (m2[4] === undefined || Number(m2[4]) > 0.5)) {
                    return [Number(m2[1]), Number(m2[2]), Number(m2[3])];
                }
                e = e.parentElement;
            }
            return [255, 255, 255];
        }

        function luminansi(rgb) {
            return rgb.map(function (v) {
                var c = v / 255;
                return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
            }).reduce(function (a, v, i) { return a + v * [0.2126, 0.7152, 0.0722][i]; }, 0);
        }

        function rasio(a, b) {
            var la = luminansi(a), lb = luminansi(b);
            return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
        }

        var kandidat = ["#FFFFFF", "#0F172A", "#5B7180", "#B9C7DC"];
        SELEKTOR.forEach(function (sel) {
            document.querySelectorAll(sel).forEach(function (el) {
                var c = getComputedStyle(el);
                if (c.display === "none" || c.visibility === "hidden") return;
                var teks = (el.textContent || "").trim();
                if (!teks) return;
                var belakang = latar(el);
                var warna = c.color.match(/rgba?\\(([\\d.]+),\\s*([\\d.]+),\\s*([\\d.]+)/);
                if (!warna) return;
                var sekarang = [Number(warna[1]), Number(warna[2]), Number(warna[3])];
                var ukuran = parseFloat(c.fontSize) || 14;
                var tebal = Number(c.fontWeight) || 400;
                var besar = ukuran >= 24 || (ukuran >= 18.66 && tebal >= 700);
                var ambang = besar ? 3 : 4.5;
                if (rasio(sekarang, belakang) >= ambang) return;

                var terbaik = kandidat[0], nilaiTerbaik = 0;
                kandidat.forEach(function (k) {
                    var m = k.match(/#(..)(..)(..)/);
                    var rgb = [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
                    var n = rasio(rgb, belakang);
                    if (n > nilaiTerbaik) { nilaiTerbaik = n; terbaik = k; }
                });
                if (nilaiTerbaik >= ambang) {
                    el.style.setProperty("color", terbaik, "important");
                    el.style.setProperty("-webkit-text-fill-color", terbaik, "important");
                }
            });
        });
    }

'''
    s = s.replace('    function mulai() {', fungsi + '    function mulai() {', 1)
    p.write_text(s, encoding='utf-8')
    print('fungsi ditambahkan')
else:
    print('sudah ada')

print('cek:', 'function perbaikiKontras(' in pathlib.Path('nexshop-frontend/portal-dash-2026.js').read_text(encoding='utf-8'))
