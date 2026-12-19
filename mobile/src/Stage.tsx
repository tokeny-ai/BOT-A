import React, { memo, useMemo, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  UIManager,
  requireNativeComponent,
  type ViewProps,
  Platform,
  FlatList,
  RefreshControl,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { ArrowUpRight } from 'lucide-react-native';
import { type Message } from './api';
import { Enter, useStill } from './Aurora';
import { PlaceActions } from './Place';
import { Canvas } from './Canvas';
import { Gallery } from './Gallery';
import { presentation, type OpenFile } from './photos';
import { FileCard } from './FilesView';
import { Glow } from './Glow';
import { Answer, Ink } from './MotionText';
import { Surface } from './Surface';
import { makeStyles, useColors } from './theme';

export type Turn = { id: number; question?: Message; answers: Message[] };
export function turns(messages: Message[]): Turn[] {
  const result = new Map<number, Turn>();
  for (const item of messages) {
    const id = item.replyTo || item.id;
    const turn = result.get(id) || { id, answers: [] as Message[] };
    if (item.role === 'user') turn.question = item;
    else turn.answers.unshift(item);
    result.set(id, turn);
  }
  return [...result.values()].sort((a, b) => b.id - a.id);
}

type Actions = {
  open: OpenFile;
  download: (m: Message, data?: string) => void;
  choose: (text: string) => void;
};
type Props = Actions & {
  turn: Turn;
  token: string;
  focus?: string;
  spot?: Message['spot'];
  history?: boolean;
  clearPanel?: () => void;
  older?: () => void;
  working: boolean;
  partial: string;
  fresh: boolean;
  fromVoice: boolean;
};
const content = (m: Message) =>
  m.fileId &&
  ['附件 · ' + m.name, '会话文件', '请帮我看看这份附件。'].includes(m.content)
    ? ''
    : m.content;

type PanelActions = { older?: () => void; clearPanel?: () => void };
const PanelRoot: React.ComponentType<ViewProps & { inverted?: boolean }> =
  Platform.OS === 'android' && UIManager.getViewManagerConfig('PersonalPanel')
    ? requireNativeComponent<ViewProps & { inverted?: boolean }>(
        'PersonalPanel',
      )
    : View;

// Take a snapshot at touch-down. Reading to the end of a long answer and
// dismissing it are always two separate gestures.
export function panelDirection(
  dx: number,
  dy: number,
  top: boolean,
  bottom: boolean,
) {
  if (Math.abs(dy) <= 7 || Math.abs(dx) >= Math.abs(dy) * 0.65) return;
  if (top && dy > 0) return 'older';
  if (bottom && dy < 0) return 'clearPanel';
}

function usePanelMotion(
  older?: () => void,
  clearPanel?: () => void,
  inverted = false,
) {
  const still = useStill();
  const scroll = useRef({ offset: 0, view: 0, content: 0 });
  const gestures = useRef<PanelActions>({});
  const dy = useRef(new Animated.Value(0)).current;
  const [longPage, setLongPage] = useState(false);
  const nativePull = Platform.OS === 'android';
  const leaving = useRef(false);
  const pan = useMemo(() => {
    const reset = () => {
      Animated.spring(dy, {
        toValue: 0,
        overshootClamping: true,
        useNativeDriver: true,
      }).start();
    };
    const finish = (action: keyof PanelActions) => {
      if (leaving.current) return;
      const run = gestures.current[action];
      if (!run) return reset();
      leaving.current = true;
      Animated.timing(dy, {
        toValue: action === 'older' ? 122 : -122,
        duration: still ? 0 : 175,
        useNativeDriver: true,
      }).start(({ finished }) => {
        leaving.current = false;
        if (finished) run();
        dy.setValue(0);
      });
    };
    let direction: keyof PanelActions | undefined;
    const responder = PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => {
        if (leaving.current || g.numberActiveTouches !== 1) return false;
        const actions = gestures.current;
        const { offset, view, content: total } = scroll.current;
        direction = panelDirection(
          g.dx,
          g.dy,
          !!actions.older && !(nativePull && total > view + 1),
          !!actions.clearPanel &&
            (inverted ? offset <= 2 : offset + view >= total - 2),
        );
        return !!direction;
      },
      onPanResponderMove: (_, g) => {
        const travel =
          direction === 'clearPanel' ? Math.min(0, g.dy) : Math.max(0, g.dy);
        dy.setValue(Math.min(112, Math.max(-112, travel * 0.6)));
      },
      onPanResponderTerminate: reset,
      onPanResponderRelease: (_, g) => {
        const distance = direction === 'clearPanel' ? -g.dy : g.dy;
        const velocity = direction === 'clearPanel' ? -g.vy : g.vy;
        if (direction && (distance > 70 || (velocity > 0.7 && distance > 36)))
          finish(direction);
        else reset();
      },
    });
    return { ...responder, finish };
  }, [dy, nativePull, still, inverted]);
  const handlers = {
    ...pan.panHandlers,
    onTouchStart: () => {
      const { offset, view, content: total } = scroll.current;
      const bottom = inverted ? offset <= 2 : offset + view >= total - 2;
      gestures.current = {
        older: offset < 2 ? older : undefined,
        clearPanel: view > 0 && bottom ? clearPanel : undefined,
      };
    },
  };
  const motion = !still && {
    opacity: dy.interpolate({
      inputRange: [-122, 0, 122],
      outputRange: [0, 1, 0],
    }),
    transform: [{ translateY: dy }],
  };
  return {
    handlers,
    motion,
    pan,
    scroll,
    gestures,
    nativePull,
    longPage,
    setLongPage,
  };
}

