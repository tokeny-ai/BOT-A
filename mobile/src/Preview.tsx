import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Linking,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  RefreshCw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react-native';
import { Atmosphere, Enter, Jewel, useStill } from './Aurora';
import { makeStyles, useColors } from './theme';

export function PreviewModal({
  children,
  close,
}: {
  children: React.ReactNode;
  close: () => void;
}) {
  const s = styles(),
    still = useStill();
  return (
    <Modal
      visible
      transparent
      animationType={still ? 'none' : 'fade'}
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={close}
    >
      <SafeAreaProvider style={s.base}>
        <Atmosphere empty={false} />
        {children}
      </SafeAreaProvider>
    </Modal>
  );
}

type SaveAction = { run: () => void; busy: boolean; done: boolean };
export function PreviewSheet({
  children,
  title,
  detail,
  close,
  label = '关闭预览',
  save,
  backdrop,
  controls,
}: {
  children: React.ReactNode;
  title: string;
  detail?: string;
  close: () => void;
  label?: string;
  save?: SaveAction;
  backdrop?: string;
  controls?: React.ReactNode;
}) {
  const c = useColors(),
    s = styles(),
    still = useStill();
  return (
    <>
      {!!backdrop && (
        <View pointerEvents="none" style={s.wash}>
          <Image
            style={StyleSheet.absoluteFill}
            blurRadius={18}
            resizeMethod="resize"
            resizeMode="cover"
            source={{ uri: backdrop }}
            fadeDuration={still ? 0 : 420}
          />
        </View>
      )}
      <SafeAreaView style={s.safe}>
        <View style={s.header}>
          <Pressable
            onPress={close}
            accessibilityLabel={label}
            accessibilityRole="button"
            style={({ pressed }) => [s.circle, s.glass, pressed && s.pressed]}
          >
            <ChevronLeft
              size={22}
              strokeWidth={1.8}
              color={c.content.primary}
            />
          </Pressable>
          <View style={s.titles}>
            <Text numberOfLines={1} ellipsizeMode="middle" style={s.title}>
              {title}
            </Text>
            {!!detail && (
              <Text
                accessibilityLiveRegion="polite"
                style={s.meta}
                numberOfLines={1}
              >
                {detail}
              </Text>
            )}
          </View>
          {save ? (
            <Pressable
              onPress={save.run}
              accessibilityRole="button"
              accessibilityLabel="保存原件"
              accessibilityState={{ busy: save.busy }}
              disabled={save.busy}
              style={({ pressed }) => [
                s.circle,
                s.save,
                (pressed || save.busy) && s.pressed,
              ]}
            >
              <Jewel size={44} />
              {save.done ? (
                <Check color={c.inverse} size={20} />
              ) : (
                <Download color={c.inverse} size={19} strokeWidth={1.9} />
              )}
            </Pressable>
          ) : (
            <View style={s.circle} />
          )}
        </View>
        <View style={s.body}>{children}</View>
        {controls}
      </SafeAreaView>
    </>
  );
}

type Pager = {
  index: number;
  count: number;
  select: (page: number) => void;
  unit?: string;
};
type Controls = {
  large?: boolean;
  zoom?: () => void;
  pager?: Pager;
  source?: string;
  onError?: (message: string) => void;
};

