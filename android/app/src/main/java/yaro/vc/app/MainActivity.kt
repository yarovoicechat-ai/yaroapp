package yaro.vc.app

import android.app.PictureInPictureParams
import android.graphics.Color
import android.content.res.Configuration
import android.os.Build
import android.os.Bundle
import android.util.Rational
import android.view.WindowManager
import androidx.core.view.WindowCompat
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

class MainActivity : ReactActivity() {

  companion object {
    @JvmStatic var isCallActive: Boolean = false
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
    // Keep every React Navigation scene edge-to-edge, matching the launch and
    // authentication surfaces. Screen-level safe-area padding keeps controls
    // clear of system icons without Android reserving a second header strip.
    WindowCompat.setDecorFitsSystemWindows(window, false)
    window.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS)
    window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS)
    window.statusBarColor = Color.TRANSPARENT
    window.navigationBarColor = Color.WHITE
    WindowCompat.getInsetsController(window, window.decorView)
      .isAppearanceLightNavigationBars = true
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      window.isStatusBarContrastEnforced = false
      window.isNavigationBarContrastEnforced = true
    }
    window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
  }

  override fun onResume() {
    super.onResume()
    ResumableSVGAImageView.ensureDurationScale()
    window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
  }

  override fun onNewIntent(intent: android.content.Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    if (intent.getStringExtra("navigate_to") == "OnGoing") {
      try {
        val reactContext = reactInstanceManager.currentReactContext
        if (reactContext != null && reactContext.hasActiveReactInstance()) {
          val map: com.facebook.react.bridge.WritableMap = com.facebook.react.bridge.Arguments.createMap()
          map.putBoolean("value", true)
          reactContext.getJSModule(com.facebook.react.modules.core.DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit("onFloatingCallOpened", map)
        }
      } catch (e: Exception) {
        e.printStackTrace()
      }
    }
  }

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "MithiChat"

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)

  fun enterCallPictureInPicture() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && isCallActive && !isInPictureInPictureMode &&
      packageManager.hasSystemFeature(android.content.pm.PackageManager.FEATURE_PICTURE_IN_PICTURE)) {
      try {
        val params = PictureInPictureParams.Builder()
          .setAspectRatio(Rational(9, 16))
          .build()
        enterPictureInPictureMode(params)
      } catch (error: RuntimeException) {
        android.util.Log.w("CallPip", "Unable to enter picture-in-picture", error)
      }
    }
  }

  override fun onUserLeaveHint() {
    if (isCallActive) enterCallPictureInPicture()
    super.onUserLeaveHint()
  }

  override fun onPictureInPictureModeChanged(inPictureInPicture: Boolean, newConfig: Configuration) {
    super.onPictureInPictureModeChanged(inPictureInPicture, newConfig)
    try {
      val reactContext = reactInstanceManager.currentReactContext
      if (reactContext != null && reactContext.hasActiveReactInstance()) {
        val event = com.facebook.react.bridge.Arguments.createMap()
        event.putBoolean("isInPictureInPictureMode", inPictureInPicture)
        reactContext.getJSModule(com.facebook.react.modules.core.DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
          .emit("onCallPictureInPictureChanged", event)
      }
    } catch (error: RuntimeException) {
      android.util.Log.w("CallPip", "Unable to update picture-in-picture UI", error)
    }
  }
}
