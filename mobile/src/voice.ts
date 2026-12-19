import {
  AppState,
  NativeModules,
  PermissionsAndroid,
  Platform,
} from 'react-native';
import { holdInput, LiveRound, nativeLive } from './live';
import { request, requestId, type Message } from './api';

export type Phase =
  | 'idle'
  | 'permission'
  | 'listening'
  | 'transcribing'
  | 'waiting'
  | 'synthesizing'
  | 'speaking'
  | 'paused';
export type State = {
  phase: Phase;
  mode: 'call' | 'read' | null;
  level: number;
  seconds: number;
  position: number;
  duration: number;
  transcript: string;
  stable: string;
  draft: string;
  focus?: string;
  turnId?: number;
  screen?: Message;
  reply: string;
  engine?: 'omni' | 'deepseek';
  playingId?: number;
  problem: string;
};
export const initial: State = {
  phase: 'idle',
  mode: null,
  level: 0,
  seconds: 0,
  position: 0,
  duration: 0,
  transcript: '',
  stable: '',
  draft: '',
  focus: undefined,
  turnId: undefined,
  screen: undefined,
  reply: '',
  playingId: undefined,
  engine: undefined,
  problem: '',
};
type Audio = {
  permission(): Promise<boolean>;
  begin(): Promise<boolean>;
  level(): Promise<number>;
  finish(): Promise<string>;
  play(data: string): Promise<boolean>;
  stop(): Promise<boolean>;
};
const native = NativeModules.PersonalVoice as Audio | undefined;
export const audio: Audio = {
  async permission() {
    if (!native) throw new Error('请更新应用以使用语音。');
    if (Platform.OS === 'ios') return native.permission();
    const id = PermissionsAndroid.PERMISSIONS.RECORD_AUDIO;
    return (
      (await PermissionsAndroid.check(id)) ||
      (await PermissionsAndroid.request(id)) ===
        PermissionsAndroid.RESULTS.GRANTED
    );
  },
  begin: () => native!.begin(),
  level: () => native!.level(),
  finish: () => native!.finish(),
  play: data => native!.play(data),
  stop: () => native?.stop() ?? Promise.resolve(true),
};
type Callbacks = {
  update: (state: State) => void;
  commandDraft: (text: string, retryId?: string) => void;
  failure: (error: unknown) => void;
};
type VoicePart = {
  audio: string;
  more: boolean;
  say?: string;
  focus?: string;
  spot?: Message['spot'];
};

