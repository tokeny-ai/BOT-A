import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  ArrowUp,
  AudioLines,
  Keyboard as Keys,
  Pause,
  Play,
  Plus,
  Square,
} from 'lucide-react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Enter, Jewel, Ribbon, Spectrum } from './Aurora';
import { Glass } from './Glass';
import { chunks } from './MotionText';
import { makeStyles, useColors } from './theme';
import type { State, VoiceSession } from './voice';

type Control = {
  input: React.RefObject<TextInput | null>;
  voice: State;
  session: VoiceSession;
  draft: string;
  change: (text: string) => void;
  busy: boolean;
  ready: boolean;
  stopping: boolean;
  send: () => void;
  attach: () => void;
  begin: (mode: 'call') => void;
};
const prompts = {
  idle: '',
  permission: '准备中',
  listening: '我在听',
  paused: '轻触继续',
  transcribing: '正在识别',
  waiting: '想一想',
  synthesizing: '准备好了',
  speaking: '',
};

function Caption({ voice }: { voice: State }) {
  const s = styles();
  const lines = useMemo(() => chunks(voice.reply, 16), [voice.reply]);
  const progress =
    voice.position / (voice.duration || Math.max(voice.reply.length * 178, 1));
  const offset = progress * lines.reduce((n, line) => n + line.length, 0);
  let index = 0,
    consumed = 0;
  while (index + 1 < lines.length && consumed + lines[index].length <= offset)
    consumed += lines[index++].length;
  const partial = !!(voice.draft || voice.stable);
  const talking = voice.phase === 'speaking';
  const status = voice.problem || prompts[voice.phase];
  return (
    <View style={s.caption} pointerEvents="none">
      {partial && voice.phase !== 'paused' ? (
        <Text numberOfLines={2} ellipsizeMode="head" style={s.transcript}>
          {voice.stable.slice(-28)}
          <Text style={s.draft}>{voice.draft.slice(-28)}</Text>
        </Text>
      ) : (
        <Enter key={talking ? 'line' + index : voice.phase} lift={6}>
          <Text numberOfLines={2} style={[s.hint, talking && s.spoken]}>
            {talking ? lines[index] : status}
          </Text>
        </Enter>
      )}
    </View>
  );
}
function VoicePlate({
  voice: v,
  session,
}: {
  voice: State;
  session: VoiceSession;
}) {
  const s = styles(),
    c = useColors();
  const paused = v.phase === 'paused';
  const listening = v.phase === 'listening';
  const busy = v.phase === 'permission' || v.phase === 'transcribing';
  const action = () => {
    if (paused) session.listen('call');
    else if (listening) session.finish();
    else session.interrupt();
  };
  return (
    <Enter style={s.keys} lift={0}>
      <View pointerEvents="none" style={[s.ribbon, paused && s.dim]}>
        <Ribbon
          level={v.level}
          speaking={v.phase === 'speaking'}
          paused={paused}
        />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="切回文字"
        onPress={() => session.close()}
        style={s.icon}
      >
        <Keys size={21} color={c.content.muted} />
      </Pressable>
      <Pressable
        style={s.wave}
        accessibilityRole="button"
        accessibilityLabel={
          paused ? '继续对话' : listening ? '说完了' : '打断并继续'
        }
        disabled={busy}
        onPress={action}
      >
        <Caption voice={v} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={paused ? '继续语音' : '暂停语音'}
        style={s.orb}
        onPress={() => (paused ? session.listen('call') : session.pause())}
      >
        <Jewel />
        {paused ? (
          <Play size={19} color="white" fill="white" />
        ) : (
          <Pause size={18} fill="white" color="white" />
        )}
      </Pressable>
    </Enter>
  );
}

