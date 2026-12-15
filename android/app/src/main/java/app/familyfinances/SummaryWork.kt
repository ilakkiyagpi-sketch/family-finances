package app.familyfinances

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.TimeUnit

/**
 * Asks the sheet for this month's totals (the "summary" request of the sheet script)
 * and redraws the summary widget. Runs every 30 minutes, when the app saves or sees a
 * change, and when the widget's refresh button is tapped.
 */
class SummaryWork(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {

    companion object {
        private val net = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

        fun schedule(c: Context) {
            val req = PeriodicWorkRequestBuilder<SummaryWork>(30, TimeUnit.MINUTES).setConstraints(net).build()
            WorkManager.getInstance(c).enqueueUniquePeriodicWork("summary-periodic", ExistingPeriodicWorkPolicy.KEEP, req)
        }

        fun now(c: Context) {
            val req = OneTimeWorkRequestBuilder<SummaryWork>().setConstraints(net).build()
            WorkManager.getInstance(c).enqueueUniqueWork("summary-now", ExistingWorkPolicy.REPLACE, req)
        }
    }

    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val c = applicationContext
        if (!Store.connected(c)) { SummaryWidget.redrawAll(c); return@withContext Result.success() }
        val cred = Store.key(c)
        try {
            val req = JSONObject().put("action", "summary").put("device", "home-screen widget")
            if (cred.startsWith("s:")) req.put("session", cred.substring(2)) else req.put("key", cred)
            val j = JSONObject(post(Store.url(c), req.toString()))
            if (!j.optBoolean("ok")) {
                if (j.optBoolean("signin")) { Store.setConnection(c, "", ""); Store.clearSummary(c); SummaryWidget.redrawAll(c); return@withContext Result.success() }
                throw IllegalStateException(j.optString("error", "refused"))
            }
            Store.save(c, Store.Summary(j.optString("month"), j.optLong("income"), j.optLong("expend"), j.optLong("saved"), j.optLong("left"), System.currentTimeMillis()))
            SummaryWidget.redrawAll(c)
            Result.success()
        } catch (e: Exception) {
            Store.setFailed(c, true)
            SummaryWidget.redrawAll(c)
            if (runAttemptCount < 2) Result.retry() else Result.success()
        }
    }

    /** Apps Script answers a POST with a redirect to the result, which is then read with GET. */
    private fun post(url: String, body: String): String {
        var conn = URL(url).openConnection() as HttpURLConnection
        conn.instanceFollowRedirects = false
        conn.connectTimeout = 20000; conn.readTimeout = 30000
        conn.requestMethod = "POST"; conn.doOutput = true
        conn.setRequestProperty("Content-Type", "text/plain;charset=utf-8")
        conn.outputStream.use { it.write(body.toByteArray()) }
        var hops = 0
        while (conn.responseCode in 300..399 && hops++ < 5) {
            val next = conn.getHeaderField("Location") ?: break
            conn.disconnect()
            conn = URL(next).openConnection() as HttpURLConnection
            conn.instanceFollowRedirects = false
            conn.connectTimeout = 20000; conn.readTimeout = 30000
        }
        if (conn.responseCode !in 200..299) throw IllegalStateException("HTTP " + conn.responseCode)
        return conn.inputStream.bufferedReader().use { it.readText() }
    }
}
