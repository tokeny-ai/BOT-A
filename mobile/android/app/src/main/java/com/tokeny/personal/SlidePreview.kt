package com.tokeny.personal

import android.graphics.BitmapFactory
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.util.Base64
import android.util.Xml
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.WritableMap
import org.xmlpull.v1.XmlPullParser
import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.util.zip.ZipFile

/** Local, on-demand preview of embedded photos, text and shapes in a PPTX page. No fetching,
 * macros, filesystem extraction or rendering of embedded objects. */
internal object SlidePreview {
  private class Shape {
    var imageId = ""
    val crop = Rect()
    var left = 0f
    var top = 0f
    var width = 0f
    var height = 0f
    var fill: Int? = null
    var ink = Color.BLACK
    var size = 1800f
    var bold = false
    var align = Layout.Alignment.ALIGN_NORMAL
    var rounded = false
    var center = false
    val body = StringBuilder()
  }

  private fun parse(zip: ZipFile, path: String, visit: (XmlPullParser) -> Unit) {
    val entry = requireNotNull(zip.getEntry(path))
    require(entry.size in 1..1500000L)
    val bytes = ByteArray(entry.size.toInt())
    DataInputStream(zip.getInputStream(entry)).use { it.readFully(bytes) }
    val xml = Xml.newPullParser()
    xml.setFeature(XmlPullParser.FEATURE_PROCESS_DOCDECL, false)
    xml.setInput(bytes.inputStream(), null)
    var events = 0
    while (xml.eventType != XmlPullParser.END_DOCUMENT) {
      require(++events < 120000)
      visit(xml)
      xml.next()
    }
  }

  // Only raster media inside this zip. Never open an external relationship.
  private fun images(zip: ZipFile, id: Int): Map<String,String> {
    val refs = mutableMapOf<String,String>()
    val path = "ppt/slides/_rels/slide$id.xml.rels"
    if (zip.getEntry(path) != null) parse(zip, path) { xml ->
      if (xml.eventType == XmlPullParser.START_TAG && xml.name == "Relationship" &&
          xml.getAttributeValue(null,"TargetMode") != "External") {
        val target = xml.getAttributeValue(null,"Target") ?: ""
        val name = when {
          target.startsWith("../media/") -> target.removePrefix("../media/")
          target.startsWith("/ppt/media/") -> target.removePrefix("/ppt/media/")
          else -> ""
        }
        if (Regex("""[\w.-]+\.(jpe?g|png)""", RegexOption.IGNORE_CASE).matches(name))
          refs[xml.getAttributeValue(null,"Id") ?: ""] = "ppt/media/$name"
      }
    }
    return refs
  }

  private fun photo(zip: ZipFile, path: String?, target: Shape, canvas: Canvas): Boolean {
    val entry = path?.let { zip.getEntry(it) } ?: return false
    if (entry.size !in 1..4194304L || target.width <= 0 || target.height <= 0) return false
    val bytes = ByteArray(entry.size.toInt())
    DataInputStream(zip.getInputStream(entry)).use { it.readFully(bytes) }
    val options = BitmapFactory.Options().apply { inJustDecodeBounds = true; inSampleSize = 1 }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
    if (options.outWidth !in 1..12000 || options.outHeight !in 1..12000) return false
    options.inJustDecodeBounds = false
    while (maxOf(options.outWidth,options.outHeight) / options.inSampleSize > 2000)
      options.inSampleSize *= 2
    val bmp = BitmapFactory.decodeByteArray(bytes,0,bytes.size,options) ?: return false
    try {
      val src = with(target.crop) { Rect(bmp.width * left / 100000, bmp.height * top / 100000,
          bmp.width - bmp.width * right / 100000, bmp.height - bmp.height * bottom / 100000) }
      if (src.isEmpty) return false
      val dst = with(target){ RectF(left,top,left+width,top+height) }
      canvas.drawBitmap(bmp,src,dst,Paint(Paint.FILTER_BITMAP_FLAG))
      return true
    } finally { bmp.recycle() }
  }