export function Dock({
  voice,
  session,
  input,
  draft,
  change,
  busy,
  ready,
  stopping,
  send,
  attach,
  begin,
}: Control) {
  const active = voice.mode === 'call';
  const s = styles(),
    c = useColors();
  const sending = ready || stopping;
  return (
    <View style={s.shell}>
      <Glass round={32} />
      <View key={active ? 'voice' : 'text'} pointerEvents="none" style={s.rim}>
        <Svg width="100%" height="100%">
          <Defs>
            <Spectrum id="rim" soft />
            <LinearGradient id="mist" x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset={0} stopColor="#4AE0E0" stopOpacity="0.12" />
              <Stop offset="0.58" stopColor="#6273F8" stopOpacity="0.045" />
              <Stop offset="1" stopColor="#CB8EFF" stopOpacity="0.17" />
            </LinearGradient>
          </Defs>
          <Rect
            width="100%"
            height="100%"
            rx={32}
            fill={active ? 'url(#mist)' : 'none'}
            stroke="url(#rim)"
            strokeWidth={active ? 1.6 : 1.4}
            strokeOpacity={active ? 0.35 : 0.18}
          />
        </Svg>
      </View>
      {active ? (
        <VoicePlate voice={voice} session={session} />
      ) : (
        <Enter style={s.keys} lift={0}>
          <Pressable
            onPress={attach}
            accessibilityRole="button"
            accessibilityLabel="添加附件"
            disabled={busy}
            style={s.icon}
          >
            <Plus size={23} strokeWidth={1.7} color={c.content.muted} />
          </Pressable>
          <TextInput
            style={s.input}
            multiline
            ref={input}
            accessibilityLabel="消息"
            value={draft}
            onChangeText={change}
            maxLength={12000}
            editable={!busy}
            placeholder="说点什么…"
            placeholderTextColor={c.content.muted}
            selectionColor={c.accent}
          />
          <Pressable
            style={({ pressed }) => [s.orb, pressed && s.pressed]}
            accessibilityRole="button"
            accessibilityLabel={
              stopping ? '停止回复' : sending ? '发送' : '语音对话'
            }
            onPress={sending ? send : () => begin('call')}
            disabled={busy}
          >
            <Jewel />
            {busy ? (
              <ActivityIndicator color="white" />
            ) : (
              <Enter key={sending ? 'send' : 'talk'} lift={5}>
                {stopping ? (
                  <Square fill="white" size={16} color="white" />
                ) : sending ? (
                  <ArrowUp color="white" size={23} />
                ) : (
                  <AudioLines color="white" size={24} />
                )}
              </Enter>
            )}
          </Pressable>
        </Enter>
      )}
    </View>
  );
}

const styles = makeStyles(c => ({
  rim: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 32,
    overflow: 'hidden',
  },
  shell: {
    minHeight: 64,
    borderRadius: 32,
    backgroundColor: 'transparent',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: c.rim,
    boxShadow: '0 9px 29px ' + c.shadow,
  },
  keys: { flexDirection: 'row', alignItems: 'center', padding: 7, gap: 2 },
  input: {
    flex: 1,
    color: c.content.primary,
    fontSize: 16,
    lineHeight: 23,
    paddingVertical: 9,
    paddingHorizontal: 3,
    maxHeight: 125,
  },
  icon: {
    width: 38,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orb: {
    height: 46,
    width: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 23,
    boxShadow: '0 5px 13px #675DD939',
  },
  pressed: { transform: [{ scale: 0.93 }] },
  wave: { height: 46, flex: 1, justifyContent: 'center' },
  ribbon: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 31,
    overflow: 'hidden',
    opacity: 0.24,
  },
  dim: { opacity: 0.09 },
  caption: { marginHorizontal: 3 },
  hint: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    fontWeight: '500',
    color: c.content.muted,
  },
  spoken: { fontSize: 15, color: c.content.primary, lineHeight: 20 },
  transcript: {
    fontSize: 16,
    lineHeight: 20,
    includeFontPadding: false,
    textAlign: 'center',
    fontWeight: '500',
    color: c.content.primary,
  },
  draft: { color: c.accent },
}));
