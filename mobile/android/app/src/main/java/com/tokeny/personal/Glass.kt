package com.tokeny.personal

import android.graphics.Canvas
import android.graphics.RenderEffect
import android.graphics.RenderNode
import android.graphics.Shader
import android.os.Build
import android.view.View
import android.view.ViewGroup
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.ViewGroupManager
import com.facebook.react.views.view.ReactViewGroup

// Only the scene is sampled. No screenshots, text inputs or recursive draws of
// the UI. Android reuses the same GPU display list in both clipped glass panels.
class SceneLayer(ctx: ThemedReactContext) : ReactViewGroup(ctx) {
  val scene = if (Build.VERSION.SDK_INT >= 31) RenderNode("BOT-A scene") else null
  override fun dispatchDraw(canvas: Canvas) {
    val layer = scene
    if (Build.VERSION.SDK_INT < 31 || layer == null || !canvas.isHardwareAccelerated || width == 0 || height == 0) {
      super.dispatchDraw(canvas)
      return
    }
    layer.setPosition(0, 0, width, height)
    val recording = layer.beginRecording()
    try { super.dispatchDraw(recording) } finally { layer.endRecording() }
    canvas.drawRenderNode(layer)
  }
}

class SceneLayerManager : ViewGroupManager<SceneLayer>() {
  override fun getName() = "BotScene"
  override fun createViewInstance(context: ThemedReactContext) = SceneLayer(context)
}

class GlassManager : SimpleViewManager<View>() {
  override fun getName() = "BotGlass"
  override fun createViewInstance(context: ThemedReactContext): View = object : View(context) {
    private val location = IntArray(2)
    private val origin = IntArray(2)
    private val radius = 21f * context.resources.displayMetrics.density
    init {
      if (Build.VERSION.SDK_INT >= 31) {
        setRenderEffect(RenderEffect.createBlurEffect(radius, radius, Shader.TileMode.CLAMP))
      }
    }
    override fun onDraw(canvas: Canvas) {
      if (Build.VERSION.SDK_INT < 31 || !canvas.isHardwareAccelerated) return
      var ancestor = parent as? ViewGroup
      while (ancestor != null) {
        for (i in 0 until ancestor.childCount) {
          val scene = ancestor.getChildAt(i) as? SceneLayer ?: continue
          val node = scene.scene ?: return
          scene.getLocationInWindow(origin)
          getLocationInWindow(location)
          canvas.save()
          canvas.translate((origin[0]-location[0]).toFloat(), (origin[1]-location[1]).toFloat())
          canvas.drawRenderNode(node)
          canvas.restore()
          return
        }
        ancestor = ancestor.parent as? ViewGroup
      }
    }
  }
}