export function Panel({
  older,
  clearPanel,
  children,
}: PanelActions & { children: React.ReactNode }) {
  const s = styles(),
    c = useColors();
  const {
    handlers,
    motion,
    pan,
    scroll,
    gestures,
    nativePull,
    longPage,
    setLongPage,
  } = usePanelMotion(older, clearPanel);
  return (
    <PanelRoot style={s.flex} {...handlers}>
      <Animated.View style={[s.flex, motion]}>
        <ScrollView
          removeClippedSubviews={false}
          refreshControl={
            nativePull ? (
              <RefreshControl
                refreshing={false}
                enabled={!!older && longPage}
                colors={[c.accent]}
                progressBackgroundColor={c.bg.paper}
                onRefresh={() => pan.finish('older')}
              />
            ) : undefined
          }
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          overScrollMode="never"
          scrollEnabled={longPage}
          bounces={!nativePull && longPage}
          onScrollEndDrag={e => {
            if (nativePull) return;
            const { contentOffset, layoutMeasurement, contentSize } =
              e.nativeEvent;
            if (
              gestures.current.clearPanel &&
              contentOffset.y + layoutMeasurement.height >
                contentSize.height + 48
            )
              pan.finish('clearPanel');
            if (gestures.current.older && contentOffset.y < -48)
              pan.finish('older');
          }}
          style={s.flex}
          contentContainerStyle={s.center}
          onLayout={e => {
            scroll.current.view = e.nativeEvent.layout.height;
            setLongPage(scroll.current.content > scroll.current.view + 1);
          }}
          onContentSizeChange={(_, h) => {
            scroll.current.content = h;
            setLongPage(h > scroll.current.view + 1);
          }}
          scrollEventThrottle={16}
          onScroll={e => {
            scroll.current.offset = e.nativeEvent.contentOffset.y;
          }}
        >
          {children}
        </ScrollView>
      </Animated.View>
    </PanelRoot>
  );
}

export const Stage = memo(function StageView({
  older,
  clearPanel,
  ...props
}: Props) {
  return (
    <Panel older={older} clearPanel={clearPanel}>
      <TurnContent {...props} />
    </Panel>
  );
});

