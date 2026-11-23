package cloud.nexshop.notifier

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID

/**
 * Membaca notifikasi pembayaran masuk (GoPay Merchant, DANA Bisnis, bank) dan
 * meneruskannya ke backend NexShop dengan tanda tangan HMAC.
 *
 * Catatan: aplikasi pembayar (GoPay konsumen) juga mengirim notifikasi "Rp" —
 * karena itu daftar package harus diisi HANYA aplikasi merchant, bukan wallet
 * milik pembeli. Kalau daftar kosong, semua notifikasi ber-"Rp" diteruskan.
 */
class QrisNotificationService : NotificationListenerService() {

    companion object {
        @Volatile
        var isConnected: Boolean = false

        var onLog: ((String) -> Unit)? = null

        private fun log(msg: String) {
            onLog?.invoke(msg)
        }
    }

    override fun onListenerConnected() {
        super.onListenerConnected()
        isConnected = true
        log("[service] terhubung — siap membaca notifikasi pembayaran")
    }

    override fun onListenerDisconnected() {
        isConnected = false
        log("[service] terputus")
        super.onListenerDisconnected()
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null) return
        val pkg = sbn.packageName ?: return

        val filter = AppPrefs.daftarPackage(applicationContext)
        if (filter.isNotEmpty() && filter.none { pkg == it || pkg.startsWith("$it.") }) return

        val extras = sbn.notification?.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim() ?: ""
        val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim() ?: ""
        val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim() ?: ""
        val isi = if (bigText.isNotEmpty()) bigText else text
        if (isi.isEmpty()) return

        val gabung = "$title $isi"
        val lower = gabung.lowercase(Locale.ROOT)
        if (!lower.contains("rp") && !lower.contains("idr")) return

        val server = AppPrefs.getServerUrl(applicationContext)
        val sourceId = AppPrefs.getSourceId(applicationContext)
        val secret = AppPrefs.getSourceSecret(applicationContext)
        if (server.isBlank() || sourceId.isBlank() || secret.isBlank()) {
            log("[service] notifikasi Rp dari $pkg diabaikan — konfigurasi belum lengkap")
            return
        }

        val iso = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).apply {
            timeZone = TimeZone.getTimeZone("UTC")
        }
        val eventId = "android-${sbn.id}-${sbn.postTime}-${UUID.randomUUID().toString().take(6)}"
        val payload = JSONObject().apply {
            put("package", pkg)
            put("app_name", pkg)
            put("title", title)
            put("text", gabung)
            put("posted_at", iso.format(Date(sbn.postTime)))
        }.toString()

        log("[service] $pkg → ${isi.take(80)}")

        Thread {
            try {
                val res = QrisApiClient.sendMutationWebhook(server, sourceId, secret, eventId, payload)
                log("[kirim] HTTP ${res.code}: ${res.body.take(160)}")
            } catch (e: Exception) {
                log("[kirim] gagal: ${e.message}")
            }
        }.start()
    }
}
