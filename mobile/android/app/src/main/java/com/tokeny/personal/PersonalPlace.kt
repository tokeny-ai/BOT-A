package com.tokeny.personal

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.location.Geocoder
import android.location.Location
import android.location.LocationManager
import android.os.Build
import android.location.LocationListener
import android.os.Bundle
import android.provider.Settings
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.os.SystemClock

import com.facebook.react.bridge.*
import com.facebook.react.common.LifecycleState

import java.util.Locale
import java.util.concurrent.Executors

// Only a district label leaves the phone's location module. No persistent tracking.
@Suppress("DEPRECATION")
class PersonalPlace(private val ctx: ReactApplicationContext):
    ReactContextBaseJavaModule(ctx), LifecycleEventListener {
  private val main = Handler(Looper.getMainLooper())
  private val io = Executors.newFixedThreadPool(2)
  private var pending: Promise? = null
  private var stop: (() -> Unit)? = null
  private var foreground = ctx.lifecycleState == LifecycleState.RESUMED
  private val manager = ctx.getSystemService(Context.LOCATION_SERVICE) as LocationManager
  init { ctx.addLifecycleEventListener(this) }
  override fun getName() = "PersonalPlace"

  private fun finish(p: Promise, label: String? = null, code: String = "NO_FIX") {
    if (p !== pending) return
    pending = null
    stop?.invoke()
    stop = null
    if (label.isNullOrBlank()) p.reject(code, "暂时无法确定城市和区")
    else p.resolve(label)
  }

  private fun usable(point: Location): Boolean {
    val age = SystemClock.elapsedRealtimeNanos() - point.elapsedRealtimeNanos
    return age in 0L..600000000000L && point.hasAccuracy() && point.accuracy in 0f..12000f
  }

  // District centres from QWeather LocationList (China-City-List v202506200).
  // An approximate fallback, not an administrative boundary test. Suppress
  // ambiguous matches across cities and never infer a neighbourhood from it.
  private fun nearby(point: Location): String? {
    var best = 30000f
    var next = Float.MAX_VALUE
    var city: String? = null
    val dist = FloatArray(1)
    ctx.assets.open("nearby-city.csv").bufferedReader().useLines { rows ->
      rows.forEach { line ->
        val fields = line.split(',')
        val lat = fields[0].toDoubleOrNull() ?: return@forEach
        if (kotlin.math.abs(lat - point.latitude) > 0.45) return@forEach
        Location.distanceBetween(point.latitude,point.longitude,lat,fields[1].toDouble(),dist)
        val d = dist[0]
        val name = fields[2]
        if (d < best) {
          if (city != null && name != city) next = minOf(best,next)
          city = name
          best = d
        } else if (name != city) next = minOf(next,d)
      }
    }
    return city?.takeIf { next - best > maxOf(1500f, point.accuracy) }?.plus("附近")
  }

  private fun resolve(p: Promise, point: Location) {
    if (pending !== p) return
    stop?.invoke()
    stop = null
    io.execute {
      val fallback = runCatching { nearby(point) }.getOrNull()
      main.postDelayed({ finish(p, fallback, "NO_DISTRICT") }, 3500)
      val label = runCatching {
        val address = if (Geocoder.isPresent()) Geocoder(ctx, Locale.SIMPLIFIED_CHINESE)
          .getFromLocation(point.latitude, point.longitude, 1)?.firstOrNull() else null
        val city = address?.locality ?: address?.adminArea?.takeIf { it.endsWith("市") }
        if (city.isNullOrBlank()) null else
          listOfNotNull(city, address?.subLocality ?: address?.subAdminArea).distinct().joinToString("")
      }.getOrNull()
      main.post { finish(p, label ?: fallback, "NO_DISTRICT") }
    }
  }

  @ReactMethod fun openSettings() {
    runCatching { ctx.startActivity(Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
  }

  @ReactMethod fun district(p: Promise) {
    main.post {
      pending?.let { finish(it, code="CANCELLED") }
      pending = p
      if (!foreground && ctx.lifecycleState != LifecycleState.RESUMED) {
        finish(p, code="CANCELLED")
        return@post
      }
      if (ctx.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
        finish(p, code="PERMISSION")
        return@post
      }
      if (Build.VERSION.SDK_INT >= 28 && !manager.isLocationEnabled) {
        finish(p, code="DISABLED")
        return@post
      }
      val precise = ctx.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
      val providers = listOf("fused", LocationManager.NETWORK_PROVIDER, LocationManager.GPS_PROVIDER)
        .filter { (precise || it != LocationManager.GPS_PROVIDER) && runCatching { manager.isProviderEnabled(it) }.getOrDefault(false) }
      val cached = (providers + LocationManager.PASSIVE_PROVIDER)
        .mapNotNull { runCatching { manager.getLastKnownLocation(it) }.getOrNull() }
        .filter(::usable).maxByOrNull { it.elapsedRealtimeNanos }
      if (cached != null && SystemClock.elapsedRealtimeNanos()-cached.elapsedRealtimeNanos < 90000000000L) {
        resolve(p,cached)
        return@post
      }
      var done = false
      fun accept(point: Location?) {
        if (done || p !== pending) return
        done = true
        if (point != null && usable(point)) resolve(p,point) else finish(p,code=if (precise) "NO_FIX" else "COARSE_TIMEOUT")
      }
      val listener = object : LocationListener {
        override fun onLocationChanged(point: Location) { if (usable(point)) accept(point) }
        override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
        override fun onProviderEnabled(provider: String) {}
        override fun onProviderDisabled(provider: String) {}
      }
      stop = { runCatching { manager.removeUpdates(listener) } }
      val started = providers.count { provider ->
        runCatching { manager.requestLocationUpdates(provider,0L,0f,listener,Looper.getMainLooper()) }.isSuccess
      }
      if (started == 0) accept(cached)
      else main.postDelayed({ accept(cached) }, if (cached != null) 2800L else if (precise) 20000L else 9500L)
    }
  }
  // Only the selected public label is geocoded. Never send a user's fix to the map.
  @ReactMethod fun landmark(query: String, p: Promise) {
    io.execute {
      val result = runCatching {
        require(query.length in 2..40)
        val place = Geocoder(ctx, Locale.SIMPLIFIED_CHINESE)
          .getFromLocationName(query, 1)?.firstOrNull() ?: error("missing")
        Arguments.createMap().apply {
          putDouble("lat", place.latitude)
          putDouble("lng", place.longitude)
          putString("name", listOfNotNull(place.locality, place.featureName).distinct().joinToString(" "))
        }
      }.getOrNull()
      p.resolve(result)
    }
  }
  override fun onHostResume() { foreground = true }
  override fun onHostPause() { foreground = false; pending?.let { finish(it, code="CANCELLED") } }
  override fun onHostDestroy() = onHostPause()
  override fun invalidate() {
    ctx.removeLifecycleEventListener(this)
    main.post { onHostPause(); io.shutdownNow() }
    super.invalidate()
  }
}
