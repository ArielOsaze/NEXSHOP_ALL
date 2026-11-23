package cloud.nexshop.notifier

import android.content.ComponentName
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.os.Bundle
import android.provider.Settings
import android.text.InputType
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.app.Activity
import org.json.JSONObject

class MainActivity : Activity() {

    private lateinit var status: TextView
    private lateinit var logView: TextView
    private lateinit var inputServer: EditText
    private lateinit var inputSource: EditText
    private lateinit var inputSecret: EditText
    private lateinit var inputPackages: EditText

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        QrisNotificationService.onLog = { msg ->
            runOnUiThread { tambahLog(msg) }
        }

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(48, 48, 48, 48)
        }

        root.addView(TextView(this).apply {
            text = "NexShop Notifier"
            textSize = 24f
            setTypeface(typeface, Typeface.BOLD)
        })

        root.addView(TextView(this).apply {
            text = "Membaca notifikasi pembayaran merchant (GoPay/DANA/bank) lalu mengirimkannya ke NexShop untuk mencocokkan pesanan."
            textSize = 13f
            setTextColor(Color.parseColor("#4A5A63"))
            setPadding(0, 12, 0, 24)
        })

        status = TextView(this).apply {
            textSize = 13f
            setPadding(0, 0, 0, 20)
        }
        root.addView(status)

        inputServer = tambahField(root, "URL server", AppPrefs.getServerUrl(this), InputType.TYPE_TEXT_VARIATION_URI)
        inputSource = tambahField(root, "Source ID", AppPrefs.getSourceId(this), InputType.TYPE_CLASS_TEXT)
        inputSecret = tambahField(root, "Source secret", AppPrefs.getSourceSecret(this), InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD)
        inputPackages = tambahField(root, "Package merchant (pisah koma)", AppPrefs.getPackages(this), InputType.TYPE_CLASS_TEXT)

        root.addView(Button(this).apply {
            text = "Simpan"
            setOnClickListener {
                AppPrefs.setServerUrl(this@MainActivity, inputServer.text.toString())
                AppPrefs.setSourceId(this@MainActivity, inputSource.text.toString())
                AppPrefs.setSourceSecret(this@MainActivity, inputSecret.text.toString())
                AppPrefs.setPackages(this@MainActivity, inputPackages.text.toString())
                tambahLog("[app] konfigurasi disimpan")
                perbaruiStatus()
            }
        })

        root.addView(Button(this).apply {
            text = "Buka akses notifikasi"
            setOnClickListener {
                startActivity(Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS"))
            }
        })

        root.addView(Button(this).apply {
            text = "Kirim notifikasi uji"
            setOnClickListener { kirimUji() }
        })

        root.addView(TextView(this).apply {
            text = "Log"
            textSize = 13f
            setTypeface(typeface, Typeface.BOLD)
            setPadding(0, 32, 0, 8)
        })

        logView = TextView(this).apply {
            textSize = 12f
            setTextColor(Color.parseColor("#2E4045"))
            setTextIsSelectable(true)
        }
        root.addView(logView, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)

        setContentView(ScrollView(this).apply { addView(root) })
        perbaruiStatus()
    }

    override fun onResume() {
        super.onResume()
        perbaruiStatus()
    }

    private fun tambahField(parent: LinearLayout, label: String, nilai: String, tipe: Int): EditText {
        parent.addView(TextView(this).apply {
            text = label
            textSize = 13f
            setTypeface(typeface, Typeface.BOLD)
            setPadding(0, 16, 0, 6)
        })
        val e = EditText(this).apply {
            setText(nilai)
            inputType = tipe
            textSize = 14f
            setSingleLine(true)
        }
        parent.addView(e)
        return e
    }

    private fun aksesNotifikasiAktif(): Boolean {
        val flat = Settings.Secure.getString(contentResolver, "enabled_notification_listeners") ?: return false
        val komponen = ComponentName(this, QrisNotificationService::class.java).flattenToString()
        return flat.contains(componentName?.packageName ?: packageName) || flat.contains(komponen)
    }

    private fun perbaruiStatus() {
        val akses = if (aksesNotifikasiAktif()) "AKTIF" else "BELUM AKTIF"
        val service = if (QrisNotificationService.isConnected) "terhubung" else "menunggu"
        status.text = "Akses notifikasi: $akses · Layanan: $service"
        status.setTextColor(if (aksesNotifikasiAktif()) Color.parseColor("#0F7B4F") else Color.parseColor("#B42318"))
    }

    private fun tambahLog(msg: String) {
        val waktu = java.text.SimpleDateFormat("HH:mm:ss", java.util.Locale.US).format(java.util.Date())
        logView.text = "[$waktu] $msg\n${logView.text}"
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
                runOnUiThread { tambahLog("[uji] HTTP ${res.code}: ${res.body.take(200)}") }
            } catch (e: Exception) {
                runOnUiThread { tambahLog("[uji] gagal: ${e.message}") }
            }
        }.start()
    }
}
