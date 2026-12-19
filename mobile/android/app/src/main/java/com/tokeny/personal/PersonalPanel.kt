package com.tokeny.personal

import android.view.MotionEvent
import android.view.ViewConfiguration
import android.view.ViewGroup
import android.widget.ScrollView
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.ViewGroupManager
import com.facebook.react.views.view.ReactViewGroup
import com.facebook.react.uimanager.annotations.ReactProp
import kotlin.math.abs

class PersonalPanelManager : ViewGroupManager<PersonalPanel>() {
  @ReactProp(name = "inverted")
  fun setInverted(panel: PersonalPanel, inverted: Boolean) { panel.inverted = inverted }

  override fun getName() = "PersonalPanel"
  override fun createViewInstance(context: ThemedReactContext) = PersonalPanel(context)
}

// Android's ScrollView cancels JS touches even when it cannot scroll further.
// Leave an outward drag at the bottom with the React responder. Never intercept
// a drag that started inside the document, even if it reaches the end.
class PersonalPanel(ctx: ThemedReactContext) : ReactViewGroup(ctx) {
  var inverted = false
  private val slop = ViewConfiguration.get(ctx).scaledTouchSlop
  private var startX = 0f
  private var startY = 0f
  private var atEnd = false

  private fun scrollView(node: ViewGroup = this): ScrollView? {
    // Stop at the outer ScrollView, ignoring the refresh indicator alongside it.
    if (node is ScrollView) return node
    for (i in 0 until node.childCount) {
      val child = node.getChildAt(i) as? ViewGroup ?: continue
      scrollView(child)?.let { return it }
    }
    return null
  }

  override fun onInterceptTouchEvent(event: MotionEvent): Boolean {
    if (super.onInterceptTouchEvent(event)) return true
    when (event.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        startX = event.x
        startY = event.y
        atEnd = scrollView()?.canScrollVertically(if (inverted) -1 else 1) == false
      }
      MotionEvent.ACTION_MOVE -> if (atEnd && event.pointerCount == 1) {
        val up = startY - event.y
        val side = abs(event.x - startX)
        if (abs(up) > slop || side > slop) {
          atEnd = false
          return up > slop && side < up * 0.65f
        }
      }
      else -> atEnd = false
    }
    return false
  }
}
