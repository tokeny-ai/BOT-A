package com.tokeny.personal

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.audiofx.AcousticEchoCanceler
import android.media.audiofx.NoiseSuppressor
import android.os.SystemClock
import java.util.ArrayDeque
import java.util.concurrent.Executors
import com.facebook.react.modules.core.DeviceEventManagerModule
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Base64
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.uimanager.ViewManager
import java.io.File
import kotlin.math.abs

class PersonalVoicePackage : ReactPackage {
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> =
      listOf(PersonalVoice(context),PersonalPreview(context),PersonalPlace(context))
  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> =
      listOf(PersonalInkManager(), PersonalPanelManager(), SceneLayerManager(), GlassManager())
}

// One owner for capture and playback. All transitions run on the main looper.
@Suppress("DEPRECATION")
class PersonalVoice(private val context: ReactApplicationContext) :
    ReactContextBaseJavaModule(context), LifecycleEventListener {
  private val ui = Handler(Looper.getMainLooper())
  private val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
  private val input = File(context.cacheDir, "tokeny-utterance.m4a")
  private val output = File(context.cacheDir, "tokeny-speech.wav")
  private var recorder: MediaRecorder? = null
  private var player: MediaPlayer? = null
  private var playback: Promise? = null
  private var samples: ByteArray? = null
  private var focused = false
  private val watchdog = Runnable { release() }
  private val focusChange = AudioManager.OnAudioFocusChangeListener { value ->
    if (value < 0) ui.post { release() }
  }
  init {
    context.addLifecycleEventListener(this)
    input.delete()
    output.delete()
  }
  override fun getName() = "PersonalVoice"

  @Volatile private var capture: AudioRecord? = null
  @Volatile private var outputTrack: AudioTrack? = null
  private val playbackQueue = Executors.newSingleThreadExecutor()
  private enum class Input { STREAM, WATCH, HOLD, RESUME }
  private var mode = Input.STREAM
  private val gate = SpeechGate()
  private val incoming = InputSpeechGate()
  private val prefix = ArrayDeque<ByteArray>()
  private val lock = Any()
  private var echo: AcousticEchoCanceler? = null
  private var noise: NoiseSuppressor? = null
  @Volatile private var outputSince = 0L
  private var framesWritten = 0L
  private val quietFrame=ByteArray(1024)
  private fun haltInput() {
    val source = capture
    capture = null
    runCatching { source?.stop() }
    runCatching { echo?.release() }
    runCatching { noise?.release() }
    echo=null
    noise=null
    synchronized(lock){prefix.clear();mode=Input.STREAM}
    gate.reset()
    incoming.reset()
    source?.release()
  }
  // Only the microphone thread touches the stateful model. Frames buffered while
  // the next socket connects must go through the same gate as new microphone data.
  private fun streamInput(bytes:ByteArray,n:Int,detector:SileroVoice?) {
    val score = runCatching { detector?.score(bytes,n) }.getOrNull() ?: Float.NaN
    if (incoming.admit(score,bytes,n)) {
      while (prefix.isNotEmpty()) {
        val head=prefix.removeFirst()
        emitFrame(head,head.size,true)
      }
      emitFrame(bytes,n,true)
    } else {
      prefix.addLast(bytes.copyOf(n))
      if (prefix.size>8) emitFrame(quietFrame,prefix.removeFirst().size,true)
    }
  }
  private fun consume(mic:AudioRecord,bytes:ByteArray,n:Int,detector:SileroVoice?){
    synchronized(lock){
      if(capture!==mic)return
      if (mode==Input.RESUME) {
        val held=prefix.toList()
        prefix.clear()
        incoming.reset()
        detector?.reset()
        mode=Input.STREAM
        for (frame in held) streamInput(frame,frame.size,detector)
      }
      if(mode==Input.STREAM){
        streamInput(bytes,n,detector)
        return
      }
      if(mode==Input.WATCH && outputTrack==null)return
      // Watch locally during playback. No microphone data leaves the device
      // until speech has interrupted playback and the next socket is ready.
      prefix.addLast(bytes.copyOf(n))
      while(prefix.size>(if(mode==Input.HOLD) 240 else 13))prefix.removeFirst()
      if(mode!=Input.WATCH||detector==null)return
      val score=runCatching{detector.score(bytes,n)}.getOrDefault(0f)
      val wasProbing = gate.probing()
      val confirmed = gate.speech(bytes,n,SystemClock.elapsedRealtime()-outputSince,score)
      if(confirmed){
        mode=Input.HOLD
        val track=outputTrack
        ui.post {
          if(capture===mic && outputTrack===track && track!=null){
            runCatching { track.pause() }
            val event=Arguments.createMap()
            event.putBoolean("barge",true)
            context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit("botAudioFrame",event)
          }
        }
      } else if(wasProbing != gate.probing()){
        // A candidate only lowers playback locally. Keep streaming, the mic
        // prefix and the current socket until speech is actually confirmed.
        val volume=if(gate.probing()) 0.48f else 1f
        runCatching { outputTrack?.setVolume(volume) }
      }
    }
  }
  private fun emitFrame(bytes: ByteArray, length: Int, isInput: Boolean) {
    var peak = 0
    for (i in 0 until length-1 step 6) {
      peak = maxOf(peak, abs((bytes[i+1].toInt() shl 8) or (bytes[i].toInt() and 255)))
    }
    val event = Arguments.createMap()
    event.putDouble("level", peak / 32768.0)
    if(!isInput)event.putDouble("position",runCatching{(outputTrack?.playbackHeadPosition?:0)/24.0}.getOrDefault(0.0))
    if (isInput) event.putString("data", Base64.encodeToString(bytes, 0, length, Base64.NO_WRAP))
    context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit("botAudioFrame",event)
  }

  @ReactMethod fun realtimeBegin(promise: Promise) {
    ui.post {
      try {
        check(context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
        acquire()
        val channel = AudioFormat.CHANNEL_IN_MONO
        val pcm = AudioFormat.ENCODING_PCM_16BIT
        val mic = AudioRecord(MediaRecorder.AudioSource.VOICE_COMMUNICATION,16000,channel,pcm,
          maxOf(16384,AudioRecord.getMinBufferSize(16000,channel,pcm)*2))
        capture=mic
        echo=runCatching { AcousticEchoCanceler.create(mic.audioSessionId)?.also { it.enabled=true } }.getOrNull()
        noise=runCatching { NoiseSuppressor.create(mic.audioSessionId)?.also { it.enabled=true } }.getOrNull()
        mic.startRecording()
        check(mic.recordingState==AudioRecord.RECORDSTATE_RECORDING)
        Thread({
          android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_AUDIO)
          val bytes=ByteArray(1024)
          val detector=runCatching{
            context.assets.open("silero_vad_16k_op15.onnx").use { SileroVoice(it.readBytes()) }
          }.getOrElse{ android.util.Log.w("BotAVoice","Local VAD unavailable",it);null }
          var lastTrack:AudioTrack?=null
          try {
            while(capture===mic){
              val n=mic.read(bytes,0,bytes.size)
              if(n<=0 || capture!==mic) break
              val stream=outputTrack
              if(stream!==lastTrack){detector?.reset();lastTrack=stream}
              consume(mic,bytes,n,detector)
            }
          } finally {
            runCatching { detector?.close() }
            ui.post { if (capture===mic) release() }
          }
        },"BOT-A-input").start()
        ui.postDelayed(watchdog,48000)
        promise.resolve(true)
      }catch(_:Exception){release();promise.reject("MIC","实时录音不可用。")}
    }
  }
  @ReactMethod fun silence(promise:Promise) {
    ui.post {
      synchronized(lock){mode=Input.WATCH;prefix.clear();incoming.reset()}
      gate.reset()
      ui.removeCallbacks(watchdog)
      ui.postDelayed(watchdog,200000)
      promise.resolve(true)
    }
  }
  @ReactMethod fun hold(promise:Promise) {
    ui.post {
      if(capture==null || !focused){promise.resolve(false);return@post}
      synchronized(lock){
        if(mode!=Input.HOLD)prefix.clear()
        mode=Input.HOLD
      }
      haltPlayback()
      ui.removeCallbacks(watchdog)
      ui.postDelayed(watchdog,11000)
      promise.resolve(true)
    }
  }
  @ReactMethod fun resumeInput(promise:Promise) {
    ui.post {
      if(capture==null || !focused || context.lifecycleState!=com.facebook.react.common.LifecycleState.RESUMED){
        release();promise.resolve(false);return@post
      }
      synchronized(lock){
        if(mode!=Input.HOLD) prefix.clear()
        mode=Input.RESUME
      }
      ui.removeCallbacks(watchdog)
      ui.postDelayed(watchdog,48000)
      promise.resolve(true)
    }
  }
  @ReactMethod fun enqueue(data:String,promise:Promise) {
    ui.post {
      try {
        check(focused)
        if(synchronized(lock){mode==Input.HOLD}){promise.resolve(true);return@post}
        if(outputTrack==null){
          val channel=AudioFormat.CHANNEL_OUT_MONO
          val pcm=AudioFormat.ENCODING_PCM_16BIT
          val track=AudioTrack(AudioManager.STREAM_MUSIC,24000,channel,pcm,
            maxOf(12000,AudioTrack.getMinBufferSize(24000,channel,pcm)*2),AudioTrack.MODE_STREAM)
          outputSince=SystemClock.elapsedRealtime()
          outputTrack=track
          framesWritten=0
          track.play()
        }
        val track=checkNotNull(outputTrack)
        playbackQueue.execute {
          try {
            val bytes=Base64.decode(data,Base64.DEFAULT)
            var off=0
            while(off<bytes.size && outputTrack===track){
              val count=track.write(bytes,off,minOf(3840,bytes.size-off))
              check(count>0)
              if(outputTrack===track) {
                framesWritten+=count/2
                gate.output(bytes,off,count)
                emitFrame(bytes.copyOfRange(off,off+count),count,false)
              }
              off+=count
            }
            promise.resolve(outputTrack===track)
          } catch(_:Exception){promise.reject("PLAY","实时播放中断。")}
        }
      }catch(_:Exception){release();promise.reject("PLAY","无法播放语音。")}
    }
  }
  @ReactMethod fun drain(promise:Promise) {
    ui.post {
      val track=outputTrack
      if(track==null){promise.resolve(false);return@post}
      playbackQueue.execute {
        try {
          val until=android.os.SystemClock.elapsedRealtime()+4000
          while(outputTrack===track && track.playbackHeadPosition<framesWritten && android.os.SystemClock.elapsedRealtime()<until) Thread.sleep(20)
          promise.resolve(outputTrack===track && track.playbackHeadPosition>=framesWritten)
        }catch(_:Exception){promise.resolve(false)}
      }
    }
  }
  private fun haltPlayback() {
    val stream = outputTrack
    outputTrack=null
    runCatching { stream?.pause(); stream?.flush() }
    stream?.release()
  }
  private fun release(completed: Boolean = false) {
    haltInput()
    haltPlayback()
    ui.removeCallbacks(watchdog)
    recorder?.let { runCatching { it.stop() }; it.release() }
    recorder = null
    player?.release()
    player = null
    samples = null
    input.delete()
    output.delete()
    if (focused) audio.abandonAudioFocus(focusChange)
    focused = false
    playback?.resolve(completed)
    playback = null
  }

  private fun acquire() {
    release()
    check(context.lifecycleState == com.facebook.react.common.LifecycleState.RESUMED)
    focused = audio.requestAudioFocus(focusChange, AudioManager.STREAM_MUSIC,
      AudioManager.AUDIOFOCUS_GAIN_TRANSIENT) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
    check(focused)
  }

  @ReactMethod
  fun begin(promise: Promise) {
    ui.post {
      try {
        check(context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
        acquire()
        val rec = if (Build.VERSION.SDK_INT >= 31) MediaRecorder(context) else MediaRecorder()
        recorder = rec
        rec.setAudioSource(MediaRecorder.AudioSource.MIC)
        rec.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
        rec.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
        rec.setAudioChannels(1)
        rec.setAudioSamplingRate(16000)
        rec.setAudioEncodingBitRate(48000)
        rec.setOutputFile(input.absolutePath)
        rec.prepare()
        rec.start()
        ui.postDelayed(watchdog, 48000)
        promise.resolve(true)
      } catch (_: Exception) {
        release()
        promise.reject("MIC", "麦克风不可用，请检查录音权限或其他音频应用。")
      }
    }
  }

  @ReactMethod
  fun finish(promise: Promise) {
    ui.post {
      try {
        val rec = checkNotNull(recorder)
        recorder = null
        try { rec.stop() } finally { rec.release() }
        val bytes = input.readBytes()
        check(bytes.isNotEmpty())
        promise.resolve(Base64.encodeToString(bytes, Base64.NO_WRAP))
      } catch (_: Exception) {
        promise.reject("SHORT", "录音太短或已中断，请再试一次。")
      } finally { release() }
    }
  }

  @ReactMethod
  fun play(encoded: String, promise: Promise) {
    ui.post {
      try {
        acquire()
        val bytes = Base64.decode(encoded, Base64.DEFAULT)
        output.writeBytes(bytes)
        samples = bytes
        val media = MediaPlayer()
        player = media
        playback = promise
        media.setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
          .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
        media.setOnCompletionListener { if (player === it) release(true) }
        media.setOnErrorListener { bad, _, _ ->
          if (player === bad) {
            playback = null
            release()
            promise.reject("PLAY", "音频播放失败。")
          }
          true
        }
        media.setDataSource(output.absolutePath)
        media.setOnPreparedListener { if (player === it) it.start() }
        media.prepareAsync()
        ui.postDelayed(watchdog, 120000)
      } catch (_: Exception) {
        playback = null
        release()
        promise.reject("PLAY", "播放不可用，请稍后再试。")
      }
    }
  }

  @ReactMethod
  fun level(promise: Promise) {
    ui.post {
      var peak = 0
      val media = player
      val pcm = samples
      if (recorder == null && media == null) {
        promise.resolve(-1.0)
        return@post
      }
      runCatching {
        peak = recorder?.maxAmplitude ?: 0
        if (media != null && pcm != null && media.isPlaying) {
          val offset = 44 + media.currentPosition * 48
          for (i in offset until minOf(offset + 1440, pcm.size - 1) step 4) {
            peak = maxOf(peak, abs((pcm[i+1].toInt() shl 8) or (pcm[i].toInt() and 255)))
          }
        }
      }
      promise.resolve(peak / 32768.0)
    }
  }

  @ReactMethod fun stop(promise: Promise) { ui.post { release(); promise.resolve(true) } }
  override fun onHostPause() { release() }
  override fun onHostDestroy() { release() }
  override fun onHostResume() {}
  override fun invalidate() {
    context.removeLifecycleEventListener(this)
    ui.post { release(); playbackQueue.shutdown() }
    super.invalidate()
  }
}