type StreamProps = Actions & {
  clearPanel: () => void;
  data: Turn[];
  token: string;
  more: boolean;
  loading: boolean;
  older: () => void;
  activeId?: number;
  partial: string;
};
export const History = memo(function HistoryView({
  data,
  clearPanel,
  token,
  more,
  loading,
  older,
  activeId,
  partial,
  ...actions
}: StreamProps) {
  const s = styles();
  // In the inverted stream, offset zero is the latest message.
  const { handlers, motion, scroll, gestures, pan } = usePanelMotion(
    undefined,
    clearPanel,
    true,
  );
  const list = useRef<FlatList<Turn>>(null);
  const entry = useRef({ height: 0, first: 0, settled: false });
  const position = () => {
    const anchor = entry.current;
    if (anchor.settled || !anchor.height || !anchor.first) return;
    // A pull starts at the beginning of the current answer, with earlier turns
    // immediately above it. Once the user moves, never reposition on updates.
    anchor.settled = true;
    scroll.current.offset = Math.max(0, anchor.first - anchor.height * 0.58);
    list.current?.scrollToOffset({
      offset: scroll.current.offset,
      animated: false,
    });
  };
  return (
    <PanelRoot style={s.flex} inverted {...handlers}>
      <Animated.View style={[s.flex, motion]}>
        <Enter lift={-36} style={s.flex}>
          <FlatList
            ref={list}
            inverted
            data={data}
            keyExtractor={turn => String(turn.id)}
            accessibilityLabel="对话记录"
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
            initialNumToRender={5}
            maxToRenderPerBatch={4}
            windowSize={7}
            onLayout={e => {
              scroll.current.view = entry.current.height =
                e.nativeEvent.layout.height;
              position();
            }}
            scrollEventThrottle={16}
            onScroll={e => {
              scroll.current.offset = e.nativeEvent.contentOffset.y;
            }}
            onScrollEndDrag={e => {
              if (
                Platform.OS === 'ios' &&
                gestures.current.clearPanel &&
                e.nativeEvent.contentOffset.y < -48
              )
                pan.finish('clearPanel');
            }}
            onScrollBeginDrag={() => {
              entry.current.settled = true;
            }}
            onEndReached={more && !loading ? older : undefined}
            onEndReachedThreshold={0.85}
            renderItem={({ item, index }) => (
              <View
                style={s.streamRow}
                onLayout={
                  index === 0
                    ? e => {
                        entry.current.first = e.nativeEvent.layout.height;
                        position();
                      }
                    : undefined
                }
              >
                <TurnContent
                  turn={item}
                  token={token}
                  history
                  working={activeId === item.id}
                  partial={activeId === item.id ? partial : ''}
                  fresh={false}
                  fromVoice={false}
                  {...actions}
                />
              </View>
            )}
            ListFooterComponent={
              loading ? (
                <Text style={s.loading}>正在加载更早的消息…</Text>
              ) : more ? (
                <Pressable onPress={older} accessibilityRole="button">
                  <Text style={s.loading}>加载更早的消息</Text>
                </Pressable>
              ) : null
            }
          />
        </Enter>
      </Animated.View>
    </PanelRoot>
  );
});

