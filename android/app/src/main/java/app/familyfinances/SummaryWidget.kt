package app.familyfinances

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.view.View
import android.widget.RemoteViews
import java.text.NumberFormat
import java.util.Locale

/** Home-screen widget: this month's income, expenditure and what is left in hand. */
class SummaryWidget : AppWidgetProvider() {

    companion object {
        const val ACTION_REFRESH = "app.familyfinances.REFRESH"

        private val inr: NumberFormat = NumberFormat.getCurrencyInstance(Locale("en", "IN")).apply { maximumFractionDigits = 0 }

        /** ₹1,27,000 up to a crore; bigger values as ₹1.2Cr so they stay readable. */
        fun money(v: Long): String {
            val a = Math.abs(v)
            val s = if (a >= 10_000_000) "₹" + String.format(Locale.ENGLISH, "%.1fCr", a / 1e7) else inr.format(a)
            return if (v < 0) "−$s" else s
        }

        fun redrawAll(c: Context) {
            val m = AppWidgetManager.getInstance(c)
            val ids = m.getAppWidgetIds(ComponentName(c, SummaryWidget::class.java))
            if (ids.isNotEmpty()) m.updateAppWidget(ids, views(c))
        }

        private fun views(c: Context): RemoteViews {
            val v = RemoteViews(c.packageName, R.layout.widget_summary)
            val open = PendingIntent.getActivity(c, 1, Intent(c, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            val refresh = PendingIntent.getBroadcast(c, 2, Intent(c, SummaryWidget::class.java).setAction(ACTION_REFRESH), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            val add = PendingIntent.getActivity(c, 3, Intent(c, MainActivity::class.java).setAction(MainActivity.ACTION_ADD).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            v.setOnClickPendingIntent(R.id.root, open)
            v.setOnClickPendingIntent(R.id.refresh, refresh)
            v.setOnClickPendingIntent(R.id.add, add)

            val s = Store.summary(c)
            if (!Store.connected(c) || s == null) {
                v.setTextViewText(R.id.month, c.getString(R.string.app_name))
                v.setTextViewText(R.id.leftValue, "—")
                v.setTextViewText(R.id.incomeValue, "—")
                v.setTextViewText(R.id.spentValue, "—")
                v.setTextViewText(R.id.note, c.getString(if (Store.connected(c)) R.string.loading else R.string.open_to_connect))
                v.setViewVisibility(R.id.note, View.VISIBLE)
                return v
            }
            v.setTextViewText(R.id.month, s.month.ifBlank { c.getString(R.string.this_month) })
            v.setTextViewText(R.id.leftValue, money(s.left))
            v.setTextColor(R.id.leftValue, c.getColor(if (s.left < 0) R.color.bad else R.color.ok))
            v.setTextViewText(R.id.leftLabel, c.getString(if (s.left < 0) R.string.over_by else R.string.left_in_hand))
            v.setTextViewText(R.id.incomeValue, money(s.income))
            v.setTextViewText(R.id.spentValue, money(s.expend))
            v.setTextViewText(R.id.savedValue, money(s.saved))
            val old = System.currentTimeMillis() - s.at > 2 * 60 * 60 * 1000L
            if (Store.failed(c) || old) {
                val t = android.text.format.DateFormat.getTimeFormat(c).format(java.util.Date(s.at))
                v.setTextViewText(R.id.note, c.getString(R.string.as_of, t))
                v.setViewVisibility(R.id.note, View.VISIBLE)
            } else v.setViewVisibility(R.id.note, View.GONE)
            return v
        }
    }

    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) {
        m.updateAppWidget(ids, views(c))
        SummaryWork.schedule(c)
        SummaryWork.now(c)
    }

    override fun onReceive(c: Context, intent: Intent) {
        super.onReceive(c, intent)
        if (intent.action == ACTION_REFRESH) SummaryWork.now(c)
    }
}
