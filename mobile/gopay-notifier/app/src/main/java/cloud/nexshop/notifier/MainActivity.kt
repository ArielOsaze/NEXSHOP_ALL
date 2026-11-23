package cloud.nexshop.notifier

import android.app.Activity
import android.content.ComponentName
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.provider.Settings
import android.text.InputType
import android.text.method.PasswordTransformationMethod
import android.view.Gravity
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import org.json.JSONObject

class MainActivity : Activity() {

    private lateinit var statusChip: TextView
    private lateinit var statusDetail: TextView
    private lateinit var logView: TextView
    private lateinit var inputServer: EditText
    private lateinit var inputSource: EditText
    private lateinit var inputSecret: EditText
    private lateinit var inputPackages: EditText

    private val ink = Color.parseColor("#0A1418")
    private val muted = Color.parseColor("#4A5A63")
    private val line = Color.parseColor("#E2DCD0")
    private val paper = Color.parseColor("#FBFAF7")
    private val cyan = Color.parseColor("#067A93")
    private val ok = Color.parseColor("#0F7B4F")
    private val bad = Color.parseColor("#B42318")

    private fun dp(n: Int): Int = (n * resources.displayMetrics.density).toInt()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        QrisNotificationService.onLog = { msg ->
            runOnUiThread {
                tambahLog(msg)
                // Status ikut diperbarui saat service connect/disconnect.
                perbaruiStatus()
            }
        }
        muatKonfigurasiBerkas()

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(24), dp(20), dp(32))
            setBackgroundColor(paper)
        }

        // ── Kepala ────────────────────────────────────────────────
        val kepala = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        kepala.addView(ImageView(this).apply {
            setImageResource(R.mipmap.ic_launcher)
            layoutParams = LinearLayout.LayoutParams(dp(44), dp(44))
        })
        val teksKepala = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(12), 0, 0, 0)
        }
        teksKepala.addView(TextView(this).apply {
            text = "NexShop Notifier"
            textSize = 20f
            setTextColor(ink)
            setTypeface(typeface, Typeface.BOLD)
        })
        teksKepala.addView(TextView(this).apply {
            text = "Pemantau pembayaran QRIS"
            textSize = 12.5f
            setTextColor(muted)
        })
        kepala.addView(teksKepala)
        root.addView(kepala, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))

        root.addView(TextView(this).apply {
            text = "Aplikasi ini membaca notifikasi pembayaran dari aplikasi merchant (GoPay Merchant, DANA Bisnis, bank) lalu mengirimkannya ke NexShop untuk mencocokkan pesanan."
            textSize = 12.5f
            setTextColor(muted)
            setPadding(0, dp(12), 0, dp(20))
            setLineSpacing(dp(2).toFloat(), 1f)
        })

        // ── Kartu status ─────────────────────────────────────────
        val kartuStatus = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = kotak(Color.WHITE, line, 12)
            setPadding(dp(16), dp(16), dp(16), dp(16))
        }
        val barisStatus = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        barisStatus.addView(TextView(this).apply {
            text = "STATUS"
            textSize = 11f
            letterSpacing = 0.08f
            setTextColor(muted)
            setTypeface(typeface, Typeface.BOLD)
        })
        statusChip = TextView(this).apply {
            text = "MEMUAT"
            textSize = 11f
            setTypeface(typeface, Typeface.BOLD)
            setPadding(dp(10), dp(4), dp(10), dp(4))
        }
        barisStatus.addView(LinearLayout(this).apply { setPadding(dp(8), 0, 0, 0) })
        barisStatus.addView(statusChip)
        kartuStatus.addView(barisStatus)
        statusDetail = TextView(this).apply {
            text = "Memeriksa akses notifikasi…"
            textSize = 13f
            setTextColor(ink)
            setPadding(0, dp(8), 0, 0)
        }
        kartuStatus.addView(statusDetail)
        root.addView(kartuStatus)

        // ── Konfigurasi ──────────────────────────────────────────
        root.addView(judulBagian("KONEKSI"))
        inputServer = tambahField(root, "URL server", AppPrefs.getServerUrl(this), InputType.TYPE_TEXT_VARIATION_URI)
        inputSource = tambahField(root, "Source ID", AppPrefs.getSourceId(this), InputType.TYPE_CLASS_TEXT)
        inputSecret = tambahField(root, "Source secret", AppPrefs.getSourceSecret(this), InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD)
        inputPackages = tambahField(root, "Package merchant (pisah koma)", AppPrefs.getPackages(this), InputType.TYPE_CLASS_TEXT)

        root.addView(tombol("Simpan pengaturan", cyan, Color.WHITE, null) {
            AppPrefs.setServerUrl(this, inputServer.text.toString())
            AppPrefs.setSourceId(this, inputSource.text.toString())
            AppPrefs.setSourceSecret(this, inputSecret.text.toString())
            AppPrefs.setPackages(this, inputPackages.text.toString())
            tambahLog("[app] konfigurasi disimpan")
            perbaruiStatus()
        })
        root.addView(tombol("Buka akses notifikasi", Color.WHITE, ink, line) {
            startActivity(Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS"))
        })
        root.addView(tombol("Kirim notifikasi uji", Color.WHITE, ink, line) { kirimUji() })

        // ── Log ──────────────────────────────────────────────────
        root.addView(judulBagian("LOG AKTIVITAS"))
        val kartuLog = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = kotak(Color.WHITE, line, 12)
            setPadding(dp(14), dp(12), dp(14), dp(12))
        }
        logView = TextView(this).apply {
            text = "Belum ada aktivitas."
            textSize = 11.5f
            setTextColor(Color.parseColor("#2E4045"))
            typeface = Typeface.MONOSPACE
            setTextIsSelectable(true)
            setLineSpacing(dp(2).toFloat(), 1f)
        }
        kartuLog.addView(logView)
        root.addView(kartuLog)

        setContentView(ScrollView(this).apply {
            setBackgroundColor(paper)
            addView(root)
        })

        perbaruiStatus()

        // Jalur uji otomatis: adb shell am start ... --ez test true
        if (intent?.getBooleanExtra("test", false) == true) {
            root.postDelayed({ kirimUji() }, 800)
        }
    }

    override fun onResume() {
        super.onResume()
        perbaruiStatus()
    }

    /**
     * Provisioning sekali jalan: kalau berkas config.json ada di folder
     * eksternal aplikasi, nilainya dipakai saat prefs masih kosong. Berguna
     * untuk pemasangan massal lewat adb tanpa mengetik rahasia di layar.
     */
    private fun muatKonfigurasiBerkas() {
        try {
            val f = java.io.File(getExternalFilesDir(null), "config.json")
            if (!f.exists()) return
            val j = JSONObject(f.readText())
            if (AppPrefs.getSourceSecret(this).isBlank() && j.has("secret")) {
                AppPrefs.setServerUrl(this, j.optString("server", AppPrefs.getServerUrl(this)))
                AppPrefs.setSourceId(this, j.optString("source_id", AppPrefs.getSourceId(this)))
                AppPrefs.setSourceSecret(this, j.optString("secret", ""))
                AppPrefs.setPackages(this, j.optString("packages", AppPrefs.getPackages(this)))
            }
        } catch (_: Exception) {
            // Konfigurasi berkas opsional; jangan gagalkan aplikasi.
        }
    }

    // ── Pembantu tampilan ────────────────────────────────────────
    private fun kotak(warna: Int, garis: Int, radius: Int): GradientDrawable =
        GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = dp(radius).toFloat()
            setColor(warna)
            setStroke(dp(1), garis)
        }

    private fun judulBagian(teks: String): TextView = TextView(this).apply {
        text = teks
        textSize = 11f
        letterSpacing = 0.08f
        setTextColor(muted)
        setTypeface(typeface, Typeface.BOLD)
        setPadding(0, dp(24), 0, dp(10))
    }

    private fun tambahField(parent: LinearLayout, label: String, nilai: String, tipe: Int): EditText {
        parent.addView(TextView(this).apply {
            text = label
            textSize = 12.5f
            setTextColor(ink)
            setTypeface(typeface, Typeface.BOLD)
            setPadding(0, dp(8), 0, dp(6))
        })
        val e = EditText(this).apply {
            inputType = tipe
            setText(nilai)
            textSize = 13.5f
            setSingleLine(true)
            setTextColor(ink)
            setHintTextColor(muted)
            background = kotak(Color.WHITE, line, 10)
            setPadding(dp(12), dp(10), dp(12), dp(10))
            // Wajib paling akhir: setSingleLine() mereset transformationMethod.
            if (tipe == (InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD)) {
                transformationMethod = PasswordTransformationMethod.getInstance()
            }
        }
        parent.addView(e, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        return e
    }

    private fun tombol(teks: String, latar: Int, warnaTeks: Int, garis: Int?, aksi: () -> Unit): Button {
        val b = Button(this).apply {
            text = teks
            textSize = 13.5f
            isAllCaps = false
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(warnaTeks)
            background = kotak(latar, garis ?: latar, 10)
            setOnClickListener { aksi() }
        }
        val lp = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(46))
        lp.topMargin = dp(10)
        b.layoutParams = lp
        return b
    }

    private fun aksesNotifikasiAktif(): Boolean {
        val flat = Settings.Secure.getString(contentResolver, "enabled_notification_listeners") ?: return false
        val komponen = ComponentName(this, QrisNotificationService::class.java).flattenToString()
        return flat.contains(packageName) || flat.contains(komponen)
    }

    private fun perbaruiStatus() {
        val akses = aksesNotifikasiAktif()
        statusChip.text = if (akses) "AKTIF" else "BELUM AKTIF"
        statusChip.setTextColor(if (akses) ok else bad)
        statusChip.background = kotak(
            if (akses) Color.parseColor("#ECFDF3") else Color.parseColor("#FEF3F2"),
            if (akses) Color.parseColor("#A6F4C5") else Color.parseColor("#FDA29B"),
            999
        )
        statusDetail.text = if (akses)
            "Akses notifikasi aktif. Layanan " + (if (QrisNotificationService.isConnected) "terhubung." else "menunggu koneksi.")
        else
            "Akses notifikasi belum diberikan. Tekan tombol di bawah, lalu aktifkan NexShop Notifier."
    }

    private fun tambahLog(msg: String) {
        val waktu = java.text.SimpleDateFormat("HH:mm:ss", java.util.Locale.US).format(java.util.Date())
        val lama = logView.text.toString()
        val isi = if (lama == "Belum ada aktivitas.") "" else lama
        logView.text = "[$waktu] $msg\n$isi"
    }

    private fun kirimUji() {
        val server = inputServer.text.toString().trim().trimEnd('/')
        val source = inputSource.text.toString().trim()
        val secret = inputSecret.text.toString().trim()
        if (server.isBlank() || source.isBlank() || secret.isBlank()) {
            tambahLog("[uji] isi URL, source ID, dan secret dulu")
            return
        }
        val eventId = "uji-${System.currentTimeMillis()}"
        val payload = JSONObject().apply {
            put("package", "uji.nexshop")
            put("app_name", "Uji NexShop")
            put("title", "Pembayaran diterima")
            put("text", "Pembayaran diterima Rp 1.629 dari UJI NEXSHOP")
            put("posted_at", java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", java.util.Locale.US).format(java.util.Date()))
        }.toString()
        tambahLog("[uji] mengirim payload uji ke $server")
        Thread {
            try {
                val res = QrisApiClient.sendMutationWebhook(server, source, secret, eventId, payload)
                runOnUiThread { tambahLog("[uji] HTTP ${res.code}: ${res.body.take(180)}") }
            } catch (e: Exception) {
                runOnUiThread { tambahLog("[uji] gagal: ${e.message}") }
            }
        }.start()
    }
}
