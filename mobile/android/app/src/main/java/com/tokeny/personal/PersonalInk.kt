package com.tokeny.personal

import android.animation.ValueAnimator
import android.graphics.*
import android.os.Build
import android.os.SystemClock
import android.view.MotionEvent
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.ViewGroupManager
import com.facebook.react.views.view.ReactViewGroup

class PersonalInkManager : ViewGroupManager<PersonalInk>() {
  override fun getName() = "PersonalInk"
  override fun createViewInstance(context: ThemedReactContext) = PersonalInk(context)
}

/**
 * A one-shot alpha ramp for the already laid-out, selectable text.
 * No frame changes the size, scroll position or children of the answer.
 * Measure the first visible page once. Images, font reflow and poll updates
 * can never rewind the clock. A touch immediately exposes the whole answer.
 */
class PersonalInk(ctx: ThemedReactContext) : ReactViewGroup(ctx) {
  private val density = resources.displayMetrics.density
  private val span = 142f * density
  private val maskMatrix = Matrix()
  private val gradient = LinearGradient(0f, 0f, 0f, span,
    intArrayOf(Color.BLACK, 0xe6000000.toInt(), 0x27000000, Color.TRANSPARENT),
    floatArrayOf(0f, 0.23f, 0.77f, 1f), Shader.TileMode.CLAMP)
  private val mask = Paint().apply {
    shader = gradient
    xfermode = PorterDuffXfermode(PorterDuff.Mode.DST_IN)
  }
  private var start = -1L
  private var page = 0f
  private var done = false

  override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
    if (!done && ev.actionMasked == MotionEvent.ACTION_DOWN) {
      done = true
      invalidate()
    }
    return super.dispatchTouchEvent(ev)
  }

  override fun dispatchDraw(canvas: Canvas) {
    if (done || width <= 0 || height <= 0 || childCount == 0) {
      super.dispatchDraw(canvas)
      return
    }
    val now = SystemClock.uptimeMillis()
    if (start < 0) {
      start = now
      page = minOf(height.toFloat(), 840f * density)
    }
    // Let each line settle before the next, with a bounded first-screen reveal.
    val duration = (530f + page / density * 3.45f).coerceIn(680f, 2850f)
    val elapsed = (now - start) / duration
    if (elapsed >= 1f || (Build.VERSION.SDK_INT >= 26 && !ValueAnimator.areAnimatorsEnabled())) {
      done = true
      super.dispatchDraw(canvas)
      return
    }
    // Only allocate a layer for the visible part of the first screen.
    val edge = (page + span) * elapsed
    val bottom = minOf(height.toFloat(), edge)
    if (bottom > 0f) {
      val saved = canvas.save()
      canvas.clipRect(0f, 0f, width.toFloat(), bottom)
      canvas.saveLayer(0f, 0f, width.toFloat(), bottom, null)
      super.dispatchDraw(canvas)
      maskMatrix.setTranslate(0f, edge - span)
      gradient.setLocalMatrix(maskMatrix)
      canvas.drawRect(0f, 0f, width.toFloat(), bottom, mask)
      canvas.restoreToCount(saved)
    }
    postInvalidateOnAnimation()
  }
}
