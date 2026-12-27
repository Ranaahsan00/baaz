package app.baaz.dm

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.net.wifi.WifiManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.text.format.Formatter
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import app.tauri.plugin.JSObject

/** Keeps the app awake while something downloads, and shows how far it is. */
class WorkService : Service() {
  companion object {
    private const val WORK = "work"
    private const val DONE = "done"
    private const val ID = 1
    private const val PAUSE = "app.baaz.dm.PAUSE"
    private var next = 10
    private var running: WorkService? = null
    private var latest: Notification? = null

    fun show(c: Context, title: String, speed: Long, percent: Int?, pause: String) {
      channels(c)
      latest = NotificationCompat.Builder(c, WORK)
        .setSmallIcon(R.drawable.ic_status)
        .setColor(0xFFFFB020.toInt())
        .setContentTitle(title)
        .setContentText("${Formatter.formatShortFileSize(c, speed)}/s" + if (percent != null) " · $percent%" else "")
        .setProgress(100, percent ?: 0, percent == null)
        .setContentIntent(open(c, Intent(c, MainActivity::class.java)))
        .addAction(0, pause, PendingIntent.getService(c, 1, Intent(c, WorkService::class.java).setAction(PAUSE), PendingIntent.FLAG_IMMUTABLE))
        .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
        .setCategory(NotificationCompat.CATEGORY_PROGRESS)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setSilent(true)
        .build()
      if (running != null) return post(c, ID, latest!!)
      try {
        ContextCompat.startForegroundService(c, Intent(c, WorkService::class.java))
      } catch (e: IllegalStateException) {
        // Android refuses while we are in the background, for example when a
        // timed queue starts. The download runs on for as long as we live.
        post(c, ID, latest!!)
      }
    }

    fun stop(c: Context) {
      latest = null
      running?.stopSelf()
      NotificationManagerCompat.from(c).cancel(ID)
    }

    fun announce(c: Context, title: String, text: String, target: Intent) {
      channels(c)
      val id = next++
      post(c, id, NotificationCompat.Builder(c, DONE)
        .setSmallIcon(R.drawable.ic_status)
        .setColor(0xFFFFB020.toInt())
        .setContentTitle(title)
        .setContentText(text)
        .setContentIntent(open(c, target, id))
        .setAutoCancel(true)
        .build())
    }

    private fun open(c: Context, intent: Intent, id: Int = 0) = PendingIntent.getActivity(
      c, id, intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    private fun post(c: Context, id: Int, n: Notification) {
      val allowed = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
        ContextCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
      if (allowed) NotificationManagerCompat.from(c).notify(id, n)
    }

    private fun channels(c: Context) {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
      val m = c.getSystemService(NotificationManager::class.java)
      m.createNotificationChannel(NotificationChannel(WORK, c.getString(R.string.channel_work), NotificationManager.IMPORTANCE_LOW))
      m.createNotificationChannel(NotificationChannel(DONE, c.getString(R.string.channel_done), NotificationManager.IMPORTANCE_DEFAULT))
    }
  }

  private var awake: PowerManager.WakeLock? = null
  private var wifi: WifiManager.WifiLock? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == PAUSE) DevicePlugin.tell?.invoke(JSObject().put("type", "pause"))
    // Android insists on this call, even if the work ended in the meantime.
    val n = latest ?: NotificationCompat.Builder(this, WORK).setSmallIcon(R.drawable.ic_status).setContentTitle("Baaz").build()
    val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC else 0
    ServiceCompat.startForeground(this, ID, n, type)
    if (latest == null) {
      stopSelf()
      return START_NOT_STICKY
    }
    if (running == null) {
      running = this
      awake = getSystemService(PowerManager::class.java)
        .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "baaz:downloads").apply { acquire(12 * 60 * 60 * 1000L) }
      @Suppress("DEPRECATION")
      wifi = (applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager)
        .createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "baaz:downloads").apply { acquire() }
    }
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    running = null
    awake?.takeIf { it.isHeld }?.release()
    wifi?.takeIf { it.isHeld }?.release()
    super.onDestroy()
  }
}
