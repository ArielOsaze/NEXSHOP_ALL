/*
  news-sw.js — Service Worker khusus NOTIFIKASI BERITA NexShop News.
  ═══════════════════════════════════════════════════════════════════════

  ARAHAN PEMILIK TOKO (verbatim):
    "notif berita dr atas gitu langsung dr web apa bisa"
    "jd notif di hp masuk dr web"

  APA INI
    Berkas ini berjalan di latar peramban pengunjung. Saat server mengirim
    pesan push (ada berita baru), berkas ini yang menampilkan notifikasi
    sistem di HP/layar pengunjung — muncul walaupun situs sedang tidak
    dibuka.

  PENTING — SENGAJA TIDAK ADA PENANGKAP "fetch"
    Service worker bisa dipakai untuk menyimpan halaman secara luring, tapi
    itu berisiko menampilkan halaman basi. Berkas ini HANYA menangani
    notifikasi, jadi tidak mengubah cara situs memuat halaman sama sekali.
*/

/* Notifikasi masuk dari server */
self.addEventListener("push", function (event) {
    var data = {};
    try {
        data = event.data ? event.data.json() : {};
    } catch (e) {
        data = { title: "NexShop News", body: event.data ? event.data.text() : "" };
    }

    var judul = data.title || "Berita baru di NexShop News";
    var opsi = {
        body: data.body || "Ada berita baru di portal NexShop News.",
        icon: data.icon || "/images/nexshop-route-192.png",
        badge: data.badge || "/images/nexshop-route-192.png",
        tag: data.tag || "nexshop-news",
        data: { url: data.url || "/berita" }
    };

    event.waitUntil(self.registration.showNotification(judul, opsi));
});

/* Notifikasi diklik: fokuskan tab portal berita yang sudah terbuka,
   kalau tidak ada buka tab baru. */
self.addEventListener("notificationclick", function (event) {
    event.notification.close();
    var tujuan = (event.notification.data && event.notification.data.url) || "/berita";

    event.waitUntil(
        clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (daftar) {
            for (var i = 0; i < daftar.length; i++) {
                var c = daftar[i];
                if (c.url.indexOf("/berita") !== -1 && "focus" in c) {
                    c.navigate(tujuan);
                    return c.focus();
                }
            }
            return clients.openWindow(tujuan);
        })
    );
});

/* Peramban mengganti langganan (mis. kunci push berganti): beri tahu
   halaman portal supaya langganan baru dikirim ulang ke server. */
self.addEventListener("pushsubscriptionchange", function (event) {
    event.waitUntil(
        self.registration.pushManager
            .subscribe(event.oldSubscription ? event.oldSubscription.options : { userVisibleOnly: true })
            .then(function (sub) {
                return fetch("/api/news/push-subscribe", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ subscription: sub.toJSON() })
                });
            })
            .catch(function () {})
    );
});
