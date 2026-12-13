package yaro.vc.app

import android.app.Activity
import android.app.ActivityManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.os.BatteryManager
import android.os.Build
import android.os.Debug
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.os.PowerManager
import android.os.Process
import android.os.SystemClock
import android.view.FrameMetrics
import android.view.Window
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.util.concurrent.atomic.AtomicLong
import java.util.concurrent.Executor

/** Event-driven device signals used to adapt nonessential rendering and networking. */
class YaroDeviceRuntimeModule(private val appContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(appContext), LifecycleEventListener {

  private val mainHandler = Handler(Looper.getMainLooper())
  private val activityManager = appContext.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
  private val powerManager = appContext.getSystemService(Context.POWER_SERVICE) as PowerManager
  private val connectivityManager = appContext.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
  private var monitoringRequested = false
  private var monitorsRegistered = false
  private var batteryReceiverRegistered = false
  private var currentBatteryTempC: Double? = null
  private var currentBatteryLevel: Int? = null
  private var currentCharging = false
  private var currentThermalStatus = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) PowerManager.THERMAL_STATUS_NONE else -1
  private var lastCpuTimeMs = 0L
  private var lastCpuWallMs = 0L
  private var cpuPercent: Double? = null
  private val frameCount = AtomicLong(0)
  private val slowFrameCount = AtomicLong(0)
  private var frameThread: HandlerThread? = null
  private var frameHandler: Handler? = null
  private var frameWindow: Window? = null
  private var frameListener: Window.OnFrameMetricsAvailableListener? = null
  private var thermalListener: PowerManager.OnThermalStatusChangedListener? = null

  private val batteryReceiver = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
      if (intent == null) return
      val rawTemp = intent.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, -1)
      currentBatteryTempC = if (rawTemp >= 0) rawTemp / 10.0 else null
      val rawLevel = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
      val scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, 100).coerceAtLeast(1)
      currentBatteryLevel = if (rawLevel >= 0) (rawLevel * 100 / scale) else null
      val status = intent.getIntExtra(BatteryManager.EXTRA_STATUS, -1)
      currentCharging = status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL
      emitSnapshot()
    }
  }

  private val networkCallback = object : ConnectivityManager.NetworkCallback() {
    override fun onAvailable(network: Network) = emitSnapshot()
    override fun onLost(network: Network) = emitSnapshot()
    override fun onCapabilitiesChanged(network: Network, capabilities: NetworkCapabilities) = emitSnapshot()
  }

  private val cpuSampler = object : Runnable {
    override fun run() {
      if (!monitoringRequested || !monitorsRegistered) return
      val now = SystemClock.elapsedRealtime()
      val cpuNow = Process.getElapsedCpuTime()
      if (lastCpuWallMs > 0 && now > lastCpuWallMs) {
        cpuPercent = ((cpuNow - lastCpuTimeMs).coerceAtLeast(0) * 100.0 / (now - lastCpuWallMs)).coerceAtMost(800.0)
      }
      lastCpuTimeMs = cpuNow
      lastCpuWallMs = now
      emitSnapshot()
      mainHandler.postDelayed(this, CPU_SAMPLE_INTERVAL_MS)
    }
  }

  override fun getName() = "YaroDeviceRuntime"

  override fun initialize() {
    super.initialize()
    appContext.addLifecycleEventListener(this)
  }

  override fun invalidate() {
    stopMonitoringInternal()
    appContext.removeLifecycleEventListener(this)
    super.invalidate()
  }

  @ReactMethod
  fun addListener(eventName: String) { /* Required by NativeEventEmitter. */ }

  @ReactMethod
  fun removeListeners(count: Int) { /* Required by NativeEventEmitter. */ }

  @ReactMethod
  fun startMonitoring(promise: Promise) {
    monitoringRequested = true
    registerMonitorsIfForeground()
    promise.resolve(snapshot())
  }

  @ReactMethod
  fun stopMonitoring() {
    monitoringRequested = false
    stopMonitoringInternal()
  }

  @ReactMethod
  fun getSnapshot(promise: Promise) {
    promise.resolve(snapshot())
  }

  override fun onHostResume() {
    registerMonitorsIfForeground()
    emitSnapshot()
  }

  override fun onHostPause() {
    unregisterMonitors()
  }

  override fun onHostDestroy() {
    unregisterMonitors()
  }

  private fun registerMonitorsIfForeground() {
    val activity = appContext.currentActivity
    if (!monitoringRequested || monitorsRegistered || activity == null) return
    monitorsRegistered = true
    activity.window?.let(::registerFrameMetrics)
    try {
      val filter = IntentFilter(Intent.ACTION_BATTERY_CHANGED)
      val stickyBattery = if (Build.VERSION.SDK_INT >= 33) {
        appContext.registerReceiver(batteryReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
      } else {
        @Suppress("DEPRECATION")
        appContext.registerReceiver(batteryReceiver, filter)
      }
      batteryReceiverRegistered = true
      stickyBattery?.let { batteryReceiver.onReceive(appContext, it) }
    } catch (_: Exception) { }
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        connectivityManager.registerDefaultNetworkCallback(networkCallback)
      } else {
        val request = NetworkRequest.Builder().addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET).build()
        connectivityManager.registerNetworkCallback(request, networkCallback)
      }
    } catch (_: Exception) { }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      try {
        val listener = PowerManager.OnThermalStatusChangedListener { status ->
          currentThermalStatus = status
          emitSnapshot()
        }
        thermalListener = listener
        powerManager.addThermalStatusListener(Executor { command -> mainHandler.post(command) }, listener)
        currentThermalStatus = powerManager.currentThermalStatus
      } catch (_: Exception) { }
    }
    lastCpuTimeMs = 0L
    lastCpuWallMs = 0L
    mainHandler.removeCallbacks(cpuSampler)
    mainHandler.post(cpuSampler)
    emitSnapshot()
  }

  private fun unregisterMonitors() {
    if (!monitorsRegistered) return
    monitorsRegistered = false
    mainHandler.removeCallbacks(cpuSampler)
    try { frameListener?.let { listener -> frameWindow?.removeOnFrameMetricsAvailableListener(listener) } } catch (_: Exception) { }
    frameWindow = null
    frameListener = null
    frameThread?.quitSafely()
    frameThread = null
    frameHandler = null
    if (batteryReceiverRegistered) {
      try { appContext.unregisterReceiver(batteryReceiver) } catch (_: Exception) { }
      batteryReceiverRegistered = false
    }
    try { connectivityManager.unregisterNetworkCallback(networkCallback) } catch (_: Exception) { }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      thermalListener?.let { try { powerManager.removeThermalStatusListener(it) } catch (_: Exception) { } }
      thermalListener = null
    }
  }

  private fun stopMonitoringInternal() = unregisterMonitors()

  private fun registerFrameMetrics(window: Window) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) return
    try {
      val thread = HandlerThread("YaroFrameMetrics").apply { start() }
      val handler = Handler(thread.looper)
      val targetFrameNs = (1_000_000_000.0 / (window.decorView.display?.refreshRate?.toDouble()?.takeIf { it > 0 } ?: 60.0)).toLong()
      val listener = Window.OnFrameMetricsAvailableListener { _, metrics, _ ->
        val duration = metrics.getMetric(FrameMetrics.TOTAL_DURATION)
        frameCount.incrementAndGet()
        if (duration > targetFrameNs) slowFrameCount.incrementAndGet()
      }
      window.addOnFrameMetricsAvailableListener(listener, handler)
      frameThread = thread
      frameHandler = handler
      frameWindow = window
      frameListener = listener
    } catch (_: Exception) { }
  }

  private fun snapshot() = Arguments.createMap().apply {
    putInt("sdk", Build.VERSION.SDK_INT)
    putBoolean("lowRamDevice", activityManager.isLowRamDevice)
    putInt("memoryClassMb", activityManager.memoryClass)
    val memory = ActivityManager.MemoryInfo()
    activityManager.getMemoryInfo(memory)
    putDouble("totalMemoryMb", memory.totalMem / BYTES_PER_MB)
    putDouble("availableMemoryMb", memory.availMem / BYTES_PER_MB)
    putDouble("memoryThresholdMb", memory.threshold / BYTES_PER_MB)
    putBoolean("lowMemory", memory.lowMemory)
    val appMemory = Debug.MemoryInfo()
    Debug.getMemoryInfo(appMemory)
    putDouble("appPssMb", appMemory.totalPss / 1024.0)
    putDouble("appCpuPercent", cpuPercent ?: 0.0)
    putInt("thermalStatus", currentThermalStatus)
    if (currentBatteryTempC != null) putDouble("batteryTemperatureC", currentBatteryTempC!!)
    else putNull("batteryTemperatureC")
    if (currentBatteryLevel != null) putInt("batteryLevelPercent", currentBatteryLevel!!)
    else putNull("batteryLevelPercent")
    putBoolean("charging", currentCharging)
    putDouble("framesObserved", frameCount.getAndSet(0).toDouble())
    putDouble("slowFramesObserved", slowFrameCount.getAndSet(0).toDouble())
    val network = connectivitySnapshot()
    putMap("network", network)
  }

  private fun connectivitySnapshot() = Arguments.createMap().apply {
    val active = connectivityManager.activeNetwork
    val capabilities = active?.let(connectivityManager::getNetworkCapabilities)
    val validated = capabilities?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true
    putBoolean("available", capabilities?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true)
    putBoolean("validated", validated)
    putString("type", when {
      capabilities == null -> "none"
      capabilities.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "wifi"
      capabilities.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "cellular"
      capabilities.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "ethernet"
      else -> "other"
    })
    putInt("downstreamKbps", capabilities?.linkDownstreamBandwidthKbps ?: 0)
    putInt("upstreamKbps", capabilities?.linkUpstreamBandwidthKbps ?: 0)
  }

  private fun emitSnapshot() {
    if (!appContext.hasActiveReactInstance()) return
    mainHandler.post {
      if (!appContext.hasActiveReactInstance()) return@post
      try {
        appContext.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
          .emit(EVENT_NAME, snapshot())
      } catch (_: Exception) { }
    }
  }

  companion object {
    private const val EVENT_NAME = "yaroDeviceRuntime"
    private const val BYTES_PER_MB = 1024.0 * 1024.0
    private const val CPU_SAMPLE_INTERVAL_MS = 30_000L
  }
}
