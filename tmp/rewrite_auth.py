import re

p = 'nexshop-frontend/portal-reseller.html'
s = open(p, encoding='utf-8').read()

awal = s.index('<section class="tv-auth-intro"')
akhir = s.index('</section>', awal) + len('</section>')

ilustrasi = '''<section class="tv-auth-intro" aria-labelledby="portalAuthHeadline">
                <div class="ax-brand">
                    <span class="ax-brand-mark">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6 20.6 7.4v9.2L12 21.4 3.4 16.6V7.4Z"/><path d="m8.6 12.2 2.4 2.4 4.6-4.9"/></svg>
                    </span>
                    <span class="ax-brand-text"><strong>NexShop</strong><small>Partner Portal</small></span>
                </div>

                <div class="ax-hero" aria-hidden="true">
                    <svg viewBox="0 0 420 360" role="img">
                        <ellipse cx="210" cy="322" rx="132" ry="18" fill="rgba(0,0,0,.28)"/>
                        <circle cx="210" cy="176" r="132" fill="none" stroke="rgba(201,162,39,.35)" stroke-width="1.4"/>
                        <circle cx="210" cy="176" r="104" fill="none" stroke="rgba(255,255,255,.10)" stroke-width="1.4"/>
                        <g transform="translate(158 74)">
                            <rect x="0" y="0" width="104" height="196" rx="18" fill="#0B1739" stroke="#243063" stroke-width="2"/>
                            <rect x="8" y="14" width="88" height="164" rx="12" fill="url(#axScreen)"/>
                            <rect x="40" y="6" width="24" height="4" rx="2" fill="#243063"/>
                            <rect x="30" y="188" width="44" height="6" rx="3" fill="#243063"/>
                            <rect x="20" y="96" width="64" height="8" rx="4" fill="rgba(255,255,255,.55)"/>
                            <rect x="20" y="112" width="44" height="8" rx="4" fill="rgba(255,255,255,.35)"/>
                        </g>
                        <g fill="#F2C14E">
                            <circle cx="96" cy="120" r="20"/><circle cx="112" cy="96" r="14"/><circle cx="82" cy="152" r="12"/>
                            <circle cx="330" cy="132" r="17"/><circle cx="348" cy="108" r="12"/><circle cx="312" cy="160" r="11"/>
                        </g>
                        <g fill="none" stroke="#0B1739" stroke-width="2" opacity=".35">
                            <circle cx="96" cy="120" r="10"/><circle cx="330" cy="132" r="8"/>
                        </g>
                        <g transform="translate(56 208)" fill="#16224D" stroke="#2C3A72" stroke-width="2">
                            <rect x="0" y="0" width="86" height="52" rx="16"/>
                            <circle cx="22" cy="18" r="7" fill="#F2C14E" stroke="none"/>
                            <circle cx="66" cy="34" r="7" fill="#F2C14E" stroke="none"/>
                        </g>
                        <g transform="translate(292 214)">
                            <rect x="0" y="14" width="72" height="56" rx="8" fill="#16224D" stroke="#2C3A72" stroke-width="2"/>
                            <rect x="0" y="14" width="72" height="14" fill="#0B1739"/>
                            <path d="M36 14V4l10 6-10 6z" fill="#F2C14E"/>
                            <path d="M36 22v48M0 40h72" stroke="#F2C14E" stroke-width="3" opacity=".85"/>
                        </g>
                        <g transform="translate(300 74)">
                            <path d="M14 0 4 24h9l-4 20 16-26h-9l6-18z" fill="#F2C14E"/>
                        </g>
                        <defs>
                            <linearGradient id="axScreen" x1="0" y1="0" x2="1" y2="1">
                                <stop offset="0" stop-color="#2E3A78"/>
                                <stop offset="1" stop-color="#4B5BD6"/>
                            </linearGradient>
                        </defs>
                    </svg>
                </div>

                <h1 id="portalAuthHeadline" class="ax-headline">Satu portal untuk jualan produk digital.</h1>
                <p class="ax-sub">Harga modal mitra, katalog tersinkron, dan laporan transaksi dalam satu tempat.</p>

                <div class="ax-divider"></div>

                <dl class="ax-stats">
                    <div><dt>11.500+</dt><dd>Produk aktif</dd></div>
                    <div><dt>API</dt><dd>Integrasi H2H</dd></div>
                    <div><dt>24/7</dt><dd>Akses portal</dd></div>
                </dl>
            </section>'''

s = s[:awal] + ilustrasi + s[akhir:]

# Judul kartu dinamis per tab
s = s.replace('<h2 class="tv-auth-card-title">Akses Partner Portal</h2>',
              '<h2 class="tv-auth-card-title" id="axAuthTitle">Masuk ke akun</h2>')
s = s.replace('<p class="tv-auth-card-subtitle">Masuk atau kirim pengajuan mitra baru.</p>',
              '<p class="tv-auth-card-subtitle" id="axAuthSubtitle">Selamat datang kembali. Masukkan email dan password untuk melanjutkan.</p>')

open(p, 'w', encoding='utf-8').write(s)
print('markup ok')
