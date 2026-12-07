package studio.mossyleaf.mossydew

import androidx.annotation.StringRes
import androidx.compose.ui.graphics.Color
import java.time.LocalDate
import org.json.JSONException
import org.json.JSONObject

data class Palette(
    val background: Color,
    val text: Color,
    val muted: Color,
    val accent: Color,
    val quadrants: Map<String, Color>,
)

data class TaskRow(
    val id: String,
    val title: String,
    val done: Boolean,
    val nested: Boolean,
    val locked: Boolean,
    val quadrant: String?,
    val dot: Color?,
)

data class NextTask(val id: String, val title: String, val parentTitle: String?, val reason: String, val dueOn: String?, val done: Boolean)

data class Reason(@StringRes val text: Int, val day: LocalDate? = null)

data class TodayList(val palette: Palette, val rows: List<TaskRow>, val date: String = "", val next: List<NextTask>? = null) {
    val left: Int get() = rows.count { !it.done }
    val doneToday: Int get() = rows.count { it.done }
}

fun todayList(json: String?, pending: Map<String, Boolean>): TodayList {
    val root = try {
        json?.let(::JSONObject)
    } catch (e: JSONException) {
        null
    }
    val palette = palette(root?.optJSONObject("theme"))
    val tasks = root?.optJSONArray("tasks")
    val rows = (0 until (tasks?.length() ?: 0)).mapNotNull { tasks?.optJSONObject(it) }.map { task ->
        val id = task.optString("id")
        val quadrant = task.opt("quadrant") as? String
        TaskRow(
            id = id,
            title = task.optString("title"),
            done = pending[id] ?: task.optBoolean("done"),
            nested = task.optBoolean("nested"),
            locked = task.optBoolean("locked"),
            quadrant = quadrant,
            dot = quadrant?.let { palette.quadrants[it] },
        )
    }
    val next = root?.optJSONArray("next")?.let { array ->
        (0 until array.length()).mapNotNull { array.optJSONObject(it) }.map { task ->
            val id = task.optString("id")
            NextTask(id, task.optString("title"), task.opt("parentTitle") as? String, task.optString("reason"), task.opt("dueOn") as? String, pending[id] ?: false)
        }
    }
    return TodayList(palette, rows, root?.optString("date").orEmpty(), next)
}

fun reason(code: String, dueOn: String?, today: String): Reason? = when (code) {
    "due" -> dueOn?.takeIf { it < today }?.let { Reason(R.string.reason_was_due, LocalDate.parse(it)) } ?: Reason(R.string.reason_due_today)
    "started" -> Reason(R.string.reason_started)
    "do_first" -> Reason(R.string.reason_do_first)
    "schedule" -> Reason(R.string.reason_schedule)
    "unsorted" -> Reason(R.string.reason_unsorted)
    "delegate" -> Reason(R.string.reason_delegate)
    "eliminate" -> Reason(R.string.reason_eliminate)
    else -> null
}

fun palette(theme: JSONObject?): Palette {
    val accent = color(theme?.optString("accent")) ?: Color(0xFF5B7F3A)
    return if (theme?.optBoolean("dark") == true) {
        Palette(
            background = color(theme.optString("background")) ?: Color(0xFF1D201B),
            text = Color(0xFFECEDE8),
            muted = Color(0xFFA3A59D),
            accent = accent,
            quadrants = mapOf("do_first" to Color(0xFFFB8274), "schedule" to accent, "delegate" to Color(0xFF5EADE2), "eliminate" to Color(0xFFF3AE58)),
        )
    } else {
        Palette(
            background = Color.White,
            text = Color(0xFF1D1E1B),
            muted = Color(0xFF6B6D66),
            accent = accent,
            quadrants = mapOf("do_first" to Color(0xFFA13029), "schedule" to accent, "delegate" to Color(0xFF0E6A9B), "eliminate" to Color(0xFFAA6A00)),
        )
    }
}

private fun color(hex: String?): Color? =
    hex?.removePrefix("#")?.takeIf { it.length == 6 }?.toLongOrNull(16)?.let { Color(0xFF000000 or it) }
