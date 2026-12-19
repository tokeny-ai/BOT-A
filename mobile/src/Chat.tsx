import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Alert,
  AppState,
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ArrowDown, Ellipsis, FolderOpen } from 'lucide-react-native';
import { Buffer } from 'buffer';
import { SafeAreaView } from 'react-native-safe-area-context';
import { request, requestId, type Message, type Attachment } from './api';
import { cancelled, chooseFile, saveFile } from './files';
import {
  FileLibrary,
  FileCard,
  FilePreview,
  type PreviewTarget,
} from './FilesView';
import { Scene, sceneFor, ScenePhoto } from './Scene';
import { locate } from './Place';
import { Glow } from './Glow';
import { Atmosphere, Enter } from './Aurora';
import { Prepared } from './Prepared';
import { History, Panel, Stage, turns, type Turn } from './Stage';
import { Glass, SceneLayer } from './Glass';
import { WorkTray } from './WorkTray';
import { StyleSheet } from 'react-native';
import { Dock } from './Dock';
import { makeStyles, useColors } from './theme';
import { useChat } from './useChat';
import { VoiceSession, initial } from './voice';
type Props = { token: string; onLogout: () => void; expired: () => void };
export function Chat({ token, onLogout, expired }: Props) {
  const s = useStyles(),
    c = useColors();
  const {
    arriving,
    items,
    state,
    older,
    loading,
    more,
    error,
    setError,
    handleError,
  } = useChat(token, expired);
  const [draft, setDraft] = useState('');
  const [attachment, setAttachment] = useState<Attachment>();
  const [busy, setBusy] = useState(false);
  const [library, showLibrary] = useState(false);
  const [preview, setPreview] = useState<PreviewTarget>();
  const [voice, setVoice] = useState(initial);
  const [keyboard, setKeyboard] = useState(false);
  const posting = useRef(false);
  const retry = useRef<string | null>(null);
  const [history, showHistory] = useState(false);
  const input = useRef<TextInput>(null);
  const session = useMemo(
    () =>
      new VoiceSession(token, {
        update: setVoice,
        failure: handleError,
        commandDraft(text, retryId) {
          retry.current = retryId ?? null;
          setDraft(prev => (prev + text).slice(0, 12000));
          setTimeout(() => input.current?.focus(), 80);
        },
      }),
    [handleError, token],
  );
  useEffect(() => {
    const onState = AppState.addEventListener('change', next => {
      if (next === 'background' || next === 'active')
        session.foreground(next === 'active');
    });
    const show = Keyboard.addListener('keyboardDidShow', () =>
      setKeyboard(true),
    );
    const hide = Keyboard.addListener('keyboardDidHide', () =>
      setKeyboard(false),
    );
    return () => {
      onState.remove();
      show.remove();
      hide.remove();
      session.close();
    };
  }, [session]);
  useEffect(() => {
    session.realtime = state.realtime;
  }, [session, state.realtime]);
  useEffect(() => session.observe(items), [items, session]);
  const isCall = voice.mode === 'call';

  const ready = !!(draft.trim() || attachment) && state.connected && !busy;
  const stopping = state.working && !draft.trim() && !attachment;
  const resetRequest = () => {
    retry.current = null;
    setError('');
  };
  const change = (text: string) => {
    if (session.state.mode === 'read') session.close();
    resetRequest();
    setDraft(text);
  };
  const begin = (mode: 'call') => {
    if (!state.connected || busy) return;
    if (!state.voice) {
      setError('服务端还没有配置语音，文字聊天仍然可用。');
      return;
    }
    if (state.working) {
      setError('请等待当前回复完成，或先停止回复。');
      return;
    }
    Keyboard.dismiss();
    setError('');
    showHistory(false);
    session.listen(mode);
  };
  const submit = async () => {
    if (posting.current || (!ready && !stopping)) return;
    posting.current = true;
    setBusy(true);
    setError('');
    try {
      if (stopping) {
        session.close();
        await request('/stop', token, {});
      } else {
        if (draft.trim() === '/clear') session.close();
        retry.current ??= requestId();
        await request<{ id: number }>('/send', token, {
          requestId: retry.current,
          content: draft.trim(),
          file: attachment,
        });

        resetRequest();
        setDraft('');
        setAttachment(undefined);
        showHistory(false);
        Keyboard.dismiss();
      }
    } catch (e) {
      handleError(e);
    } finally {
      posting.current = false;
      setBusy(false);
    }
  };
  const press = () => {
    if (!attachment && draft.trim() === '/clear')
      Alert.alert(
        '清空聊天记录？',
        '将停止当前任务并清空对话。长期记忆、文件和提醒都会保留。',
        [
          { text: '取消', style: 'cancel' },
          { text: '清空', style: 'destructive', onPress: () => submit() },
        ],
      );
    else submit();
  };
  const attach = async () => {
    try {
      const file = await chooseFile();
      resetRequest();
      setAttachment(file);
    } catch (e) {
      if (!cancelled(e)) handleError(e);
    }
  };
  const openFile = useCallback(
    (m: Message, data?: string, album?: PreviewTarget['album']) => {
      Keyboard.dismiss();
      setPreview({ item: data ? { ...m, data } : m, message: m, album });
    },
    [],
  );
  const download = useCallback(
    (m: Message, data?: string) => {
      saveFile(token, m, data).catch(e => {
        if (!cancelled(e)) handleError(e);
      });
    },
    [token, handleError],
  );

  const all = useMemo(() => turns(items), [items]);
  // Worker files are delivered in the tray, not inserted over the conversation.
  // Keep the original turn intact in the history and file library.
  const active = useMemo(() => {
    const turn = all[0];
    if (!turn?.answers.some(m => m.workTitle && m.fileId)) return turn;
    return {
      ...turn,
      answers: turn.answers.filter(m => !(m.workTitle && m.fileId)),
    };
  }, [all]);
  // This is a view preference for one revision only. The chat store and voice
  // session continue normally, including replies that arrive after the swipe.
  const [cleared, clearThrough] = useState<number>();
  const latest = () => {
    clearThrough(undefined);
    showHistory(false);
  };
  const browse = () => {
    Keyboard.dismiss();
    showHistory(true);
  };
  useEffect(() => {
    if (voice.transcript) showHistory(false);
  }, [voice.transcript]);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (session.state.mode) {
        session.close();
        return true;
      }
      if (history) {
        showHistory(false);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [session, history]);
  const last = all[0];
  const speaking = voice.phase === 'speaking';
  const transcribed = isCall && !!voice.transcript && voice.phase !== 'paused';
  const matched =
    transcribed &&
    (voice.turnId
      ? last?.id === voice.turnId
      : last?.question?.content === voice.transcript);
  const interim =
    transcribed &&
    !history &&
    !matched &&
    (!voice.turnId || !last || last.id < voice.turnId);
  const synced: Turn | undefined = interim
    ? {
        id: voice.turnId || -1,
        question: {
          role: 'user',
          id: -1,
          created: 0,
          content: voice.transcript,
        },
        answers: [],
      }
    : active;
  // Render the commit from the audio stream if the long poll is one frame behind.
  // Replace it in place on sync; never append a second copy to history.
  const screen = voice.screen;
  const current =
    screen && synced && screen.replyTo === synced.id && !synced.answers.length
      ? { ...synced, answers: [screen] }
      : synced;
  const revision = current?.answers.at(-1)?.id ?? current?.id;
  const visible = revision !== cleared ? current : undefined;
  const duplicate = !!(
    speaking &&
    voice.turnId === visible?.id &&
    voice.reply &&
    visible?.answers.some(m => m.content.trim() === voice.reply.trim())
  );
  const working =
    interim ||
    !!(state.working && visible && visible.id === (state.activeId || last?.id));
  const animate =
    !history &&
    !!visible &&
    (working ||
      interim ||
      (matched && !!screen && !active?.answers.length) ||
      visible.answers.some(a => arriving.current.has(a.id)));
  useEffect(() => {
    for (const item of active?.answers || []) arriving.current.delete(item.id);
  }, [active, arriving]);
  const choose = (text: string) => {
    if (session.state.mode) session.close();
    resetRequest();
    setDraft(previous =>
      (previous ? previous + ' ' + text : text).slice(0, 12000),
    );
    setTimeout(() => input.current?.focus(), 80);
  };
  const options = () =>
    Alert.alert('BOT-A', '', [
      { text: '使用大致位置', onPress: () => locate(choose) },
      {
        text: '退出登录',
        onPress: () =>
          Alert.alert('退出登录？', '下次登录后可以继续这段对话。', [
            { text: '取消', style: 'cancel' },
            {
              text: '退出',
              style: 'destructive',
              onPress: () => {
                session.close();
                onLogout();
              },
            },
          ]),
      },
      { text: '取消', style: 'cancel' },
    ]);
  const scene = sceneFor(visible);
  const [backdrop, showPhoto] = useState<{ query: string; url: string }>();
  const share = useCallback(
    (query: string, url: string) => {
      if (query === scene.query)
        showPhoto(old =>
          old?.query === query && old.url === url ? old : { query, url },
        );
    },
    [scene.query],
  );
  const viewResult = (item: Message) => {
    if (item.fileId) return openFile(item);
    Keyboard.dismiss();
    setPreview({
      item: {
        name: (item.workTitle || '任务结果') + '.md',
        data: Buffer.from(item.content, 'utf8').toString('base64'),
      },
    });
  };
  const empty = !history && !visible && state.ready;
  const clearPanel = () => {
    Keyboard.dismiss();
    clearThrough(revision);
    showHistory(false);
  };
  return (
    <SafeAreaView style={s.base}>
      <SceneLayer style={StyleSheet.absoluteFill} pointerEvents="none">
        <Atmosphere empty={empty} />
        <Scene
          mood={scene.mood}
          weather={scene.weather}
          url={backdrop?.query === scene.query ? backdrop?.url : undefined}
        />
      </SceneLayer>
      <View style={s.bar}>
        <Glass round={25} />
        <View style={s.brand}>
          {!empty && (
            <Glow
              size={30}
              typing={draft}
              mode={
                speaking
                  ? 'speaking'
                  : working
                  ? 'thinking'
                  : isCall
                  ? 'listening'
                  : 'rest'
              }
              level={voice.level}
            />
          )}
          <Text numberOfLines={1} style={s.name}>
            BOT-A
          </Text>
          {!state.connected && (
            <Text style={s.caption}>
              {state.ready ? '正在重连' : '正在连接'}
            </Text>
          )}
        </View>
        {!history &&
          !working &&
          !busy &&
          !keyboard &&
          state.connected &&
          state.ahead &&
          state.ahead.turnId === visible?.id && (
            <Prepared
              key={state.ahead.turnId}
              item={state.ahead}
              choose={choose}
            />
          )}
        {history && (
          <Enter lift={6} style={s.nav}>
            <Pressable
              style={s.today}
              onPress={latest}
              accessibilityRole="button"
              accessibilityLabel="回到最新"
            >
              <ArrowDown size={14} color={c.accent} />
              <Text style={s.now}>最新</Text>
            </Pressable>
          </Enter>
        )}
        <Pressable
          style={s.menu}
          onPress={() => {
            Keyboard.dismiss();
            if (session.state.mode) session.close();
            showLibrary(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="我的文件"
        >
          <FolderOpen color={c.content.muted} size={20} />
        </Pressable>
        <Pressable
          style={s.menu}
          onPress={options}
          accessibilityRole="button"
          accessibilityLabel="更多"
        >
          <Ellipsis size={22} color={c.content.muted} />
        </Pressable>
      </View>
      <KeyboardAvoidingView style={s.flex} behavior="padding">
        {history && all.length ? (
          <History
            clearPanel={clearPanel}
            data={all}
            token={token}
            more={more}
            loading={loading}
            older={older}
            activeId={state.activeId}
            partial={state.partial}
            open={openFile}
            download={download}
            choose={choose}
          />
        ) : visible ? (
          <View key={visible.id} style={s.flex}>
            <ScenePhoto.Provider value={share}>
              <Stage
                turn={visible}
                token={token}
                spot={
                  voice.turnId === visible.id ? voice.screen?.spot : undefined
                }
                focus={
                  (speaking || !!voice.reply) && voice.turnId === visible.id
                    ? voice.focus
                    : undefined
                }
                older={all.length > 1 || more ? browse : undefined}
                clearPanel={visible.id > 0 ? clearPanel : undefined}
                working={working}
                partial={
                  working && state.activeId === visible.id ? state.partial : ''
                }
                fresh={animate}
                fromVoice={!!(transcribed && !history)}
                open={openFile}
                download={download}
                choose={choose}
              />
            </ScenePhoto.Provider>
          </View>
        ) : (
          <Panel older={all.length ? browse : undefined}>
            <Enter skip={cleared === undefined} lift={12} style={s.center}>
              <Pressable
                disabled={isCall}
                onPress={() => begin('call')}
                accessibilityRole="button"
                accessibilityLabel="打开语音对话"
              >
                <Glow
                  size={keyboard ? 128 : 194}
                  typing={draft}
                  level={voice.level}
                  mode={
                    !state.ready || state.working
                      ? 'thinking'
                      : speaking
                      ? 'speaking'
                      : isCall
                      ? 'listening'
                      : 'rest'
                  }
                />
              </Pressable>
            </Enter>
          </Panel>
        )}
        <View style={s.footer}>
          {!!error && (
            <Pressable onPress={() => setError('')}>
              <Text style={s.error}>{error}</Text>
            </Pressable>
          )}
          {attachment && (
            <FileCard
              item={attachment}
              remove
              open={() => {
                Keyboard.dismiss();
                setPreview({ item: attachment });
              }}
              action={() => {
                if (!busy) {
                  resetRequest();
                  setAttachment(undefined);
                }
              }}
            />
          )}
          <WorkTray
            work={state.work}
            token={token}
            view={viewResult}
            handleError={handleError}
          />
          <Dock
            voice={duplicate ? { ...voice, reply: '' } : voice}
            session={session}
            input={input}
            draft={draft}
            change={change}
            busy={busy}
            ready={ready}
            stopping={stopping}
            send={press}
            attach={attach}
            begin={begin}
          />
        </View>
      </KeyboardAvoidingView>
      {library && (
        <FileLibrary
          token={token}
          close={() => showLibrary(false)}
          open={openFile}
          download={download}
        />
      )}
      {preview && (
        <FilePreview
          token={token}
          target={preview}
          close={() => setPreview(undefined)}
        />
      )}
    </SafeAreaView>
  );
}
const useStyles = makeStyles(c => ({
  base: { flex: 1, backgroundColor: c.bg.base },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  bar: {
    marginHorizontal: 16,
    marginVertical: 5,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: c.rim,
    paddingLeft: 14,
    paddingRight: 4,
    paddingVertical: 2,
    boxShadow: '0 4px 20px ' + c.shadow,
    alignItems: 'center',
    flexDirection: 'row',
  },
  brand: {
    alignItems: 'center',
    gap: 5,
    flexDirection: 'row',
    flexGrow: 1,
    flexShrink: 0,
    paddingRight: 10,
  },
  name: {
    fontWeight: '700',
    fontSize: 17,
    letterSpacing: 0.7,
    color: c.content.primary,
  },
  caption: { fontSize: 12, marginLeft: 6, color: c.content.muted },
  menu: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nav: { flexDirection: 'row', alignItems: 'center' },
  today: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    height: 33,
    backgroundColor: c.glass,
    borderRadius: 19,
    marginRight: 8,
  },
  arrow: {
    width: 34,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  now: { fontSize: 13, color: c.accent },
  footer: {
    width: '100%',
    maxWidth: 650,
    paddingHorizontal: 17,
    paddingTop: 9,
    paddingBottom: 15,
    alignSelf: 'center',
    gap: 9,
  },
  error: { fontSize: 13, lineHeight: 21, textAlign: 'center', color: c.error },
}));