  fun render(zip: ZipFile, id: Int): WritableMap {
    require(id>0 && zip.size() <= 2500)
    var width = 12192000f
    var height = 6858000f
    parse(zip, "ppt/presentation.xml") { p ->
      if (p.eventType == XmlPullParser.START_TAG && p.name == "sldSz") {
        width = p.getAttributeValue(null,"cx").toFloat()
        height = p.getAttributeValue(null,"cy").toFloat()
      }
    }
    require(width in 100000f..60000000f && height in 100000f..60000000f)
    val scale = minOf(1440f/width, 1440f/height)
    val image = Bitmap.createBitmap((width*scale).toInt(), (height*scale).toInt(), Bitmap.Config.ARGB_8888)
    try {
      val canvas = Canvas(image)
      canvas.drawColor(Color.WHITE)
      val refs = images(zip,id)
      var nPhotos = 0
      var shape: Shape? = null
      var background = false
      var writing = false
      var inText = false
      var line = false
      var solid = false
      var count = 0
      var painted = false
      var partial = false
      parse(zip, "ppt/slides/slide$id.xml") { p ->
        fun attr(key:String) = p.getAttributeValue(null,key) ?: ""
        fun pos(key:String) = ((attr(key).toLongOrNull() ?: 0L)*scale).coerceIn(-4000f,4000f)
        when(p.eventType) {
          XmlPullParser.START_TAG -> when(p.name) {
            "bg" -> background = true
            "sp" -> {require(++count<=350); shape = Shape()}
            "pic" -> { require(++count <= 350); shape = Shape() }
            "blip" -> shape?.imageId = p.getAttributeValue("http://schemas.openxmlformats.org/officeDocument/2006/relationships","embed") ?: ""
            "srcRect" -> {
              fun amount(key:String) = (attr(key).toIntOrNull() ?: 0).coerceIn(0,100000)
              shape?.crop?.set(amount("l"),amount("t"),amount("r"),amount("b"))
            }
            "graphicFrame", "grpSp", "schemeClr" -> partial = true
            "off" -> shape?.apply { left=pos("x");top=pos("y") }
            "ext" -> if(attr("cx").isNotEmpty())shape?.apply { this.width=pos("cx");this.height=pos("cy") }
            "prstGeom" -> shape?.rounded = attr("prst")=="roundRect"
            "ln" -> line=true
            "solidFill" -> solid=true
            "txBody" -> writing=true
            "bodyPr" -> shape?.center=attr("anchor")=="ctr"
            "pPr" -> shape?.align=when(attr("algn")){
              "ctr"-> Layout.Alignment.ALIGN_CENTER
              "r"-> Layout.Alignment.ALIGN_OPPOSITE
              else-> Layout.Alignment.ALIGN_NORMAL
            }
            "rPr" -> shape?.apply {
              size=attr("sz").toIntOrNull()?.coerceIn(400,15000)?.toFloat() ?: size
              bold=attr("b") in listOf("1","true")
            }
            "srgbClr" -> if(solid && !line && attr("val").length==6){
              val color=Color.parseColor("#"+attr("val"))
              if(background)canvas.drawColor(color)
              else if(writing)shape?.ink=color else shape?.fill=color
            }
            "t" -> inText=true
            "br" -> shape?.body?.append('\n')
          }
          XmlPullParser.TEXT -> if(inText && (shape?.body?.length ?: 0)<6000)shape?.body?.append(p.text.take(6000))
          XmlPullParser.END_TAG -> when(p.name){
            "bg" -> background=false
            "ln" -> line=false
            "solidFill"->solid=false
            "txBody" -> writing=false
            "t" -> inText=false
            "p" -> shape?.body?.append('\n')
            "pic" -> {
              val pic = shape
              if (pic != null && ++nPhotos <= 8 && runCatching { photo(zip,refs[pic.imageId],pic,canvas) }.getOrDefault(false)) painted = true
              else partial = true
              shape = null
            }
            "sp" -> {
              shape?.let{if(it.width>0 && it.height>0){
                draw(canvas,it,scale)
                if(it.body.isNotBlank())painted=true
              }}
              shape=null
            }
          }
        }
      }
      require(painted)
      val out=ByteArrayOutputStream()
      image.compress(Bitmap.CompressFormat.JPEG,94,out)
      return Arguments.createMap().also {
        it.putBoolean("partial",partial)
        it.putDouble("aspect",image.width.toDouble()/image.height)
        it.putString("data", Base64.encodeToString(out.toByteArray(),Base64.NO_WRAP))
      }
    } finally {image.recycle()}
  }

  private fun draw(c: Canvas, shape: Shape, scale: Float) = with(shape) {
    val radius=if(rounded)minOf(18f,width/4,height/4) else 0f
    fill?.let { c.drawRoundRect(left,top,left+width,top+height,radius,radius,
      Paint(Paint.ANTI_ALIAS_FLAG).apply {color=it}) }
    val text=body.toString().trimEnd()
    if(text.isEmpty()) return@with
    val paint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
      color=ink
      isFakeBoldText=bold
      textSize=(size*127f*scale).coerceIn(6f,186f)
    }
    fun layout()=StaticLayout.Builder.obtain(text,0,text.length,paint,maxOf(1,width.toInt()))
      .setAlignment(align).setIncludePad(false).setMaxLines(60).build()
    var lines=layout()
    var steps=0
    while(lines.height>height*1.06f && paint.textSize>9 && ++steps<10){
      paint.textSize*=0.94f
      lines=layout()
    }
    val saved=c.save()
    c.translate(left,top+if(center)maxOf(0f,(height-lines.height)/2) else 0f)
    c.clipRect(0f,0f,width,height*1.08f)
    lines.draw(c)
    c.restoreToCount(saved)
  }
}
