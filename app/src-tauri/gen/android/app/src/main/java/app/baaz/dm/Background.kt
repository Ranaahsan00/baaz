package app.baaz.dm

import android.content.Context
import android.content.Intent
import android.media.MediaScannerConnection
import android.os.Handler
import android.os.Looper
import android.util.Log
import org.json.JSONObject

/**
 * How the downloads reach the phone; the other end is `tell` in src/mobile.rs.
 * Tauri's own way to a plugin ends with the window, but a download goes on
 * after the app was swiped away, and its notification has to keep up.
 */
object Background {
  private lateinit var app: Context
  private val main = Handler(Looper.getMainLooper())

  fun start(c: Context) {
    app = c.applicationContext
    attach()
  }

  /** Hands this object to Rust. */
  private external fun attach()

  /** Called by Rust, from any thread. */
  @Suppress("unused")
  fun tell(message: String) {
    main.post {
      try {
        val m = JSONObject(message)
        when (m.getString("type")) {
          "work" -> {
            DevicePlugin.current?.askToNotify()
            WorkService.show(app, m.getString("title"), m.getLong("speed"), if (m.isNull("percent")) null else m.getInt("percent"), m.getString("pause"))
          }
          "rest" -> WorkService.stop(app)
          "finished" -> finished(m)
        }
      } catch (e: Exception) {
        Log.w("Baaz", "background: $message", e)
      }
    }
  }

  private fun finished(m: JSONObject) {
    val path = if (m.isNull("path")) null else m.getString("path")
    // Lets the gallery and the music player find it.
    if (path != null) MediaScannerConnection.scanFile(app, arrayOf(path), null, null)
    if (!m.getBoolean("notify") || DevicePlugin.current?.visible == true) return
    val mime = if (m.isNull("mime")) null else m.getString("mime")
    val target = if (path != null) viewing(app, path, mime) else Intent(app, MainActivity::class.java)
    WorkService.announce(app, m.getString("title"), m.getString("text"), target)
  }
}
