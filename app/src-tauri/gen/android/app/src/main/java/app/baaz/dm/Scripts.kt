package app.baaz.dm

import android.content.Context
import android.net.LocalServerSocket
import android.net.LocalSocket
import android.os.Build
import android.os.Process
import android.util.Log
import androidx.javascriptengine.JavaScriptSandbox
import java.util.UUID
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

/**
 * Some websites hide the address of a video behind a puzzle in the code of their
 * player. The phone's own script engine, the one of its browser, solves it in a
 * tenth of the time that the QuickJS inside the app needs. The code runs in a
 * process of its own that has no network, no files and nothing of the app.
 *
 * yt-dlp is another program, so it brings the code through a socket; the other
 * end is crates/engine/src/plugin.py. No answer means: use QuickJS.
 */
object Scripts {
  // The script prints its answer, as it would for Node or Deno. structuredClone
  // belongs to browsers, not to their script engine.
  private const val BEFORE = "(() => { const lines = []; const console = { log: (x) => lines.push(x) };" +
    "globalThis.structuredClone ??= (x) => JSON.parse(JSON.stringify(x));"
  private const val AFTER = ";return lines.join('\\n'); })()"

  private var name: String? = null

  /** Where yt-dlp can knock, or null on phones without such an engine. */
  @Synchronized
  fun open(app: Context): String? {
    if (name != null || Build.VERSION.SDK_INT < Build.VERSION_CODES.O || !JavaScriptSandbox.isSupported()) return name
    val address = "app.baaz.dm.scripts.${UUID.randomUUID()}"
    val door = LocalServerSocket(address)
    thread(name = "scripts", isDaemon = true) {
      // One after the other: each needs a lot of memory.
      while (true) {
        try {
          door.accept().use { answer(app, it) }
        } catch (e: Throwable) {
          // The message quotes the script, which is megabytes long.
          Log.w("Baaz", "script: ${e.toString().take(200)}")
        }
      }
    }
    name = address
    return address
  }

  private fun answer(app: Context, caller: LocalSocket) {
    // Other apps can knock too, but only ours is let in.
    if (caller.peerCredentials.uid != Process.myUid()) return
    val script = caller.inputStream.readBytes().decodeToString()
    val result = run(app, script)
    caller.outputStream.write(result.encodeToByteArray())
  }

  private fun run(app: Context, script: String): String =
    JavaScriptSandbox.createConnectedInstanceAsync(app).get(15, TimeUnit.SECONDS).use { box ->
      box.createIsolate().use { isolate ->
        isolate.evaluateJavaScriptAsync("$BEFORE\n$script\n$AFTER").get(80, TimeUnit.SECONDS)
      }
    }
}
