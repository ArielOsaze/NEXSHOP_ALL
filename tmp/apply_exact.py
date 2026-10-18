import re

# ── A. HTML: hapus id duplikat, sisipkan CSS baru, naikkan cache buster ──
p = 'nexshop-frontend/portal-reseller.html'
s = open(p, encoding='utf-8').read()

s = s.replace('<div class="tv-security-links" id="tvSecurityList">',
              '<div class="tv-security-links" id="tvSecurityListLama">', 1)

if 'portal-exact-2026.css' not in s:
    s = s.replace('<link rel="stylesheet" href="portal-tv-2026.css?v=20261018-tv7">',
                  '<link rel="stylesheet" href="portal-tv-2026.css?v=20261018-tv8">\n'
                  '    <link rel="stylesheet" href="portal-exact-2026.css?v=20261018-tv8">', 1)
else:
    s = s.replace('portal-exact-2026.css?v=20261018-tv7', 'portal-exact-2026.css?v=20261018-tv8')

s = s.replace('portal-dash-2026.js?v=20261018-tv7', 'portal-dash-2026.js?v=20261018-tv8')
s = s.replace('portal-tv-2026.css?v=20261018-tv7', 'portal-tv-2026.css?v=20261018-tv8')

# ── B. Grafik: garis → batang ──
awal = s.index('ctx.beginPath();\n            ctx.moveTo(points[0].x, points[0].y);')
akhir = s.index('            // Kalau memang belum ada transaksi', awal)
batang = '''// Batang, mengikuti acuan (batang navy, batang hari ini emas).
            const lebarBar = Math.max(5, Math.min(28, (plotW / points.length) * 0.55));
            points.forEach((p, i) => {
                const tinggi = Math.max(0, padding.top + plotH - p.y);
                const x = p.x - lebarBar / 2;
                const y = padding.top + plotH - tinggi;
                const r = Math.min(3, lebarBar / 2);
                ctx.fillStyle = (i === points.length - 1) ? "#C9A227" : "#12173C";
                ctx.beginPath();
                ctx.moveTo(x, padding.top + plotH);
                ctx.lineTo(x, y + r);
                ctx.quadraticCurveTo(x, y, x + r, y);
                ctx.lineTo(x + lebarBar - r, y);
                ctx.quadraticCurveTo(x + lebarBar, y, x + lebarBar, y + r);
                ctx.lineTo(x + lebarBar, padding.top + plotH);
                ctx.closePath();
                ctx.fill();
            });

'''
s = s[:awal] + batang + s[akhir:]
open(p, 'w', encoding='utf-8').write(s)
print('html ok')

# ── C. JS: mode statis + isi kartu ──
j = 'nexshop-frontend/portal-dash-2026.js'
t = open(j, encoding='utf-8').read()

t = t.replace('''    function susunDashboard() {''',
              '''    function susunDashboard() {
        if (document.querySelector('#view-dashboard[data-static="1"]')) return;''', 1)

t = t.replace('''    function lengkapiRail() {
        var rail = document.querySelector(".tvd-rail");''',
              '''    function lengkapiRail() {
        if (document.querySelector('#view-dashboard[data-static="1"]')) return;
        var rail = document.querySelector(".tvd-rail");''', 1)

t = t.replace('''        var pasangan = [
            ["statTodayCount", "statYesterdayCount", "vs kemarin"],
            ["statTodayAmount", "statYesterdayAmount", "vs kemarin"],
            ["statThisMonthCount", "statLastMonthCount", "bulan lalu"],
            ["statThisMonthAmount", "statLastMonthAmount", "bulan lalu"]
        ];
        pasangan.forEach(function (p) {
            var kartu = document.getElementById(p[0]);
            if (!kartu) return;
            var kolom = kartu.closest(".tv-stat-metric-col");
            if (!kolom || kolom.querySelector(".tvd-stat-sub")) return;
            var lain = document.getElementById(p[1]);
            var sub = document.createElement("span");
            sub.className = "tvd-stat-sub";
            sub.textContent = p[2] + " " + (teks(lain) || "0");
            kolom.appendChild(sub);
        });''',
              '''        var pasangan = [
            ["statTodayCount", "statYesterdayCount", "tvdSubTodayCount", "vs kemarin"],
            ["statTodayAmount", "statYesterdayAmount", "tvdSubTodayAmount", "vs kemarin"],
            ["statThisMonthCount", "statLastMonthCount", "tvdSubThisMonthCount", "bulan lalu"],
            ["statThisMonthAmount", "statLastMonthAmount", "tvdSubThisMonthAmount", "bulan lalu"]
        ];
        pasangan.forEach(function (p) {
            var lain = document.getElementById(p[1]);
            var sub = document.getElementById(p[2]);
            if (!sub) return;
            sub.textContent = p[3] + " " + (teks(lain) || "0");
        });''', 1)

