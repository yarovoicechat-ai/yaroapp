package yaro.vc.app

import android.content.Context
import android.view.View
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp
import com.facebook.react.uimanager.events.RCTEventEmitter
import com.opensource.svgaplayer.SVGACallback
import com.opensource.svgaplayer.SVGADrawable
import com.opensource.svgaplayer.SVGAImageView
import com.opensource.svgaplayer.SVGAParser
import com.opensource.svgaplayer.SVGAVideoEntity
import java.net.URL
import java.util.WeakHashMap

class ResumableSVGAImageView(context: Context) : SVGAImageView(context) {
  var lastVideoItem: SVGAVideoEntity? = null
  var isAutoPlaying: Boolean = true
  var savedCallback: SVGACallback? = null
  var desiredScaleType: android.widget.ImageView.ScaleType = android.widget.ImageView.ScaleType.FIT_CENTER
  private var resumeScheduled: Boolean = false

  fun applyDesiredScaleType() {
    val currentDrawable = drawable as? SVGADrawable
    val needsScaleUpdate = scaleType != desiredScaleType || (currentDrawable != null && currentDrawable.scaleType != desiredScaleType)
    if (!needsScaleUpdate) return
    scaleType = desiredScaleType
    currentDrawable?.scaleType = desiredScaleType
    invalidate()
  }

  companion object {
    @Volatile
    private var durationScaleChecked = false

    private val durationScaleMethod by lazy {
      try {
        android.animation.ValueAnimator::class.java.getDeclaredMethod(
          "setDurationScale",
          Float::class.javaPrimitiveType
        ).apply { isAccessible = true }
      } catch (_: Exception) {
        null
      }
    }

    fun ensureDurationScale() {
      if (durationScaleChecked) return
      durationScaleChecked = true
      try {
        durationScaleMethod?.invoke(null, 1.0f)
      } catch (_: Exception) {}
    }
  }

  fun resumeIfNeeded() {
    if (!isAutoPlaying || !isAttachedToWindow || visibility != View.VISIBLE) return
    if (drawable != null && isAnimating && callback != null) {
      applyDesiredScaleType()
      return
    }
    if (resumeScheduled) return
    resumeScheduled = true
    post {
      resumeScheduled = false
      if (!isAutoPlaying || !isAttachedToWindow || visibility != View.VISIBLE) return@post
      ensureDurationScale()
      val item = lastVideoItem
      if (callback == null && savedCallback != null) {
        callback = savedCallback
      }
      if (item != null) {
        if (drawable == null) {
          setVideoItem(item)
        }
        applyDesiredScaleType()
        if (!isAnimating) {
          startAnimation()
        }
      } else if (drawable != null) {
        applyDesiredScaleType()
        if (!isAnimating) {
          startAnimation()
        }
      }
    }
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    resumeIfNeeded()
  }

  override fun onDetachedFromWindow() {
    resumeScheduled = false
    if (isAnimating) {
      stopAnimation(false)
    }
    super.onDetachedFromWindow()
  }

  override fun dispatchTouchEvent(ev: android.view.MotionEvent?): Boolean = false

  override fun onTouchEvent(event: android.view.MotionEvent?): Boolean = false

  override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
    super.onSizeChanged(w, h, oldw, oldh)
    if (w > 0 && h > 0 && (!isAnimating || drawable == null)) {
      resumeIfNeeded()
    }
  }

  override fun onWindowFocusChanged(hasWindowFocus: Boolean) {
    super.onWindowFocusChanged(hasWindowFocus)
    if (hasWindowFocus) {
      resumeIfNeeded()
    }
  }

  override fun onVisibilityChanged(changedView: View, visibility: Int) {
    super.onVisibilityChanged(changedView, visibility)
    if (visibility == View.VISIBLE) {
      resumeIfNeeded()
    }
  }
}

class SvgaPlayerViewManager : SimpleViewManager<SVGAImageView>() {
  private val sources = WeakHashMap<SVGAImageView, String>()
  private val loadingSources = WeakHashMap<SVGAImageView, String>()
  private val mainHandler = android.os.Handler(android.os.Looper.getMainLooper())
  private val decodeExecutor = java.util.concurrent.Executors.newFixedThreadPool(2)

  private fun emit(view: SVGAImageView, event: String) {
    var ctx: Context? = view.context
    while (ctx is android.content.ContextWrapper) {
      if (ctx is ThemedReactContext) break
      ctx = ctx.baseContext
    }
    val reactContext = ctx as? ThemedReactContext ?: return
    try {
      reactContext.getJSModule(RCTEventEmitter::class.java)
        ?.receiveEvent(view.id, event, Arguments.createMap())
    } catch (e: Exception) {
      android.util.Log.w("SvgaPlayerViewManager", "Failed to emit $event: ${e.message}")
    }
  }

