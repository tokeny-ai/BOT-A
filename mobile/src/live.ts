import type { Message } from './api';
import { DeviceEventEmitter, NativeModules } from 'react-native';
import { ENDPOINT } from './endpoint';

type LiveDevice = {
  realtimeBegin(): Promise<boolean>;
  silence(): Promise<boolean>;
  hold?(): Promise<boolean>;
  resumeInput?(): Promise<boolean>;
  enqueue(data: string): Promise<boolean>;
  drain(): Promise<boolean>;
};
const audio = NativeModules.PersonalVoice as LiveDevice | undefined;
export const nativeLive = typeof audio?.realtimeBegin === 'function';
export type FollowUp = {
  parent?: number;
  interrupted: boolean;
  resume: boolean;
};
export function holdInput() {
  return audio?.hold?.().catch(() => false) ?? Promise.resolve(false);
}
export type LiveHandlers = {
  listening: () => void;
  meter: (level: number, seconds: number) => void;
  position?: (ms: number, total: number) => void;
  thinking: () => void;
  partial?: (stable: string, draft: string) => void;
  transcript: (text: string) => void;
  task: (id: number) => void;
  reply: (text: string, focus?: string, screen?: Message) => void;
  speaking: () => void;
  interrupt?: () => void;
  anchor?: (id: number) => void;
  draft: (text: string) => void;
  recover: (text: string, requestId?: string) => void;
  read: (id: number) => void;
  done: () => void;
  unavailable: (recorded: boolean) => void;
  pause: (message: string) => void;
};