t = t.replace('''    function mulai() {''',
              '''    function isiTampilanStatis() {
        if (!document.querySelector('#view-dashboard[data-static="1"]')) return;

        function salin(idSumber, idTujuan, bersih) {
            var sumber = document.getElementById(idSumber);
            var tujuan = document.getElementById(idTujuan);
            var nilai = teks(sumber);
            if (!tujuan || !nilai || /^Memuat/i.test(nilai)) return;
            tujuan.textContent = bersih ? bersih(nilai) : nilai;
        }

        function perbarui() {
            salin("topWidgetFullName", "tvdName", function (v) { return v.split(" ")[0]; });
            salin("topWidgetMemberCode", "tvdCode");
            salin("topWidgetBalance", "tvdBalanceAmount");

            var badge = teks(document.getElementById("sidebarTierBadge"));
            var lvl = document.getElementById("tvdLevelTier");
            if (lvl && badge && badge !== "\\u2014" && !/^Menunggu/i.test(badge)) {
                lvl.textContent = badge.replace(/\\s*\\u00b7.*$/, "");
            }

            var omzet = teks(document.getElementById("statThisMonthAmount")).replace(/[^0-9]/g, "");
            var nilaiOmzet = parseInt(omzet || "0", 10);
            var target = 700000000;
            var persen = Math.max(0, Math.min(100, Math.round((nilaiOmzet / target) * 100)));
            var pct = document.getElementById("tvdLevelPct");
            var fill = document.getElementById("tvdLevelFill");
            var catatan = document.getElementById("tvdLevelNote");
            if (pct) pct.textContent = persen + "%";
            if (fill) fill.style.width = persen + "%";
            if (catatan) {
                catatan.textContent = "Rp " + nilaiOmzet.toLocaleString("id-ID") +
                    " / Rp 700 jt omzet bulan ini";
            }

            var daftar = document.getElementById("tvSecurityList");
            var chip = document.getElementById("tvdSecChip");
            if (daftar && chip) {
                var baris = daftar.children.length;
                var beres = daftar.querySelectorAll(".is-aktif, .tv-sec-ok, .is-ok").length;
                chip.textContent = (beres || 0) + " dari " + (baris || 2);
            }
        }

        perbarui();
        [600, 1500, 3000, 6000].forEach(function (ms) { setTimeout(perbarui, ms); });

        var mata = document.getElementById("tvdEye");
        var saldo = document.getElementById("tvdBalanceAmount");
        if (mata && saldo) {
            mata.addEventListener("click", function () {
                var tersembunyi = mata.getAttribute("data-sembunyi") === "1";
                mata.setAttribute("data-sembunyi", tersembunyi ? "0" : "1");
                var asli = teks(document.getElementById("topWidgetBalance")) || saldo.textContent;
                saldo.textContent = tersembunyi ? asli : "Rp \\u2022\\u2022\\u2022\\u2022";
            });
        }

        var tombolSalin = document.getElementById("tvdCopyCode");
        if (tombolSalin) {
            tombolSalin.addEventListener("click", function () {
                var kode = teks(document.getElementById("tvdCode"));
                if (kode && navigator.clipboard) navigator.clipboard.writeText(kode);
            });
        }

        var seg = document.querySelector(".tvd-seg");
        if (seg) {
            seg.addEventListener("click", function (ev) {
                var tombol = ev.target.closest("button[data-range]");
                if (!tombol) return;
                seg.querySelectorAll("button").forEach(function (b) { b.classList.remove("active"); });
                tombol.classList.add("active");
                var label = document.getElementById("chartDateRangeLabel");
                if (label) label.textContent = tombol.getAttribute("data-range") + " hari terakhir";
            });
        }
    }

    function mulai() {''', 1)

t = t.replace('''        lengkapiRail();
        subteksStatistik();''',
              '''        lengkapiRail();
        subteksStatistik();
        isiTampilanStatis();''', 1)

open(j, 'w', encoding='utf-8').write(t)
print('js ok')
