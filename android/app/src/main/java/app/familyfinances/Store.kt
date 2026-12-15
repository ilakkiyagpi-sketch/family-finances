package app.familyfinances

import android.content.Context

/** What the widget shows, kept on the phone between updates. Private to this app. */
object Store {
    private fun p(c: Context) = c.getSharedPreferences("ff", Context.MODE_PRIVATE)

    fun setConnection(c: Context, url: String, key: String) {
        p(c).edit().putString("url", url.trim()).putString("key", key.trim()).apply()
    }
    fun url(c: Context) = p(c).getString("url", "") ?: ""
    fun key(c: Context) = p(c).getString("key", "") ?: ""
    fun connected(c: Context) = url(c).startsWith("https://") && key(c).isNotBlank()

    data class Summary(val month: String, val income: Long, val expend: Long, val saved: Long, val left: Long, val at: Long)

    fun save(c: Context, s: Summary) {
        p(c).edit().putString("month", s.month).putLong("income", s.income).putLong("expend", s.expend)
            .putLong("saved", s.saved).putLong("left", s.left).putLong("at", s.at).putBoolean("failed", false).apply()
    }
    fun summary(c: Context): Summary? {
        val q = p(c)
        if (!q.contains("at")) return null
        return Summary(q.getString("month", "") ?: "", q.getLong("income", 0), q.getLong("expend", 0), q.getLong("saved", 0), q.getLong("left", 0), q.getLong("at", 0))
    }
    fun clearSummary(c: Context) { p(c).edit().remove("at").apply() }
    fun setFailed(c: Context, failed: Boolean) { p(c).edit().putBoolean("failed", failed).apply() }
    fun failed(c: Context) = p(c).getBoolean("failed", false)
}
