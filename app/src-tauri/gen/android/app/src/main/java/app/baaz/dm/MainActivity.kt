package app.baaz.dm

import android.os.Bundle
import android.view.ViewGroup
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import app.tauri.plugin.JSObject

class MainActivity : TauriActivity() {
  private var page: WebView? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    // The screens know what "back" means at the moment; see back() in store.ts.
    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        DevicePlugin.tell?.invoke(JSObject().put("type", "back")) ?: moveTaskToBack(true)
      }
    })
  }

  override fun onWebViewCreate(webView: WebView) {
    page = webView
  }

  override fun onDestroy() {
    super.onDestroy()
    // While a download runs the app lives on without a window. Nobody would
    // ever see this page again, and it would only take up memory.
    if (isChangingConfigurations) return
    page?.let {
      (it.parent as? ViewGroup)?.removeView(it)
      it.destroy()
    }
    page = null
  }
}
