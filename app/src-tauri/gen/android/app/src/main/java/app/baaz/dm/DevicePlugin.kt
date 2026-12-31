package app.baaz.dm

import android.Manifest
import android.app.Activity
import android.app.DownloadManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.DocumentsContract
import android.webkit.MimeTypeMap
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.WindowCompat
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Channel
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSArray
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import com.yausername.ffmpeg.FFmpeg
import com.yausername.youtubedl_android.YoutubeDL
import java.io.File
import java.util.concurrent.Executors

@InvokeArg
class ListenArgs {
  lateinit var channel: Channel
}

@InvokeArg
class FileArgs {
  lateinit var path: String
  var mime: String? = null
}

@InvokeArg
class TextArgs {
  var url: String? = null
  var folder: String? = null
  var theme: String? = null
}

private fun sharedUri(c: Context, path: String): Uri =
  FileProvider.getUriForFile(c, "${c.packageName}.fileprovider", File(path))

private fun typeOf(path: String, known: String?): String =
  MimeTypeMap.getSingleton().getMimeTypeFromExtension(File(path).extension.lowercase())
    ?: known?.substringBefore(';') ?: "*/*"

/** Opens a file with whichever app the phone uses for its kind. */
fun viewing(c: Context, path: String, mime: String?): Intent = Intent(Intent.ACTION_VIEW)
  .setDataAndType(sharedUri(c, path), typeOf(path, mime))
  .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)

/** What only Android itself can do for us; called from src/mobile.rs. */
@TauriPlugin
class DevicePlugin(private var activity: Activity) : Plugin(activity) {
  companion object {
    private const val SEEN = "app.baaz.dm.SEEN"

    /** Set while the app runs, so the notification's button reaches it. */
    var tell: ((JSObject) -> Unit)? = null

    /** Tauri makes one, and keeps it for as long as the app runs. */
    var current: DevicePlugin? = null
  }

  private val app = activity.applicationContext
  private val worker = Executors.newSingleThreadExecutor()
  private var theme: String? = null
  private var asked = false
  var visible = true
    private set

  init {
    current = this
    Background.start(app)
  }

  override fun onResume(activity: AppCompatActivity) {
    visible = true
    // After it was swiped away the app comes back with a new window.
    if (this.activity !== activity) {
      this.activity = activity
      paintBars()
      share(activity.intent)
    }
  }

  override fun onPause(activity: AppCompatActivity) {
    visible = false
  }

  override fun onNewIntent(intent: Intent) = share(intent)

  /** The phone has changed to its dark or light look. */
  override fun onConfigurationChanged(newConfig: Configuration) = paintBars()

  // ---------------------------------------------------------------- starting