function TurnContent({
  turn,
  token,
  focus,
  spot,
  working,
  partial,
  fresh,
  fromVoice,
  open,
  download,
  choose,
  history,
}: Props) {
  const s = styles();
  const c = useColors();
  const still = useStill();
  const { height } = useWindowDimensions();

  const q = turn.question;
  const replies = turn.answers.length
    ? turn.answers
    : partial
    ? [{ id: 0, role: 'bot' as const, content: partial, created: 0 } as Message]
    : [];
  const one = replies.length === 1;
  const entered = useRef(fromVoice).current;
  const startFresh = useRef(fresh).current;
  const pending = !replies.length && working;
  const card = (m: Message) => (
    <FileCard item={m} open={() => open(m)} action={() => download(m)} />
  );
  return (
    <View style={s.body}>
      {q && (
        <Enter
          lift={entered ? Math.min(345, height * 0.34) : 12}
          skip={history}
          style={[s.question, history && s.streamQuestion]}
        >
          {!!content(q) && (
            <Text style={[s.prompt, history && s.streamPrompt]} selectable>
              {content(q)}
            </Text>
          )}
          {!!q.fileId && card(q)}
        </Enter>
      )}
      {pending && (
        <Enter style={s.pending} delay={entered ? 260 : 0}>
          <Glow size={62} active />
        </Enter>
      )}
      {presentation(replies).map(({ message: m, photos }, i) => {
        const copy = content(m);
        const lead =
          !!copy && copy.length <= 220 && !/[\n]|https?:|[*#`]/.test(copy);
        const simple =
          !history &&
          one &&
          !m.canvas &&
          !m.surface &&
          !m.fileId &&
          copy.length < 60 &&
          m.id !== 0 &&
          !partial;
        const reveal = (fresh || startFresh) && !still;
        return (
          <View key={i} style={s.answer}>
            {m.role === 'system' ? (
              <Text selectable style={s.prompt}>
                {copy}
              </Text>
            ) : copy ? (
              <Ink animate={reveal}>
                {lead ? (
                  <Text
                    selectable
                    style={history ? s.streamLead : simple ? s.simple : s.lead}
                  >
                    {copy}
                  </Text>
                ) : (
                  <Answer content={copy} animate={false} />
                )}
              </Ink>
            ) : null}
            {m.canvas && (
              <Canvas
                fresh={reveal}
                token={token}
                blocks={m.canvas}
                focus={focus}
                spot={spot}
                choose={choose}
              />
            )}
            {m.surface && (
              <Enter delay={240} skip={history}>
                <Surface messages={m.surface} choose={choose} />
              </Enter>
            )}
            {!m.surface &&
              m.options?.map((o, n) => (
                <Pressable
                  key={n}
                  style={s.option}
                  onPress={() => choose(o.label)}
                >
                  <Text style={s.label}>
                    {o.label}
                    {o.hint ? '  ' + o.hint : ''}
                  </Text>
                  <ArrowUpRight color={c.accent} size={16} />
                </Pressable>
              ))}
            {photos ? (
              <View style={copy ? s.afterLead : undefined}>
                <Gallery
                  items={photos}
                  token={token}
                  open={open}
                  download={download}
                />
              </View>
            ) : (
              !!m.fileId && card(m)
            )}
          </View>
        );
      })}
      {!!turn.answers.length && <PlaceActions turn={turn} choose={choose} />}
    </View>
  );
}
const styles = makeStyles(c => ({
  flex: { flex: 1 },
  streamRow: {
    paddingVertical: 20,
    borderBottomWidth: 1,
    borderBottomColor: c.border.default,
    marginHorizontal: 3,
  },
  streamQuestion: { marginBottom: 11, alignItems: 'flex-end' },
  streamPrompt: {
    fontSize: 15,
    lineHeight: 23,
    color: c.content.muted,
    textAlign: 'right',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 18,
    backgroundColor: c.glass,
    overflow: 'hidden',
    maxWidth: '94%',
  },
  streamLead: { fontSize: 17, lineHeight: 27, color: c.content.primary },
  loading: {
    padding: 18,
    textAlign: 'center',
    fontSize: 13,
    color: c.content.muted,
  },
  center: { flexGrow: 1, justifyContent: 'center', paddingVertical: 23 },
  body: {
    width: '100%',
    paddingHorizontal: 23,
    maxWidth: 640,
    alignSelf: 'center',
  },
  question: { marginBottom: 21, alignSelf: 'stretch', gap: 8 },
  prompt: {
    color: c.content.muted,
    fontSize: 14,
    lineHeight: 22,
    textAlign: 'center',
    opacity: 0.86,
  },
  pending: { alignItems: 'center' },
  answer: { paddingVertical: 4 },
  afterLead: { marginTop: 14 },
  lead: {
    fontSize: 20,
    lineHeight: 32,
    letterSpacing: 0.15,
    color: c.content.primary,
    fontWeight: '500',
    includeFontPadding: false,
  },
  simple: {
    fontSize: 24,
    lineHeight: 36,
    textAlign: 'center',
    fontWeight: '500',
    color: c.content.primary,
    includeFontPadding: false,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: c.glass,
    borderRadius: 18,
    padding: 14,
    marginTop: 10,
  },
  label: { fontSize: 15, lineHeight: 22, flexShrink: 1, color: c.accent },
}));