export function PreviewControls({
  large,
  zoom,
  pager,
  source,
  onError,
}: Controls) {
  const s = styles(),
    c = useColors();
  const link =
    source && /^https?:\/\/[^/?#\s]+(?:[/?#]|$)/i.test(source)
      ? source
      : undefined;
  const pages = pager && pager.count > 1 ? pager : undefined;
  if (!zoom && !pages && !link) return null;
  const color = c.content.primary;
  return (
    <Enter lift={9} style={[s.tools, s.glass]}>
      {zoom && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="切换缩放"
          accessibilityState={{ expanded: large }}
          onPress={zoom}
          style={({ pressed }) => [s.tool, pressed && s.pressed]}
        >
          {large ? (
            <ZoomOut size={20} strokeWidth={1.7} color={color} />
          ) : (
            <ZoomIn size={20} strokeWidth={1.7} color={color} />
          )}
          {!pages && <Text style={s.label}>{large ? '还原' : '放大'}</Text>}
        </Pressable>
      )}
      {zoom && (pages || link) ? <View style={s.rule} /> : null}
      {pages && (
        <View style={s.nav}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="上一页"
            disabled={!pages.index}
            style={({ pressed }) => [s.tool, pressed && s.pressed]}
            onPress={() => pages.select(pages.index - 1)}
          >
            <ChevronLeft
              size={20}
              color={pages.index ? color : c.border.strong}
            />
          </Pressable>
          <Text
            accessibilityLiveRegion="polite"
            style={s.pageNumber}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {pages.unit}
            {pages.index + 1}
            <Text style={s.count}> / {pages.count}</Text>
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="下一页"
            disabled={pages.index + 1 >= pages.count}
            style={({ pressed }) => [s.tool, pressed && s.pressed]}
            onPress={() => pages.select(pages.index + 1)}
          >
            <ChevronRight
              size={20}
              color={pages.index + 1 < pages.count ? color : c.border.strong}
            />
          </Pressable>
        </View>
      )}
      {link && pages && <View style={s.rule} />}
      {link && (
        <Pressable
          style={({ pressed }) => [s.tool, pressed && s.pressed]}
          accessibilityLabel="打开图片来源"
          accessibilityRole="link"
          onPress={() =>
            Linking.openURL(link).catch(() => onError?.('无法打开来源'))
          }
        >
          {!pages && <Text style={s.label}>来源</Text>}
          <ArrowUpRight size={20} color={color} strokeWidth={1.7} />
        </Pressable>
      )}
    </Enter>
  );
}

export function PreviewStatus({
  error,
  retry,
}: {
  error?: string;
  retry?: () => void;
}) {
  const s = styles(),
    c = useColors();
  return (
    <View style={s.center}>
      {error ? (
        <>
          <Text style={s.error}>{error}</Text>
          {retry && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="重新加载"
              onPress={retry}
              style={[s.tool, s.glass]}
            >
              <RefreshCw size={16} color={c.accent} />
              <Text style={s.label}>重新加载</Text>
            </Pressable>
          )}
        </>
      ) : (
        <Enter style={[s.skeleton, s.glass]} lift={4}>
          <View style={s.line} />
          <View style={[s.line, s.short]} />
          <View style={[s.line, s.half]} />
        </Enter>
      )}
    </View>
  );
}

// Keep the frame on the bounds of the original. Never crop a page or a panorama.
export function fitImage(
  width: number,
  height: number,
  aspect: number,
  large: boolean,
) {
  const w = Math.min(width, height * aspect);
  const scale = large ? Math.max(2, Math.min(4, width / Math.max(w, 1))) : 1;
  return { width: w * scale, height: (w * scale) / aspect };
}
export function PreviewImage({
  uri,
  aspect,
  large,
  zoom,
  pager,
  onError,
  paper = false,
}: {
  uri: string;
  aspect?: number;
  large: boolean;
  zoom: () => void;
  pager?: Pager;
  onError: () => void;
  paper?: boolean;
}) {
  const s = styles(),
    still = useStill();
  const [box, measure] = useState({ width: 0, height: 0 });
  const horizontal = useRef<ScrollView>(null);
  const vertical = useRef<ScrollView>(null);
  const [ratio, setRatio] = useState(aspect);
  const [loaded, show] = useState(false);
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!loaded) return;
    if (still) {
      fade.setValue(1);
      return;
    }
    const a = Animated.timing(fade, {
      toValue: 1,
      duration: 250,
      useNativeDriver: true,
      isInteraction: false,
    });
    a.start();
    return () => a.stop();
  }, [fade, loaded, still]);
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) =>
          !large &&
          !!pager &&
          pager.count > 1 &&
          Math.abs(g.dx) > 14 &&
          Math.abs(g.dx) > 1.5 * Math.abs(g.dy),
        onPanResponderRelease: (_, g) => {
          if (!pager || Math.abs(g.dx) < 42) return;
          const next = pager.index + (g.dx < 0 ? 1 : -1);
          if (next >= 0 && next < pager.count) pager.select(next);
        },
      }),
    [pager, large],
  );
  const size = fitImage(
    Math.max(1, box.width - 32),
    Math.max(1, box.height - 24),
    ratio || 1,
    large,
  );
  const round = paper ? 11 : Math.min(24, size.height / 9, size.width / 9);
  return (
    <View
      style={s.frame}
      onLayout={({ nativeEvent: { layout } }) =>
        measure({ width: layout.width, height: layout.height })
      }
      {...swipe.panHandlers}
    >
      {!!box.width && !!box.height && (
        <ScrollView
          key={String(large)}
          ref={horizontal}
          onContentSizeChange={width => {
            if (large && width > box.width)
              horizontal.current?.scrollTo({
                x: (width - box.width) / 2,
                animated: false,
              });
          }}
          horizontal
          scrollEnabled={large}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.pan}
        >
          <ScrollView
            ref={vertical}
            onContentSizeChange={(_, height) => {
              if (large && !paper && (ratio ?? 1) > 0.4 && height > box.height)
                vertical.current?.scrollTo({
                  y: (height - box.height) / 2,
                  animated: false,
                });
            }}
            style={{ width: Math.max(box.width, size.width + 32) }}
            scrollEnabled={large}
            contentContainerStyle={s.pan}
            nestedScrollEnabled
            showsVerticalScrollIndicator={false}
          >
            <Animated.View
              style={[s.shadow, size, { borderRadius: round, opacity: fade }]}
            >
              <Pressable
                accessibilityRole="imagebutton"
                accessibilityLabel={large ? '还原显示' : '放大查看'}
                onPress={zoom}
                style={StyleSheet.absoluteFill}
              >
                <Image
                  source={{ uri }}
                  resizeMode="contain"
                  fadeDuration={0}
                  onLoad={e => {
                    const { width, height } = e.nativeEvent.source;
                    if (!aspect)
                      setRatio(width > 0 && height > 0 ? width / height : 1);
                    show(true);
                  }}
                  onError={onError}
                  style={[StyleSheet.absoluteFill, { borderRadius: round }]}
                />
              </Pressable>
            </Animated.View>
          </ScrollView>
        </ScrollView>
      )}
      {!loaded && (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <PreviewStatus />
        </View>
      )}
    </View>
  );
}

