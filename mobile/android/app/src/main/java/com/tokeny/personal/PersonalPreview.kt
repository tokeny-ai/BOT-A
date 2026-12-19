package com.tokeny.personal

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import android.util.Base64
import android.util.Xml
import com.facebook.react.bridge.*
import org.xmlpull.v1.XmlPullParser
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.concurrent.Executors
import java.util.zip.ZipFile

class PersonalPreview(private val context:ReactApplicationContext):ReactContextBaseJavaModule(context){
  override fun getName()="PersonalPreview"
  private val queue=Executors.newSingleThreadExecutor()
  private fun local(name:String):File{
    val file=File(context.cacheDir,name)
    require(name.matches(Regex("bota-[a-f0-9-]{36}"))&&file.canonicalFile.parentFile==context.cacheDir.canonicalFile)
    require(file.length() in 1..3145728L)
    return file
  }

  @ReactMethod fun slide(name:String,id:Int,promise:Promise){
    queue.execute {
      try { ZipFile(local(name)).use { promise.resolve(SlidePreview.render(it,id)) } }
      catch (_: Exception) { promise.reject("PPT", "这页暂不支持版式预览。") }
    }
  }

  @ReactMethod fun page(name:String,index:Int,promise:Promise){
    queue.execute{
      try{
        ParcelFileDescriptor.open(local(name),ParcelFileDescriptor.MODE_READ_ONLY).use { fd->
          PdfRenderer(fd).use { pdf->
            pdf.openPage(index).use { page->
              val scale=minOf(1350.0/page.width,1920.0/page.height)
              val image=Bitmap.createBitmap(maxOf(1,(page.width*scale).toInt()),maxOf(1,(page.height*scale).toInt()),Bitmap.Config.ARGB_8888)
              try{
                image.eraseColor(Color.WHITE)
                page.render(image,null,null,PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                val bytes=ByteArrayOutputStream()
                image.compress(Bitmap.CompressFormat.JPEG,92,bytes)
                val result=Arguments.createMap()
                result.putInt("count",pdf.pageCount)
                result.putDouble("aspect",image.width.toDouble()/image.height)
                result.putString("data",Base64.encodeToString(bytes.toByteArray(),Base64.NO_WRAP))
                promise.resolve(result)
              }finally{image.recycle()}
            }
          }
        }
      }catch(_:Exception){promise.reject("PDF","无法打开这一页，请检查文件或密码保护。")}
    }
  }

  // Read only visible text and stored cell values. Do not resolve relationships,
  // run macros, open external links or unpack files onto disk.
  @ReactMethod fun office(name:String,kind:String,promise:Promise){
    queue.execute {
      try{
        ZipFile(local(name)).use { zip->
          require(zip.size()<=2500)
          val shared=mutableListOf<String>()
          var budget=12*1024*1024
          var clipped=false
          fun extract(path:String,strings:Boolean=false):String{
            val entry=zip.getEntry(path)?:return ""
            require(entry.size in 0..budget.toLong())
            val limit=entry.size.toInt()
            budget-=limit
            val bytes=zip.getInputStream(entry).use{input->
              val data=ByteArray(limit)
              java.io.DataInputStream(input).readFully(data)
              data
            }
            val parser=Xml.newPullParser()
            parser.setFeature(XmlPullParser.FEATURE_PROCESS_DOCDECL,false)
            parser.setInput(bytes.inputStream(),null)
            val out=StringBuilder()
            val cell=StringBuilder()
            var read=false
            var isShared=false
            var column=0
            var count=0
            while(parser.eventType!=XmlPullParser.END_DOCUMENT){
              if(out.length>60000||shared.size>25000||count>600000){clipped=true;break}
              val tag=parser.name
              when(parser.eventType){
                XmlPullParser.START_TAG->when(tag){
                  "row"->column=0
                  "si"->cell.clear()
                  "c"->{
                    isShared=parser.getAttributeValue(null,"t")=="s"
                    val ref=parser.getAttributeValue(null,"r")?:""
                    val target=ref.takeWhile{it in 'A'..'Z'}.take(3).fold(0){a,ch->a*26+(ch-'A')+1}
                    if(target>64){clipped=true}
                    while(column+1<minOf(target,64)){out.append('\t');column++}
                    cell.clear()
                  }
                  "t","v"->read=true
                  "br"->out.append('\n')
                  "tab"->out.append('\t')
                }
                XmlPullParser.TEXT->if(read){
                  val text=parser.text
                  count+=text.length
                  if(kind=="xlsx")cell.append(text) else out.append(text)
                }
                XmlPullParser.END_TAG->when(tag){
                  "t","v"->read=false
                  "si"->if(strings)shared.add(cell.toString())
                  "c"->{
                    val value=cell.toString()
                    if(column<64)out.append((if(isShared)shared.getOrNull(value.toIntOrNull()?:-1)?:"" else value).replace('\t',' ').replace('\n',' ')).append('\t')
                    column++
                  }
                  "p","row","tr"->out.append('\n')
                }
              }
              parser.next()
            }
            return out.toString().trimEnd().take(60000)
          }
          val sections=Arguments.createArray()
          // Reading WritableNativeArray.size() during writes caches an empty snapshot.
          var sectionCount=0
          var total=0
          fun add(label:String,body:String,id:Int=0){
            if(body.isBlank())return
            val section=Arguments.createMap()
            section.putString("title",label)
            section.putString("body",body)
            if(kind=="pptx")section.putInt("slide",id)
            sections.pushMap(section)
            sectionCount++
            total+=body.length
          }
          when(kind){
            "docx"->add("正文",extract("word/document.xml"))
            "xlsx","pptx"->{
              if(kind=="xlsx")extract("xl/sharedStrings.xml",true)
              val base=if(kind=="xlsx")"xl/worksheets/sheet" else "ppt/slides/slide"
              val ids=zip.entries().asSequence().map{it.name}.filter{it.startsWith(base)&&it.endsWith(".xml")}
                .mapNotNull{it.removePrefix(base).removeSuffix(".xml").toIntOrNull()}.sorted().toList()
              for(id in ids){
                if(total>=90000 || sectionCount>=80 || (zip.getEntry("$base$id.xml")?.size?:0)>budget){clipped=true;break}
                add(if(kind=="xlsx")"工作表 $id" else "第 $id 页",extract("$base$id.xml"),id)
              }
            }
          }
          require(sectionCount>0)
          val result=Arguments.createMap()
          result.putArray("sections",sections)
          result.putBoolean("clipped",clipped)
          promise.resolve(result)
        }
      }catch(_:Exception){promise.reject("DOC","未找到可预览的正文，或文档受保护。")}
    }
  }
  override fun invalidate(){queue.shutdownNow();super.invalidate()}
}
