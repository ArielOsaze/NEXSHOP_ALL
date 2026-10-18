import io

p = 'nexshop-frontend/portal-reseller.html'
s = open(p, encoding='utf-8').read()
start = s.index('<div id="view-dashboard" class="tv-console-view active">')
end = s.index('<!-- VIEW 2: PRODUK', start)

new = '''<div id="view-dashboard" class="tv-console-view active" data-static="1">

                <div class="tvd-head">
                    <div class="tvd-head-left">
                        <h1 class="tvd-greeting">Selamat siang, <span id="tvdName">Mitra</span> <span class="tvd-wave" aria-hidden="true">&#128075;</span></h1>
                        <p class="tvd-date" id="tvdDate">Minggu, 18 Oktober 2026 &middot; Ringkasan aktivitas toko kamu</p>
                    </div>
                    <div class="tvd-member">
                        <span>Member Code</span>
                        <strong id="tvdCode">&mdash;</strong>
                        <button type="button" id="tvdCopyCode" aria-label="Salin member code">
                            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.4" y="8.4" width="10.4" height="10.4" rx="2"/><path d="M15.6 8.4V6.2A1.8 1.8 0 0 0 13.8 4.4H6.2A1.8 1.8 0 0 0 4.4 6.2v7.6a1.8 1.8 0 0 0 1.8 1.8h2.2"/></svg>
                        </button>
                    </div>
                </div>

                <section class="tvd-top">
                    <article class="tvd-balance">
                        <div class="tvd-balance-head">
                            <span class="tvd-balance-label">
                                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7.6h13.6a2.4 2.4 0 0 1 2.4 2.4v6.4a2.4 2.4 0 0 1-2.4 2.4H5.6A1.6 1.6 0 0 1 4 17.2Z"/><path d="M4 7.6V6.4A1.6 1.6 0 0 1 5.6 4.8h10"/><path d="M16.4 12.4h1.8"/></svg>
                                Saldo kredit
                            </span>
                            <button type="button" class="tvd-eye" id="tvdEye" aria-label="Sembunyikan saldo">
                                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.8 12S6.4 5.6 12 5.6 21.2 12 21.2 12 17.6 18.4 12 18.4 2.8 12 2.8 12Z"/><circle cx="12" cy="12" r="3"/></svg>
                            </button>
                        </div>
                        <div class="tvd-balance-amount" id="tvdBalanceAmount">Rp 0</div>
                        <p class="tvd-balance-note" id="tvdBalanceNote">Saldo modal untuk transaksi</p>
                        <div class="tvd-balance-actions">
                            <button type="button" class="tvd-btn-gold" data-view-target="view-deposit">
                                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5.6v12.8"/><path d="M5.6 12h12.8"/></svg>
                                Deposit
                            </button>
                            <button type="button" class="tvd-btn-ghost" data-view-target="view-mutasi">
                                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.4 8.4h13.2l-3.2-3.2"/><path d="M19.6 15.6H6.4l3.2 3.2"/></svg>
                                Mutasi
                            </button>
                        </div>
                    </article>

                    <div class="tvd-grid4">
                        <article class="tvd-stat">
                            <div class="tvd-stat-top"><span>Transaksi hari ini</span><i class="tvd-stat-ico"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.4 3.6h11.2v16.8l-2.8-2-2.8 2-2.8-2-2.8 2Z"/><path d="M9.2 8h5.6"/><path d="M9.2 11.6h5.6"/></svg></i></div>
                            <strong id="statTodayCount">0</strong>
                            <small id="tvdSubTodayCount">vs kemarin 0</small>
                        </article>
                        <article class="tvd-stat">
                            <div class="tvd-stat-top"><span>Omzet hari ini</span><i class="tvd-stat-ico"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16 5.2-5.2 3.6 3.6L20 7.2"/><path d="M15.2 7.2H20v4.8"/></svg></i></div>
                            <strong id="statTodayAmount">Rp 0</strong>
                            <small id="tvdSubTodayAmount">vs kemarin Rp 0</small>
                        </article>
                        <article class="tvd-stat">
                            <div class="tvd-stat-top"><span>Transaksi bulan ini</span><i class="tvd-stat-ico"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5.6" width="16" height="14.4" rx="2"/><path d="M4 10h16"/><path d="M8.4 3.6v3.6"/><path d="M15.6 3.6v3.6"/></svg></i></div>
                            <strong id="statThisMonthCount">0</strong>
                            <small id="tvdSubThisMonthCount">bulan lalu 0</small>
                        </article>
                        <article class="tvd-stat">
                            <div class="tvd-stat-top"><span>Omzet bulan ini</span><i class="tvd-stat-ico"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.8 4.4h10.4a2 2 0 0 1 2 2v13.2H6.8a2 2 0 0 0-2 2V6.4a2 2 0 0 1 2-2Z"/><path d="M8.8 8.4h6.4"/><path d="M8.8 12h6.4"/></svg></i></div>
                            <strong id="statThisMonthAmount">Rp 0</strong>
                            <small id="tvdSubThisMonthAmount">bulan lalu Rp 0</small>
                        </article>
                    </div>
                </section>

                <section class="tvd-mid">
                    <article class="tvd-chart">
                        <div class="tvd-chart-head">
                            <div>
                                <h2>Volume transaksi</h2>
                                <p id="chartDateRangeLabel">14 hari terakhir</p>
                            </div>
                            <div class="tvd-seg" role="group" aria-label="Rentang grafik">
                                <button type="button" data-range="7" class="active">7H</button>
                                <button type="button" data-range="14">14H</button>
                                <button type="button" data-range="30">30H</button>
                            </div>
                        </div>
                        <div class="tv-chart-container">
                            <canvas id="tvTransactionChart"></canvas>
                        </div>
                    </article>

                    <aside class="tvd-rail">
                        <section class="tvd-level">
                            <div class="tvd-level-head">
                                <span class="tvd-level-badge">
                                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.8 7.4 4.2v8.4L12 19.6 4.6 15.4V7Z"/><path d="m12 7 2.2 2.2-2.2 2.2-2.2-2.2Z"/></svg>
                                    <span>Level kamu <b id="tvdLevelTier">Silver</b></span>
                                </span>
                                <a href="#" class="tvd-level-link" data-view-target="view-tiers">Lihat benefit</a>
                            </div>
                            <div class="tvd-level-row"><span>Menuju VIP</span><b id="tvdLevelPct">0%</b></div>
                            <div class="tvd-level-bar"><i id="tvdLevelFill"></i></div>
                            <p class="tvd-level-note" id="tvdLevelNote">Tingkat akun kamu saat ini</p>
                        </section>

                        <section class="tvd-sec">
                            <div class="tvd-sec-head">
                                <h3>Keamanan akun</h3>
                                <span class="tvd-sec-chip" id="tvdSecChip">0 dari 2</span>
                            </div>
                            <div class="tvd-sec-body" id="tvSecurityList"></div>
                        </section>

                        <section class="tvd-quick">
                            <div class="tvd-quick-head"><h3>Aksi cepat</h3></div>
                            <div class="tvd-quick-row">
                                <button type="button" data-view-target="view-products">
                                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.6 8.2 12 4.4l8.4 3.8-8.4 3.8z"/><path d="M3.6 12.2 12 16l8.4-3.8"/><path d="M3.6 16.2 12 20l8.4-3.8"/></svg>
                                    Beli produk
                                </button>
                                <button type="button" data-view-target="view-products">
                                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.4 12.6 12.6 4.8H4.8v7.8l7.8 7.8Z"/><circle cx="8.4" cy="8.4" r="1.2"/></svg>
                                    Harga
                                </button>
                            </div>
                        </section>
                    </aside>
                </section>

                <div id="tvNewsFeedList" hidden></div>
            </div>

            '''

s = s[:start] + new + s[end:]
open(p, 'w', encoding='utf-8').write(s)
print('replaced ok', len(new))