const styles = makeStyles(c => ({
  base: { flex: 1, backgroundColor: c.bg.base },
  safe: { flex: 1 },
  wash: { ...StyleSheet.absoluteFillObject, opacity: 0.105 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 17,
    paddingTop: 8,
    paddingBottom: 10,
    gap: 12,
    width: '100%',
    maxWidth: 840,
    alignSelf: 'center',
  },
  glass: {
    backgroundColor: c.glass,
    borderWidth: 1,
    borderColor: c.rim,
    boxShadow: '0 7px 22px ' + c.shadow,
  },
  circle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  save: { boxShadow: '0 6px 15px #625FE72A' },
  titles: { flex: 1, gap: 3 },
  title: {
    fontSize: 17,
    fontWeight: '600',
    color: c.content.primary,
    textAlign: 'center',
    lineHeight: 23,
  },
  meta: {
    fontSize: 12,
    color: c.content.muted,
    lineHeight: 17,
    textAlign: 'center',
  },
  body: { flex: 1, paddingBottom: 10 },
  pressed: { opacity: 0.58, transform: [{ scale: 0.96 }] },
  tools: {
    maxWidth: '96%',
    flexDirection: 'row',
    alignSelf: 'center',
    alignItems: 'center',
    marginTop: 5,
    marginBottom: 15,
    borderRadius: 32,
    paddingHorizontal: 7,
    paddingVertical: 5,
  },
  tool: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 11,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 7,
    borderRadius: 22,
  },
  label: { fontSize: 14, fontWeight: '500', color: c.content.primary },
  nav: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  pageNumber: {
    minWidth: 54,
    flexShrink: 1,
    fontSize: 15,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    color: c.content.primary,
  },
  count: { color: c.content.muted, fontWeight: '400' },
  rule: {
    height: 18,
    width: StyleSheet.hairlineWidth,
    backgroundColor: c.border.strong,
    marginHorizontal: 4,
  },
  frame: { flex: 1, overflow: 'hidden' },
  pan: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 6,
  },
  shadow: { boxShadow: '0 10px 26px ' + c.shadow },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 28,
  },
  error: {
    fontSize: 15,
    lineHeight: 23,
    textAlign: 'center',
    color: c.content.muted,
  },
  skeleton: {
    width: '92%',
    maxWidth: 460,
    padding: 24,
    gap: 14,
    borderRadius: 24,
  },
  line: { height: 12, borderRadius: 6, backgroundColor: c.bg.overlay },
  short: { width: '78%' },
  half: { width: '44%' },
}));
