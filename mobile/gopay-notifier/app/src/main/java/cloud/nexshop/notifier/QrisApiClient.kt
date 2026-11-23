package cloud.nexshop.notifier

import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

object QrisApiClient {

    data class HttpResult(val code: Int, val body: String)

    private fun sha256Hex(data: ByteArray): String =
        MessageDigest.getInstance("SHA-256").digest(data).joinToString("") { "%02x".format(it) }

    private fun hmacSha256Hex(secret: String, message: String): String {
        val mac = Mac.getInstance("HmacSHA256")
        mac.init(SecretKeySpec(secret.toByteArray(Charsets.UTF_8), "HmacSHA256"))
        return mac.doFinal(message.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }
    }

    /** Kanonik: timestamp + "\n" + event_id + "\n" + sha256(body) */
    fun signWebhookMutation(sourceSecret: String, eventId: String, bodyBytes: ByteArray): Pair<String, String> {
        val ts = (System.currentTimeMillis() / 1000L).toString()
        val bodyHash = sha256Hex(bodyBytes)
        val canonical = "$ts\n$eventId\n$bodyHash"
        return Pair(ts, "v1=" + hmacSha256Hex(sourceSecret, canonical))
    }

    fun sendMutationWebhook(
        baseUrl: String,
        sourceId: String,
        sourceSecret: String,
        eventId: String,
        jsonBody: String
    ): HttpResult {
        val root = baseUrl.trimEnd('/')
        val path = "/api/pay/mutation/$sourceId"
        val bodyBytes = jsonBody.toByteArray(Charsets.UTF_8)
        val (ts, sig) = signWebhookMutation(sourceSecret, eventId, bodyBytes)

        val conn = (URL("$root$path").openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 8000
            readTimeout = 12000
            doOutput = true
            setRequestProperty("Content-Type", "application/json; charset=utf-8")
            setRequestProperty("X-Qris-Timestamp", ts)
            setRequestProperty("X-Qris-Event-Id", eventId)
            setRequestProperty("X-Qris-Signature", sig)
        }
        conn.outputStream.use { it.write(bodyBytes); it.flush() }
        val code = conn.responseCode
        val stream = if (code in 200..299) conn.inputStream else conn.errorStream
        val body = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
        conn.disconnect()
        return HttpResult(code, body)
    }
}