// A generation owns the microphone, recognition, reply and playback. Cancelling it
// prevents a delayed result from opening the mic again, even across app switches.
export class VoiceSession {
  state = initial;
  private epoch = 0;
  private timer?: ReturnType<typeof setTimeout>;
  private controller = new AbortController();
  private items: Message[] = [];
  private pending?: number;
  private heard = 0;
  private startTime = 0;
  private lastSound = 0;
  private autoQueue = new Set<number>();
  private active = true;
  private round?: LiveRound;
  private parent?: number;
  private interrupted = false;
  realtime = false;
  private unavailable = false;
  constructor(
    private token: string,
    private cb: Callbacks,
    private device = audio,
    private send = request,
  ) {}
  private show(change: Partial<State>) {
    this.state = { ...this.state, ...change };
    this.cb.update(this.state);
  }
  private clearTimer() {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
  }
  private invalidate(keepMic = false) {
    this.clearTimer();
    this.epoch++;
    this.round?.close();
    this.round = undefined;
    this.pending = undefined;
    this.controller.abort();
    this.controller = new AbortController();
    if (!keepMic) this.device.stop().catch(() => {});
    return this.epoch;
  }
  close() {
    this.autoQueue.clear();
    this.parent = undefined;
    this.interrupted = false;
    this.invalidate();
    this.unavailable = false;
    this.show(initial);
  }
  foreground(active: boolean) {
    this.active = active;
    // Android can pause the activity while the system permission dialog is open.
    // No audio has started at that point. All other phases must stop immediately.
    if (!active && (this.state.phase !== 'permission' || this.round))
      this.close();
  }
  pause(message = '') {
    this.invalidate();
    this.show({
      phase: 'paused',
      level: 0,
      problem: message,
      playingId: undefined,
    });
  }
  private fail(epoch: number, error: unknown) {
    if (this.epoch !== epoch) return;
    if (this.state.mode === 'call') {
      this.pause(error instanceof Error ? error.message : '语音已暂停');
    } else this.close();
    this.cb.failure(error);
  }
  private post<T>(path: string, body: object) {
    return this.send<T>(path, this.token, body, this.controller);
  }
  interrupt() {
    if (
      !this.active ||
      this.state.mode !== 'call' ||
      ['listening', 'permission', 'paused'].includes(this.state.phase)
    )
      return;
    this.interrupted = true;
    return this.listen('call', !!this.round);
  }
  async listen(mode: 'call', keepMic = false) {
    if (!this.active) return;
    if (this.state.mode !== 'call') {
      this.parent = undefined;
      this.interrupted = false;
    }
    const epoch = this.invalidate(keepMic);
    this.autoQueue.clear();
    this.show({ ...initial, mode, phase: 'permission' });
    try {
      const resume = keepMic && (await holdInput());
      if (this.epoch !== epoch) return;
      const allowed = await this.device.permission();
      if (this.epoch !== epoch) return;
      if (!allowed) throw new Error('请在系统设置里允许 BOT-A 使用麦克风。');
      const resumed = () =>
        this.active &&
        AppState.currentState !== 'background' &&
        AppState.currentState !== 'inactive';
      const deadline = Date.now() + 1200;
      while (!resumed() && Date.now() < deadline && this.epoch === epoch) {
        await new Promise<void>(resolve => setTimeout(resolve, 60));
      }
      if (this.epoch !== epoch) return;
      if (!resumed()) {
        this.close();
        return;
      }
      if (this.realtime && nativeLive && !this.unavailable) {
        const continuation = {
          resume,
          interrupted: this.interrupted,
          parent: this.parent,
        };
        this.interrupted = false;
        this.show({ engine: 'omni' });
        this.round = new LiveRound(
          this.token,
          {
            listening: () => this.show({ phase: 'listening' }),
            position: (position, duration) => this.show({ position, duration }),
            meter: (level, seconds) => this.show({ level, seconds }),
            thinking: () => this.show({ phase: 'transcribing', level: 0 }),
            partial: (stable, draft) => {
              if (this.epoch === epoch && !this.state.transcript)
                this.show({ stable, draft });
            },
            transcript: transcript =>
              this.show({
                transcript,
                phase: 'waiting',
                stable: '',
                draft: '',
              }),
            task: id => {
              this.parent = id;
              this.show({ phase: 'waiting', engine: 'deepseek', turnId: id });
            },
            anchor: id => {
              this.show({ turnId: id });
              this.parent = id;
            },
            interrupt: () => {
              if (this.epoch === epoch) this.interrupt();
            },
            reply: (reply, focus, screen) => {
              if (epoch === this.epoch) this.show({ reply, focus, screen });
            },
            speaking: () => this.show({ phase: 'speaking' }),
            draft: text => {
              this.close();
              this.cb.commandDraft(text);
            },
            recover: (text, key) => {
              if (this.epoch !== epoch) return;
              this.round = undefined;
              this.device.stop().catch(() => {});
              // Partial transcripts and old servers without a receipt key
              // cannot be safely replayed. Keep them editable instead.
              if (!key || text.trim().startsWith('/')) {
                this.close();
                this.cb.commandDraft(text);
                return;
              }
              void this.sendTranscript(epoch, text, key, continuation);
            },
            pause: message => this.pause(message),
            read: id => {
              this.round = undefined;
              this.device.stop().catch(() => {});
              this.awaitReply(epoch, id);
            },
            done: () => {
              if (this.epoch !== epoch) return;
              this.listen('call', true);
            },
            unavailable: recorded => {
              if (this.epoch !== epoch) return;
              this.unavailable = true;
              if (recorded) this.pause('实时语音连接中断，点继续重新连接。');
              else this.listen('call');
            },
          },
          continuation,
        );
        return;
      }
      this.show({ engine: 'deepseek' });
      await this.device.begin();
      if (this.epoch !== epoch) return;
      if (!resumed()) {
        this.close();
        return;
      }
      this.heard = 0;
      this.startTime = this.lastSound = Date.now();
      this.show({ phase: 'listening' });
      this.meter(epoch);
    } catch (e) {
      this.fail(epoch, e);
    }
  }
  private meter(epoch: number) {
    this.clearTimer();
    this.timer = setTimeout(async () => {
      try {
        const peak = await this.device.level();
        if (
          this.epoch !== epoch ||
          !['speaking', 'listening'].includes(this.state.phase)
        )
          return;
        const now = Date.now();
        const level = Math.min(1, Math.sqrt(Math.max(0, peak) * 2.5));
        const listening = this.state.phase === 'listening';
        const seconds = listening
          ? Math.floor((now - this.startTime) / 1000)
          : 0;
        this.show({
          level: level * 0.7 + this.state.level * 0.3,
          seconds,
          ...(!listening ? { position: this.state.position + 85 } : {}),
        });
        if (listening) {
          if (peak < 0) throw new Error('麦克风已关闭。');
          if (peak >= 0.034) {
            this.heard++;
            this.lastSound = now;
          }
          if (this.state.mode === 'call' && this.heard < 3 && seconds >= 12) {
            this.pause('没听到声音，点一下继续。');
            return;
          }
          if (
            seconds >= 45 ||
            (this.state.mode === 'call' &&
              this.heard >= 3 &&
              now - this.lastSound >= 1250)
          ) {
            await this.finish();
            return;
          }
        }
        this.meter(epoch);
      } catch (e) {
        this.fail(epoch, e);
      }
    }, 85);
  }
  private awaitReply(epoch: number, id: number) {
    if (this.epoch !== epoch) return;
    this.parent = this.pending = id;
    this.interrupted = false;
    this.show({ phase: 'waiting', engine: 'deepseek', turnId: id });
    this.clearTimer();
    this.timer = setTimeout(
      () => this.pause('暂时没有收到回复，请回到聊天查看。'),
      190000,
    );
    this.observe(this.items);
  }
  private async sendTranscript(
    epoch: number,
    text: string,
    key: string,
    link: { parent?: number; interrupted: boolean },
  ) {
    this.show({ phase: 'waiting', transcript: text, stable: '', draft: '' });
    try {
      const result = await this.post<{ id: number }>('/send', {
        requestId: key,
        content: text,
        voice: true,
        parent: link.parent,
        interrupted: link.interrupted,
      });
      this.awaitReply(epoch, result.id);
    } catch (e) {
      if (this.epoch !== epoch) return;
      this.close();
      this.cb.commandDraft(text, key);
      this.cb.failure(e);
    }
  }
  async finish() {
    if (this.round) {
      this.round.commit();
      return;
    }
    if (this.state.phase !== 'listening') return;
    const epoch = this.epoch;
    this.clearTimer();
    this.show({ phase: 'transcribing', level: 0 });
    try {
      const recording = await this.device.finish();
      if (this.epoch !== epoch) return;
      if (Date.now() - this.startTime < 350)
        throw new Error('录音太短，请再说一次。');
      const { text } = await this.post<{ text: string }>('/voice/transcribe', {
        audio: recording,
      });
      if (this.epoch !== epoch) return;
      if (
        /^[嗯唔呃额噢哦啊哎诶欸嗷咳哼嘶]{1,8}$/.test(
          text.replace(/[\s，,.。！!?？~～、…]+/g, ''),
        )
      ) {
        this.listen('call');
        return;
      }
      // Never turn recognized speech into a destructive slash command.
      if (text.trim().startsWith('/')) {
        this.close();
        this.cb.commandDraft(text);
        return;
      }
      await this.sendTranscript(epoch, text, requestId(), {
        parent: this.parent,
        interrupted: this.interrupted,
      });
    } catch (e) {
      this.fail(epoch, e);
    }
  }
  autoRead(id: number) {
    if (!this.active || !id || this.state.mode === 'call') return;
    this.autoQueue.add(id);
    this.observe(this.items);
  }
  disableAuto() {
    this.autoQueue.clear();
    if (this.state.mode === 'read') this.close();
  }
  observe(items: Message[]) {
    this.items = items;
    if (!this.active) return;
    if (this.state.phase === 'waiting' && this.pending) {
      const item = items.find(m => m.replyTo === this.pending);
      if (!item) return;
      if (item.role === 'system') {
        this.pause(item.content);
        return;
      }
      this.read(item, true);
    } else if (!this.state.mode) {
      for (const id of this.autoQueue) {
        const item = items.find(m => m.replyTo === id);
        if (!item) continue;
        this.autoQueue.delete(id);
        if (item.role === 'bot') {
          this.read(item);
          return;
        }
      }
    }
  }
  async read(item: Message, inCall = false) {
    if (!this.active || item.role !== 'bot') return;
    if (!inCall && this.state.playingId === item.id) {
      this.close();
      return;
    }
    const epoch = this.invalidate();
    this.show({
      phase: 'synthesizing',
      mode: inCall ? 'call' : 'read',
      reply: '',
      playingId: item.id,
      level: 0,
    });
    const fetchPart = (index: number) =>
      this.post<VoicePart>('/voice/speak', { id: item.id, index });
    try {
      let part = await fetchPart(0);
      for (let index = 1; this.epoch === epoch; index++) {
        this.show({
          phase: 'speaking',
          reply: part.say || item.content,
          focus: part.focus,
          screen: part.spot ? { ...item, spot: part.spot } : undefined,
        });
        const playback = this.device.play(part.audio);
        this.meter(epoch);
        const next = part.more
          ? fetchPart(index)
              .then(data => ({ data }))
              .catch(error => ({ error }))
          : null;
        const complete = await playback;
        if (this.epoch !== epoch) return;
        this.clearTimer();
        if (!complete) throw new Error('播放已中断。');
        if (!next) break;
        this.show({ phase: 'synthesizing', level: 0 });
        const result = await next;
        if ('error' in result) throw result.error;
        part = result.data;
      }
      if (this.epoch !== epoch) return;
      if (inCall) {
        this.show({ level: 0 });
        this.timer = setTimeout(() => {
          if (this.epoch === epoch) this.listen('call');
        }, 400);
      } else {
        this.show(initial);
        this.observe(this.items);
      }
    } catch (e) {
      this.fail(epoch, e);
    }
  }
}