  override fun getExportedCustomDirectEventTypeConstants(): MutableMap<String, Any> =
    mutableMapOf(
      "topPlaybackFinished" to mapOf("registrationName" to "onPlaybackFinished"),
      "topPlaybackReady" to mapOf("registrationName" to "onPlaybackReady"),
      "topPlaybackError" to mapOf("registrationName" to "onPlaybackError")
    )

  override fun getName(): String = "SvgaPlayerView"

  override fun createViewInstance(reactContext: ThemedReactContext): SVGAImageView =
    ResumableSVGAImageView(reactContext).apply {
      setBackgroundColor(android.graphics.Color.TRANSPARENT)
      val cb = object : SVGACallback {
        override fun onFinished() {
          android.util.Log.i("SvgaPlayerViewManager", "onFinished: view=${this@apply.hashCode()}")
          emit(this@apply, "topPlaybackFinished")
        }
        override fun onPause() {}
        override fun onRepeat() {}
        override fun onStep(frame: Int, percentage: Double) {}
      }
      callback = cb
      savedCallback = cb
      loops = 0
      clearsAfterStop = false
      clearsAfterDetached = true
      isClickable = false
      isFocusable = false
      isFocusableInTouchMode = false
      isLongClickable = false
      scaleType = android.widget.ImageView.ScaleType.FIT_CENTER
    }

  @ReactProp(name = "autoPlay", defaultBoolean = true)
  fun setAutoPlay(view: SVGAImageView, autoPlay: Boolean) {
    (view as? ResumableSVGAImageView)?.isAutoPlaying = autoPlay
    if (autoPlay) (view as? ResumableSVGAImageView)?.resumeIfNeeded()
    else view.stopAnimation(false)
  }

  @ReactProp(name = "loops", defaultInt = 0)
  fun setLoops(view: SVGAImageView, loops: Int) {
    view.loops = loops
  }

  @ReactProp(name = "scaleMode")
  fun setScaleMode(view: SVGAImageView, scaleMode: String?) {
    val targetScale = when (scaleMode?.lowercase()) {
      "aspectfill", "centercrop", "cover" -> android.widget.ImageView.ScaleType.CENTER_CROP
      "fill", "fitxy", "stretch" -> android.widget.ImageView.ScaleType.FIT_XY
      "center" -> android.widget.ImageView.ScaleType.CENTER
      else -> android.widget.ImageView.ScaleType.FIT_CENTER
    }
    val rView = view as? ResumableSVGAImageView
    if (rView != null && rView.desiredScaleType == targetScale && view.scaleType == targetScale) return
    rView?.desiredScaleType = targetScale
    mainHandler.post {
      view.scaleType = targetScale
      (view.drawable as? SVGADrawable)?.scaleType = targetScale
      view.invalidate()
    }
  }

  @ReactProp(name = "resizeMode")
  fun setResizeMode(view: SVGAImageView, resizeMode: String?) {
    val targetScale = when (resizeMode?.lowercase()) {
      "cover", "aspectfill", "centercrop" -> android.widget.ImageView.ScaleType.CENTER_CROP
      "stretch", "fill", "fitxy" -> android.widget.ImageView.ScaleType.FIT_XY
      "center" -> android.widget.ImageView.ScaleType.CENTER
      else -> android.widget.ImageView.ScaleType.FIT_CENTER
    }
    val rView = view as? ResumableSVGAImageView
    if (rView != null && rView.desiredScaleType == targetScale && view.scaleType == targetScale) return
    rView?.desiredScaleType = targetScale
    mainHandler.post {
      view.scaleType = targetScale
      (view.drawable as? SVGADrawable)?.scaleType = targetScale
      view.invalidate()
    }
  }

  @ReactProp(name = "muteBuiltInAudio", defaultBoolean = false)
  fun setMuteBuiltInAudio(view: SVGAImageView, mute: Boolean) {
    // SVGA audio mute hook
  }