  @Command
  fun places(invoke: Invoke) {
    // Up to Android 10 the Downloads folder needs the user's permission.
    if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.Q) ask(Manifest.permission.WRITE_EXTERNAL_STORAGE)
    val downloads = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
    invoke.resolve(JSObject().put("downloads", File(downloads, "Baaz").path))
  }

  @Command
  fun listen(invoke: Invoke) {
    val channel = invoke.parseArgs(ListenArgs::class.java).channel
    tell = { channel.send(it) }
    invoke.resolve()
    share(activity.intent)
  }

  /** Unpacks Python, FFmpeg and yt-dlp, and says how to run them. */
  @Command
  fun prepareTools(invoke: Invoke) {
    worker.execute {
      try {
        val programs = app.applicationInfo.nativeLibraryDir
        val base = File(app.noBackupFilesDir, "youtubedl-android")
        clearDamaged(base)
        YoutubeDL.getInstance().init(app)
        FFmpeg.getInstance().init(app)
        val python = "$base/packages/python/usr"
        val env = mutableMapOf(
          "LD_LIBRARY_PATH" to "$python/lib:$base/packages/ffmpeg/usr/lib",
          "SSL_CERT_FILE" to "$python/etc/tls/cert.pem",
          "PATH" to "${System.getenv("PATH")}:$programs",
          "PYTHONHOME" to python,
          "HOME" to python,
          "TMPDIR" to app.cacheDir.path,
        )
        Scripts.open(app)?.let { env["BAAZ_SCRIPTS"] = it }
        invoke.resolve(
          JSObject()
            .put("ytdlp", JSArray(listOf("$programs/libpython.so", "$base/yt-dlp/yt-dlp")))
            .put("ffmpeg", "$programs/libffmpeg.so")
            .put("js", "quickjs:$programs/libqjs.so")
            .put("env", JSArray(env.map { (k, v) -> JSArray(listOf(k, v)) })),
        )
      } catch (e: Throwable) {
        invoke.reject(e.message ?: e.toString())
      }
    }
  }

  /** A phone that switches off while the tools are unpacked, or shortly after,
   *  can leave empty files behind. Then everything is unpacked again. */
  private fun clearDamaged(base: File) {
    val damaged = base.walkTopDown().any { it.isFile && it.length() == 0L && (".so" in it.name || it.name == "yt-dlp") }
    if (!damaged) return
    base.deleteRecursively()
    app.getSharedPreferences("youtubedl-android", Context.MODE_PRIVATE).edit().clear().commit()
  }

  // ------------------------------------------------------------ other people

  /** A link sent to us with the Share button of another app. */
  private fun share(intent: Intent?) {
    if (intent?.action != Intent.ACTION_SEND || intent.hasExtra(SEEN)) return
    // Coming back from the list of recent apps repeats the old intent.
    if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
    val text = intent.getStringExtra(Intent.EXTRA_TEXT) ?: return
    intent.putExtra(SEEN, true)
    tell?.invoke(JSObject().put("type", "share").put("text", text))
  }

  private fun open(invoke: Invoke, intent: Intent) {
    try {
      activity.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      invoke.resolve()
    } catch (e: ActivityNotFoundException) {
      invoke.reject("No app on this phone can open it")
    }
  }

  @Command
  fun openFile(invoke: Invoke) {
    val f = invoke.parseArgs(FileArgs::class.java)
    open(invoke, viewing(app, f.path, f.mime))
  }

  @Command
  fun shareFile(invoke: Invoke) {
    val f = invoke.parseArgs(FileArgs::class.java)
    val send = Intent(Intent.ACTION_SEND)
      .setType(typeOf(f.path, f.mime))
      .putExtra(Intent.EXTRA_STREAM, sharedUri(app, f.path))
      .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    open(invoke, Intent.createChooser(send, null))
  }

  @Command
  fun openDownloads(invoke: Invoke) {
    val folder = invoke.parseArgs(TextArgs::class.java).folder.orEmpty()
    val inside = folder.removePrefix(Environment.getExternalStorageDirectory().path + "/")
    val files = Intent(Intent.ACTION_VIEW).setDataAndType(
      DocumentsContract.buildDocumentUri("com.android.externalstorage.documents", "primary:$inside"),
      DocumentsContract.Document.MIME_TYPE_DIR,
    ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    try {
      activity.startActivity(files)
      invoke.resolve()
    } catch (e: Exception) {
      open(invoke, Intent(DownloadManager.ACTION_VIEW_DOWNLOADS))
    }
  }

  @Command
  fun openUrl(invoke: Invoke) {
    val url = invoke.parseArgs(TextArgs::class.java).url
    open(invoke, Intent(Intent.ACTION_VIEW, Uri.parse(url)))
  }

  // -------------------------------------------------------------- the window

  /** Once, when the first download starts and it is clear what for. */
  fun askToNotify() {
    if (asked || !visible || Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
    asked = true
    ask(Manifest.permission.POST_NOTIFICATIONS)
  }

  @Command
  fun leave(invoke: Invoke) {
    activity.moveTaskToBack(true)
    invoke.resolve()
  }

  @Command
  fun bars(invoke: Invoke) {
    theme = invoke.parseArgs(TextArgs::class.java).theme
    paintBars()
    invoke.resolve()
  }

  private fun paintBars() {
    val dark = when (theme) {
      "dark" -> true
      "light" -> false
      else -> app.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
    }
    val window = activity.window
    @Suppress("DEPRECATION")
    window.navigationBarColor = Color.parseColor(if (dark) "#121821" else "#F1F5FA")
    @Suppress("DEPRECATION")
    window.statusBarColor = Color.parseColor(if (dark) "#0E1A2C" else "#D9E5F6")
    WindowCompat.getInsetsController(window, window.decorView).apply {
      isAppearanceLightNavigationBars = !dark
      isAppearanceLightStatusBars = !dark
    }
  }

  private fun ask(permission: String) {
    if (ContextCompat.checkSelfPermission(app, permission) != PackageManager.PERMISSION_GRANTED) {
      ActivityCompat.requestPermissions(activity, arrayOf(permission), 1)
    }
  }
}