export class LiveRound {
  private socket: WebSocket;
  private ended = false;
  private started = 0;
  private capture = false;
  private detected = false;
  private handed?: number;
  private partial = '';
  private final?: { text: string; requestId?: string };
  private frame?: { remove: () => void };
  private timer?: ReturnType<typeof setTimeout>;
  private level = 0;
  private playing = false;
  private draining = false;
  private lastMeter = 0;
  private duration = 0;
  private writing = Promise.resolve(true);
  constructor(
    token: string,
    private cb: LiveHandlers,
    private continuation?: FollowUp,
  ) {
    this.socket = new WebSocket(
      ENDPOINT.replace(/^http/, 'ws') + '/v1/voice/live',
      undefined,
      {
        headers: { Authorization: 'Bearer ' + token },
      },
    );
    this.socket.onmessage = e => {
      if (this.ended) return;
      try {
        this.receive(JSON.parse(e.data));
      } catch {
        this.fail();
      }
    };
    this.socket.onclose = this.socket.onerror = () => {
      if (!this.draining) this.fail();
    };
    this.timer = setTimeout(() => this.fail(), 9000);
  }
  private fail() {
    if (this.ended) return;
    this.close();
    if (this.handed && !this.playing) this.cb.read(this.handed);
    else if (!this.handed && this.final)
      this.cb.recover(this.final.text, this.final.requestId);
    else if (!this.handed && this.partial) this.cb.recover(this.partial);
    else this.cb.unavailable(this.detected || this.playing);
  }
  private async begin() {
    try {
      if (this.continuation?.parent) {
        this.socket.send(
          JSON.stringify({
            type: 'context',
            parent: this.continuation.parent,
            interrupted: this.continuation.interrupted,
          }),
        );
      }
      this.frame = DeviceEventEmitter.addListener(
        'botAudioFrame',
        (event: {
          level: number;
          data?: string;
          barge?: boolean;
          position?: number;
        }) => {
          if (this.ended || (this.draining && !this.playing)) return;
          if (event.barge) {
            if (this.playing) this.cb.interrupt?.();
            return;
          }
          const now = Date.now();
          if (event.data) {
            if (!this.capture || this.socket.readyState !== 1) return;
            this.socket.send(
              JSON.stringify({ type: 'audio', data: event.data }),
            );
          }
          if (now - this.lastMeter >= 64) {
            if (this.playing && event.position != null)
              this.cb.position?.(
                event.position,
                this.draining ? this.duration : 0,
              );
            this.level =
              0.65 * Math.sqrt(Math.min(1, Math.max(0, event.level) * 2.5)) +
              0.35 * this.level;
            this.lastMeter = now;
            this.cb.meter(
              this.level,
              this.capture ? Math.floor((now - this.started) / 1000) : 0,
            );
          }
        },
      );
      this.started = Date.now();
      this.capture = true;
      if (this.continuation?.resume && audio?.resumeInput) {
        if (!(await audio.resumeInput())) throw new Error('录音已停止');
      } else await audio!.realtimeBegin();
      if (this.ended) return;
      if (!this.capture) return;
      this.cb.listening();
      if (this.detected) return;
      if (this.timer !== undefined) clearTimeout(this.timer);
      this.timer = setTimeout(
        () => this.cb.pause('没听到声音，点一下继续。'),
        13000,
      );
    } catch {
      this.fail();
    }
  }
  private silence() {
    if (!this.capture) return;
    this.capture = false;
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.fail(), 25000);
    audio!.silence().catch(() => this.fail());
    this.cb.thinking();
  }
  commit() {
    if (!this.capture || this.ended) return;
    this.silence();
    if (this.socket.readyState === 1)
      this.socket.send(JSON.stringify({ type: 'commit' }));
  }
  private receive(event: {
    type: string;
    data?: string;
    text?: string;
    stable?: string;
    draft?: string;
    focus?: string;
    screen?: Message;
    requestId?: string;
    id?: number;
  }) {
    switch (event.type) {
      case 'ready':
        this.begin();
        break;
      case 'detected':
        if (!this.capture || this.detected) break;
        this.detected = true;
        if (this.timer !== undefined) clearTimeout(this.timer);
        this.timer = setTimeout(
          () => this.commit(),
          Math.max(1, 44000 - (Date.now() - this.started)),
        );
        break;
      case 'thinking':
        this.silence();
        break;
      case 'partial':
        if (this.final || this.handed) break;
        this.partial = ((event.stable || '') + (event.draft || '')).trim();
        this.cb.partial?.(event.stable || '', event.draft || '');
        break;
      case 'transcript':
        if (!event.text?.trim() || this.final || this.handed) break;
        this.final = { text: event.text, requestId: event.requestId };
        this.silence();
        this.cb.transcript(event.text);
        if (this.timer !== undefined) clearTimeout(this.timer);
        this.timer = setTimeout(() => this.fail(), 8000);
        break;
      case 'delegated':
        if (this.handed || !event.id) break;
        this.handed = event.id;
        if (this.timer !== undefined) clearTimeout(this.timer);
        this.timer = setTimeout(() => this.fail(), 192000);
        this.cb.task(event.id!);
        break;
      case 'reply':
        if (this.handed && event.id && this.handed !== event.id) return;
        if (event.id) {
          this.handed = event.id;
          this.cb.anchor?.(event.id);
        }
        if (
          event.id &&
          event.screen?.role === 'bot' &&
          event.screen.replyTo === event.id
        )
          this.cb.reply(event.text!, event.focus, event.screen);
        else if (event.focus) this.cb.reply(event.text!, event.focus);
        else this.cb.reply(event.text!);
        break;
      case 'draft':
        this.cb.draft(event.text!);
        this.close();
        break;
      case 'read':
        this.cb.read(event.id!);
        this.close();
        break;
      case 'audio': {
        this.duration +=
          Math.floor((event.data || '').replace(/[=]+$/, '').length * 0.75) /
          48;
        this.silence();
        if (!this.playing) {
          this.playing = true;
          this.cb.speaking();
        }
        if (this.timer !== undefined) clearTimeout(this.timer);
        this.timer = setTimeout(() => this.fail(), 90000);
        this.writing = this.writing
          .then(async ok => {
            if (this.ended || !ok) return false;
            const wrote = await audio!.enqueue(event.data!);
            if (!wrote) this.fail();
            return wrote;
          })
          .catch(() => {
            this.fail();
            return false;
          });
        break;
      }
      case 'done':
        this.draining = true;
        this.writing
          .then(async ok => {
            if (!ok || this.ended) return;
            if (this.playing && !(await audio!.drain())) {
              this.fail();
              return;
            }
            if (!this.ended) {
              this.close();
              this.cb.done();
            }
          })
          .catch(() => this.fail());
        break;
      case 'ignored':
        this.close();
        this.cb.done();
        break;
      case 'silent':
        if (this.partial || this.final) this.fail();
        else this.cb.pause('没听清，点继续再说一次。');
        break;
      case 'timeout':
        this.fail();
        break;
      case 'expired':
      case 'closed':
        this.cb.pause('这次通话已结束，可以重新开始。');
        break;
      case 'unavailable':
        this.fail();
        break;
    }
  }
  close() {
    if (this.ended) return;
    this.ended = true;
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.frame?.remove();
    this.socket.onclose = this.socket.onerror = this.socket.onmessage = null;
    this.socket.close();
  }
}