  @ReactProp(name = "source")
  fun setSource(view: SVGAImageView, source: String?) {
    val rView = view as? ResumableSVGAImageView
    if (source.isNullOrBlank()) {
      sources.remove(view)
      loadingSources.remove(view)
      rView?.lastVideoItem = null
      mainHandler.post {
        view.stopAnimation(false)
        view.setImageDrawable(null)
      }
      return
    }

    if (sources[view] == source && rView?.lastVideoItem != null) {
      rView.resumeIfNeeded()
      mainHandler.post { emit(view, "topPlaybackReady") }
      return
    }
    if (loadingSources[view] == source) return

    sources[view] = source
    loadingSources[view] = source
    rView?.lastVideoItem = null

    val callback = object : SVGAParser.ParseCompletion {
      override fun onComplete(videoItem: SVGAVideoEntity) {
        mainHandler.post {
          if (BuildConfig.DEBUG) {
            android.util.Log.i("SvgaPlayerViewManager", "onComplete: view=${view.hashCode()}, frames=${videoItem.frames}, fps=${videoItem.FPS}")
          }
          if (sources[view] != source) return@post
          loadingSources.remove(view)
          rView?.lastVideoItem = videoItem
          view.setVideoItem(videoItem)
          rView?.applyDesiredScaleType()
          emit(view, "topPlaybackReady")
          if (rView?.isAutoPlaying != false && view.isAttachedToWindow) {
            ResumableSVGAImageView.ensureDurationScale()
            view.startAnimation()
          }
        }
      }

      override fun onError() {
        mainHandler.post {
          android.util.Log.e("SvgaPlayerViewManager", "onError: view=${view.hashCode()}, source=$source")
          if (sources[view] != source) return@post
          loadingSources.remove(view)
          emit(view, "topPlaybackError")
        }
      }
    }

    try {
      try {
        SVGAParser.shareParser().init(view.context.applicationContext)
      } catch (_: Exception) {}

      val cleanSource = source.trim().replace(" ", "%20")
      val finalUrl = when {
        cleanSource.startsWith("http://", ignoreCase = true) || cleanSource.startsWith("https://", ignoreCase = true) -> cleanSource
        cleanSource.startsWith("/uploads/", ignoreCase = true) || cleanSource.startsWith("uploads/", ignoreCase = true) ||
        cleanSource.startsWith("/api/", ignoreCase = true) || cleanSource.startsWith("api/", ignoreCase = true) -> {
          "https://api.yaroapp.in/" + cleanSource.removePrefix("/")
        }
        else -> cleanSource
      }

      if (finalUrl.startsWith("http://", ignoreCase = true) || finalUrl.startsWith("https://", ignoreCase = true)) {
        val urlCallback = object : SVGAParser.ParseCompletion {
          override fun onComplete(videoItem: SVGAVideoEntity) {
            callback.onComplete(videoItem)
          }

          override fun onError() {
            decodeExecutor.execute {
              val filename = finalUrl.substringAfterLast("/")
              val assetCandidates = listOf(
                "animations/$filename",
                "vip/frame/$filename",
                filename,
                finalUrl.substringAfter("api.yaroapp.in/").removePrefix("/")
              )
              for (p in assetCandidates) {
                try {
                  val stream = view.context.assets.open(p)
                  SVGAParser.shareParser().decodeFromInputStream(stream, "file:///assets/$p", callback, true)
                  return@execute
                } catch (_: Exception) {}
              }
              callback.onError()
            }
          }
        }
        decodeExecutor.execute {
          try {
            SVGAParser.shareParser().decodeFromURL(URL(finalUrl), urlCallback)
          } catch (e: Exception) {
            callback.onError()
          }
        }
      } else if (finalUrl.startsWith("file://", ignoreCase = true) || (finalUrl.startsWith("/") && !finalUrl.startsWith("/assets/"))) {
        val filePath = if (finalUrl.startsWith("file://")) finalUrl.substring(7) else finalUrl
        decodeExecutor.execute {
          val file = java.io.File(filePath)
          if (file.exists()) {
            try {
              SVGAParser.shareParser().decodeFromInputStream(java.io.FileInputStream(file), file.name, callback, true)
            } catch (_: Exception) {
              callback.onError()
            }
          } else {
            android.util.Log.e("SvgaPlayerViewManager", "File not found: $filePath")
            mainHandler.post { emit(view, "topPlaybackError") }
          }
        }
      } else {
        decodeExecutor.execute {
          var assetPath = finalUrl
          while (assetPath.startsWith("asset:/", ignoreCase = true)) {
            assetPath = assetPath.substring("asset:/".length)
          }
          while (assetPath.startsWith("assets/", ignoreCase = true)) {
            assetPath = assetPath.substring("assets/".length)
          }
          while (assetPath.startsWith("/")) {
            assetPath = assetPath.substring(1)
          }
          val filename = assetPath.substringAfterLast("/")
          val candidates = listOf(
            assetPath,
            "animations/$filename",
            "vip/frame/$filename",
            filename
          ).distinct()
          var found = false
          for (c in candidates) {
            try {
              val stream = view.context.assets.open(c)
              SVGAParser.shareParser().decodeFromInputStream(stream, "file:///assets/$c", callback, true)
              found = true
              break
            } catch (_: Exception) {}
          }
          if (!found) {
            try {
              val stream = view.context.assets.open(assetPath)
              SVGAParser.shareParser().decodeFromInputStream(stream, "file:///assets/$assetPath", callback, true)
            } catch (e: Exception) {
              callback.onError()
            }
          }
        }
      }
    } catch (e: Exception) {
      loadingSources.remove(view)
      android.util.Log.e("SvgaPlayerViewManager", "Exception loading SVGA: $source", e)
      emit(view, "topPlaybackError")
    }
  }

  override fun onDropViewInstance(view: SVGAImageView) {
    sources.remove(view)
    loadingSources.remove(view)
    (view as? ResumableSVGAImageView)?.lastVideoItem = null
    view.stopAnimation(true)
    view.clear()
    view.setImageDrawable(null)
    super.onDropViewInstance(view)
  }
}
