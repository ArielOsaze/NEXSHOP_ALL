package cloud.nexshop.notifier

import android.content.Context

object AppPrefs {
    private const val PREFS = "nexshop_notifier_prefs"

    private fun p(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun getServerUrl(ctx: Context): String = p(ctx).getString("server_url", "https://nexshop.cloud") ?: ""
    fun setServerUrl(ctx: Context, v: String) = p(ctx).edit().putString("server_url", v.trim()).apply()

    fun getSourceId(ctx: Context): String = p(ctx).getString("source_id", "gopay") ?: ""
    fun setSourceId(ctx: Context, v: String) = p(ctx).edit().putString("source_id", v.trim()).apply()

    fun getSourceSecret(ctx: Context): String = p(ctx).getString("source_secret", "") ?: ""
    fun setSourceSecret(ctx: Context, v: String) = p(ctx).edit().putString("source_secret", v.trim()).apply()

    /** Daftar package yang dipantau, dipisah koma. Kosong = semua aplikasi. */
    fun getPackages(ctx: Context): String = p(ctx).getString(
        "packages",
        "com.gojek.gopaymerchant,com.gojek.merchant,id.dana.merchant,com.bca.merchant"
    ) ?: ""
    fun setPackages(ctx: Context, v: String) = p(ctx).edit().putString("packages", v.trim()).apply()

    fun daftarPackage(ctx: Context): List<String> =
        getPackages(ctx).split(",").map { it.trim() }.filter { it.isNotEmpty() }
}
