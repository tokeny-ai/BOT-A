import { ScenePhoto } from './Scene';
import { Departures } from './Departures';
import React, { memo, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { ArrowUpRight, Expand } from 'lucide-react-native';
import {
  PreviewModal,
  PreviewControls,
  PreviewImage,
  PreviewSheet,
  PreviewStatus,
} from './Preview';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { request } from './api';
import { Enter, Spectrum, useStill } from './Aurora';
import { makeStyles, useColors } from './theme';
import { Answer } from './MotionText';

type Entry = {
  label?: string;
  from?: string;
  to?: string;
  arrival?: string;
  days?: number;
  duration?: string;
  available?: boolean;
  status?: string;
  name: string;
  note?: string;
  query?: string;
  place?: string;
  time?: string;
  value?: string;
};
export type CanvasBlock = {
  layout?: 'departures' | 'timeline' | 'tiles' | 'grid' | 'gallery';
  mood?: 'sea' | 'forest' | 'sun' | 'dusk' | 'iris' | 'rose';
  weather?: 'rain' | 'snow' | 'cloud' | 'sun' | 'night';
  checkedAt?: string;
  rideDate?: string;
  total?: number;
  type:
    | 'photos'
    | 'list'
    | 'path'
    | 'bars'
    | 'stats'
    | 'table'
    | 'choices'
    | 'text';
  title?: string;
  unit?: string;
  items?: Entry[];
  text?: string;
  headers?: string[];
  rows?: string[][];
};
type Photo = { url: string; source: string; title: string; name?: string };
type Choose = (text: string) => void;

const fade = (id: string) => (
  <LinearGradient id={id} x1="0%" y1="0%" x2="0%" y2="100%">
    <Stop stopColor="#10223F" stopOpacity={0} />
    <Stop offset="0.4" stopColor="#10223F" stopOpacity="0.1" />
    <Stop offset="1" stopColor="#09132B" stopOpacity="0.88" />
  </LinearGradient>
);

function Picture({
  compact = false,
  inline = false,
  cover = false,
  entry,
  width,
  open,
  token,
  focus,
}: {
  compact?: boolean;
  inline?: boolean;
  cover?: boolean;
  entry: Entry;
  width: number;
  open: (p: Photo) => void;
  token: string;
  focus: boolean;
}) {
  const s = styles();
  const [photos, set] = useState<Photo[]>();
  const [current, select] = useState(0);
  const [loaded, ready] = useState(false);
  const photo = photos?.[current];
  const share = React.useContext(ScenePhoto);
  useEffect(() => {
    const controller = new AbortController();
    let live = true;
    request<{ items: Photo[] }>(
      '/photos',
      token,
      { q: entry.query || entry.name },
      controller,
    )
      .then(result => {
        if (live)
          set(result.items.filter(item => /^https:\/\//i.test(item.url)));
      })
      .catch(() => {
        if (live) set([]);
      });
    return () => {
      live = false;
      controller.abort();
    };
  }, [entry.query, entry.name, token]);
  useEffect(() => {
    if (!photo || loaded) return;
    const timer = setTimeout(() => select(current + 1), 4500);
    return () => clearTimeout(timer);
  }, [photo, loaded, current]);
  const empty = photos && !photo;
  if (empty && compact) return null;
  const minimum = compact ? 96 : empty ? 70 : cover ? 128 : 150;
  const height = compact
    ? 96
    : empty
    ? undefined
    : cover
    ? Math.min(168, width * 0.43)
    : Math.min(220, width * 0.68);
  return (
    <Pressable
      disabled={!loaded || !photo}
      onPress={() => photo && open({ ...photo, name: entry.name })}
      accessibilityLabel={'查看图片 ' + entry.name}
      style={[
        s.photo,
        {
          width,
          height,
          minHeight: minimum,
        },
        compact && s.thumb,
        inline && s.inlinePhoto,
        focus && s.focus,
      ]}
    >
      {!empty && (
        <View style={StyleSheet.absoluteFill}>
          <Svg width="100%" height="100%">
            <Defs>
              <Spectrum id="under" />
            </Defs>
            <Rect
              width="100%"
              height="100%"
              fill="url(#under)"
              opacity="0.36"
            />
          </Svg>
        </View>
      )}
      {photo && (
        <Image
          key={photo.url}
          style={StyleSheet.absoluteFill}
          source={{ uri: photo.url }}
          resizeMode="cover"
          resizeMethod="resize"
          fadeDuration={420}
          onLoad={() => {
            ready(true);
            if (entry.query) share(entry.query, photo.url);
          }}
          onError={() => {
            ready(false);
            select(current + 1);
          }}
        />
      )}
      {!empty && !compact && (
        <View style={StyleSheet.absoluteFill}>
          <Svg width="100%" height="100%">
            <Defs>{fade('fade')}</Defs>
            <Rect width="100%" height="100%" fill="url(#fade)" />
          </Svg>
        </View>
      )}
      {focus && <View style={s.outline} pointerEvents="none" />}
      {loaded && !compact && (
        <View style={s.expand}>
          <Expand size={15} color="white" />
        </View>
      )}
      {!compact && (
        <View style={s.caption}>
          <Text style={[s.photoTitle, empty && s.ink]} numberOfLines={2}>
            {entry.name}
          </Text>
          {!!entry.note && (
            <Text style={[s.photoNote, empty && s.ink]} numberOfLines={2}>
              {entry.note}
            </Text>
          )}
        </View>
      )}
    </Pressable>
  );
}

function Gallery({
  indexHint,
  items,
  token,
  focus,
}: {
  items: Entry[];
  indexHint?: number;
  token: string;
  focus?: string;
}) {
  const s = styles();
  const [width, measure] = useState(0);
  const [preview, open] = useState<Photo>();
  const [index, setIndex] = useState(0);
  const list = useRef<ScrollView>(null);
  const w = Math.round(width * (items.length > 1 ? 0.865 : 1));
  const step = w + 10;
  const touched = useRef(false);
  const match = indexHint ?? items.findIndex(i => i.name === focus);
  useEffect(() => {
    if (match >= 0 && width && !touched.current) {
      list.current?.scrollTo({ x: match * step, animated: true });
      setIndex(match);
    }
  }, [step, match, width]);
  return (
    <View onLayout={e => measure(e.nativeEvent.layout.width)}>
      {width > 0 && (
        <ScrollView
          horizontal
          ref={list}
          onScrollBeginDrag={() => {
            touched.current = true;
          }}
          snapToInterval={step}
          decelerationRate="fast"
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.film}
          onMomentumScrollEnd={e =>
            setIndex(Math.round(e.nativeEvent.contentOffset.x / step))
          }
        >
          {items.map((entry, i) => (
            <Picture
              key={i}
              entry={entry}
              token={token}
              focus={i === match}
              width={w}
              open={open}
            />
          ))}
        </ScrollView>
      )}
      {items.length > 1 && (
        <View style={s.pager}>
          {items.map((_, i) => (
            <View key={i} style={[s.dot, i === index && s.chosen]} />
          ))}
        </View>
      )}
      <PhotoPreview preview={preview} close={() => open(undefined)} />
    </View>
  );
}
function PhotoPreview({
  preview,
  close,
}: {
  preview?: Photo;
  close: () => void;
}) {
  if (!preview) return null;
  return (
    <PreviewModal close={close}>
      <CanvasPhoto key={preview.url} photo={preview} close={close} />
    </PreviewModal>
  );
}

function CanvasPhoto({ photo, close }: { photo: Photo; close: () => void }) {
  const [large, setLarge] = useState(false);
  const [failed, fail] = useState(false);
  const [notice, notify] = useState('');
  const zoom = () => setLarge(v => !v);
  return (
    <PreviewSheet
      title={photo.name || photo.title || '图片'}
      detail={
        notice ||
        (photo.title !== photo.name && photo.name ? photo.title : undefined)
      }
      label="关闭图片"
      close={close}
      backdrop={failed ? undefined : photo.url}
      controls={
        <PreviewControls
          zoom={failed ? undefined : zoom}
          large={large}
          source={photo.source}
          onError={notify}
        />
      }
    >
      {failed ? (
        <PreviewStatus error="图片无法打开" retry={() => fail(false)} />
      ) : (
        <PreviewImage
          uri={photo.url}
          large={large}
          zoom={zoom}
          onError={() => fail(true)}
        />
      )}
    </PreviewSheet>
  );
}

// A query belongs to this entry alone. An unavailable photo leaves its text intact.
function InlinePhoto({ entry, token }: { entry: Entry; token: string }) {
  const [preview, open] = useState<Photo>();
  if (!entry.query) return null;
  return (
    <>
      <Picture
        key={entry.query}
        entry={entry}
        token={token}
        width={96}
        compact
        inline
        focus={false}
        open={open}
      />
      <PhotoPreview preview={preview} close={() => open(undefined)} />
    </>
  );
}

function Tiles({
  fresh,
  block,
  token,
  focus,
  indexHint,
}: {
  fresh: boolean;
  block: CanvasBlock;
  token: string;
  focus?: string;
  indexHint?: number;
}) {
  const s = styles();
  const [preview, open] = useState<Photo>();
  return (
    <View style={s.tiles}>
      {block.items?.map((entry, i) => {
        const active =
          indexHint !== undefined ? indexHint === i : entry.name === focus;
        return (
          <Enter
            key={entry.name + i}
            skip={!fresh}
            delay={150 + i * 135}
            style={[s.tile, active && s.tileOn]}
          >
            <Picture
              entry={entry}
              width={96}
              open={open}
              token={token}
              focus={false}
              compact
            />
            <View style={s.description}>
              <Text style={[s.item, active && s.on]}>{entry.name}</Text>
              {!!(entry.value || entry.time) && (
                <Text style={s.tag}>{entry.value || entry.time}</Text>
              )}
              {!!entry.note && (
                <Text selectable style={s.detail}>
                  {entry.note}
                </Text>
              )}
            </View>
          </Enter>
        );
      })}
      <PhotoPreview preview={preview} close={() => open(undefined)} />
    </View>
  );
}

function Itinerary({
  fresh,
  current,
  token,
  spot,
  focus,
}: {
  fresh: boolean;
  current: CanvasBlock;
  token: string;
  spot?: { block: number; item: number };
  focus?: string;
}) {
  const s = styles();
  const [preview, open] = useState<Photo>();
  const [width, measure] = useState(0);
  const items = current.items || [];
  const cover = items[0]?.query ? items[0] : undefined;
  const start = items[0]?.name;
  const finish = items[items.length - 1]?.name;
  const title = current.title;
  return (
    <View style={s.group} onLayout={e => measure(e.nativeEvent.layout.width)}>
      <Enter skip={!fresh} lift={6} delay={90}>
        {cover && width > 0 ? (
          <Picture
            token={token}
            width={width}
            entry={{
              ...cover,
              name: title || start || cover.name,
              note: items.length > 1 ? start + '  →  ' + finish : undefined,
            }}
            focus={false}
            open={open}
            cover
          />
        ) : (
          !!title && <Text style={s.title}>{title}</Text>
        )}
        <View style={s.stops}>
          {items.map((entry, k) => {
            const active = spot ? spot.item === k : entry.name === focus;
            return (
              <Enter
                key={k}
                skip={!fresh}
                style={s.stop}
                delay={125 + k * 100}
                lift={5}
              >
                <Text style={[s.timeSlot, active && s.on]}>
                  {entry.time || String(k + 1).padStart(2, '0')}
                </Text>
                <View style={s.axis}>
                  {k !== 0 && <View style={s.beforeStop} />}
                  {k + 1 < items.length && <View style={s.afterStop} />}
                  <View style={[s.stopDot, active && s.activeStop]} />
                </View>
                <View style={s.stopDetail}>
                  <Text selectable style={[s.item, active && s.on]}>
                    {entry.name}
                  </Text>
                  {entry !== cover && (
                    <InlinePhoto entry={entry} token={token} />
                  )}
                  {!!entry.note && (
                    <Text selectable style={s.detail}>
                      {entry.note}
                    </Text>
                  )}
                  {!!entry.value && <Text style={s.tag}>{entry.value}</Text>}
                </View>
              </Enter>
            );
          })}
        </View>
      </Enter>
      <PhotoPreview preview={preview} close={() => open(undefined)} />
    </View>
  );
}

function Measure({ ratio, delay }: { ratio: number; delay: number }) {
  const s = styles();
  const progress = useRef(new Animated.Value(0)).current;
  const still = useStill();
  useEffect(() => {
    if (still) {
      progress.setValue(1);
      return;
    }
    const move = Animated.timing(progress, {
      toValue: 1,
      delay,
      duration: 740,
      easing: Easing.bezier(0.18, 0.8, 0.3, 1),
      useNativeDriver: true,
      isInteraction: false,
    });
    move.start();
    return () => move.stop();
  }, [delay, still, progress]);
  return (
    <View style={s.track}>
      <Animated.View
        style={[
          s.fill,
          {
            width: `${ratio * 100}%`,
            transform: [{ scaleX: progress }],
          },
        ]}
      >
        {ratio > 0 && (
          <Svg width="100%" height="100%">
            <Defs>
              <Spectrum id="value" />
            </Defs>
            <Rect width="100%" height="100%" fill="url(#value)" />
          </Svg>
        )}
      </Animated.View>
    </View>
  );
}
function Values({ block }: { block: CanvasBlock }) {
  const s = styles();
  const { width } = useWindowDimensions();
  const columns = block.headers?.length || 1;
  const cell = Math.max(95, Math.floor((Math.min(width, 640) - 54) / columns));
  return (
    <ScrollView horizontal style={s.grid} showsHorizontalScrollIndicator>
      <View>
        {[block.headers || [], ...(block.rows || [])].map((row, r) => (
          <View key={r} style={[s.line, r === 0 ? s.header : s.divider]}>
            {row.map((v, i) => (
              <Text
                key={i}
                selectable
                style={[s.cell, { width: cell }, (!r || !i) && s.bold]}
              >
                {v}
              </Text>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

// A series is read left to right. The exact point remains available on touch,
// including values that are too close to distinguish by height alone.
function Series({
  items,
  unit,
  focus,
}: {
  items: Entry[];
  unit: string;
  focus?: string;
}) {
  const s = styles(),
    c = useColors();
  const [pinned, pin] = useState<number>();
  const [width, measure] = useState(0);
  const best = items.reduce(
    (max, it, i) => (Number(it.value) > Number(items[max].value) ? i : max),
    0,
  );
  const spoken = items.findIndex(it => it.name === focus);
  const chosen =
    pinned != null && items[pinned] ? pinned : spoken >= 0 ? spoken : best;
  const ref = useRef<ScrollView>(null);
  const span = Math.max(29, Math.floor(width / items.length));
  const max =
    unit === '%'
      ? Math.max(100, Number(items[best].value))
      : Math.max(1, Number(items[best].value));
  const selected = items[chosen];
  const still = useStill();
  useEffect(() => {
    if (width && pinned == null && span * items.length > width)
      ref.current?.scrollTo({
        x: Math.max(0, span * (chosen + 0.5) - width / 2),
        animated: !still,
      });
  }, [pinned, span, width, chosen, still, items.length]);
  return (
    <View style={s.plot}>
      <View style={s.legend}>
        <Text style={[s.item, s.grow]}>{selected.name}</Text>
        <Text style={s.point}>
          {selected.value}
          {unit}
        </Text>
      </View>
      <View onLayout={e => measure(e.nativeEvent.layout.width)}>
        <ScrollView horizontal ref={ref} showsHorizontalScrollIndicator={false}>
          {items.map((entry, i) => {
            const active = chosen === i;
            const color = active ? c.button : c.border.strong;
            const label = entry.name
              .replace(/^明天 /, '')
              .replace(/:00$/, '时');
            const height = Math.max(2, (Number(entry.value) / max) * 76);
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={entry.name + ' ' + entry.value + unit}
                accessibilityState={{ selected: active }}
                key={i}
                style={[s.column, { width: span }]}
                onPress={() => pin(pinned === i ? undefined : i)}
              >
                <Enter delay={100 + i * 34} lift={6} style={s.slot}>
                  <View style={[s.stem, { height, backgroundColor: color }]}>
                    {active && (
                      <Svg width="100%" height="100%">
                        <Defs>
                          <LinearGradient
                            id="beam"
                            x1="0%"
                            x2="0%"
                            y1="0%"
                            y2="100%"
                          >
                            <Stop stopColor="#59C6E3" offset={0} />
                            <Stop stopColor="#7060DE" offset={1} />
                          </LinearGradient>
                        </Defs>
                        <Rect width="100%" height="100%" fill="url(#beam)" />
                      </Svg>
                    )}
                  </View>
                </Enter>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}
                  style={[s.tick, active && s.on]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      {!!selected.note && <Text style={s.sub}>{selected.note}</Text>}
    </View>
  );
}

function Mosaic({
  fresh,
  token,
  items,
  focus,
  indexHint,
}: {
  fresh: boolean;
  token: string;
  items: Entry[];
  focus?: string;
  indexHint?: number;
}) {
  const s = styles();
  const { fontScale, width } = useWindowDimensions();
  return (
    <View style={s.mosaic}>
      {items.map((entry, n) => {
        const active =
          indexHint != null ? n === indexHint : focus === entry.name;
        return (
          <View
            key={n}
            style={[
              s.square,
              (fontScale > 1.25 ||
                width < 340 ||
                (n === items.length - 1 && n % 2 === 0)) &&
                s.wide,
              active && s.tileOn,
            ]}
          >
            <Enter skip={!fresh} delay={n * 110} lift={7}>
              <InlinePhoto entry={entry} token={token} />
              {!!entry.value && <Text style={s.tag}>{entry.value}</Text>}
              <Text style={[s.item, active && s.on]}>{entry.name}</Text>
              {!!entry.note && (
                <Text selectable style={s.detail}>
                  {entry.note}
                </Text>
              )}
            </Enter>
          </View>
        );
      })}
    </View>
  );
}
function Group({
  fresh,
  indexHint,
  block,
  token,
  focus,
  choose,
  delay,
}: {
  block: CanvasBlock;
  indexHint?: number;
  token: string;
  focus?: string;
  choose: Choose;
  fresh: boolean;
  delay: number;
}) {
  const s = styles(),
    c = useColors();
  const { type, title, items = [], unit = '' } = block;
  const top = Math.max(...items.map(i => Number(i.value) || 0), 0) || 1;
  return (
    <Enter delay={delay} style={s.group} skip={!fresh || type === 'text'}>
      {!!title && block.layout !== 'departures' && (
        <Text selectable style={s.title}>
          {title}
        </Text>
      )}
      {block.layout === 'grid' && type === 'list' ? (
        <Mosaic
          fresh={fresh}
          token={token}
          items={items}
          focus={focus}
          indexHint={indexHint}
        />
      ) : block.layout === 'departures' ? (
        <Departures block={block} indexHint={indexHint} focus={focus} />
      ) : type === 'photos' && block.layout === 'tiles' ? (
        <Tiles
          fresh={fresh}
          block={block}
          token={token}
          focus={focus}
          indexHint={indexHint}
        />
      ) : type === 'photos' ? (
        <Gallery
          indexHint={indexHint}
          items={items}
          token={token}
          focus={focus}
        />
      ) : type === 'bars' &&
        items.length >= 6 &&
        items.every(item => item.name.length <= 9) ? (
        <Series items={items} unit={unit} focus={focus} />
      ) : type === 'text' ? (
        <Answer content={block.text || ''} animate={fresh} />
      ) : type === 'table' ? (
        <Values block={block} />
      ) : type === 'choices' ? (
        <View style={s.chips}>
          {items.map((i, n) => (
            <Pressable key={n} onPress={() => choose(i.name)} style={s.chip}>
              <Text style={s.chipLabel}>{i.label || i.name}</Text>
              <ArrowUpRight size={14} color={c.accent} />
            </Pressable>
          ))}
        </View>
      ) : type === 'stats' ? (
        <View style={s.chips}>
          {items.map((i, n) => (
            <View
              key={n}
              style={[
                s.stat,
                !!block.weather && s.weatherStat,
                (indexHint !== undefined
                  ? indexHint === n
                  : focus === i.name) && s.focus,
              ]}
            >
              <Text style={s.sub}>{i.name}</Text>
              <Text
                selectable
                style={[s.figure, !!block.weather && s.weatherValue]}
              >
                {i.value}
                {unit}
              </Text>
              {!!i.note && <Text style={s.sub}>{i.note}</Text>}
            </View>
          ))}
        </View>
      ) : (
        items.map((item, j) => {
          const active =
            indexHint !== undefined ? indexHint === j : item.name === focus;
          const bar = type === 'bars';
          return (
            <Enter
              delay={delay + 65 + Math.min(j, 5) * 105}
              skip={!fresh}
              lift={8}
              key={j}
              style={[s.row, j > 0 && s.divider, active && s.focus]}
            >
              {!bar && (
                <Text style={[s.mark, type === 'path' && s.time]}>
                  {item.time || String(j + 1).padStart(2, '0')}
                </Text>
              )}
              <View style={s.grow}>
                <View style={s.line}>
                  <Text selectable style={[s.item, s.grow, active && s.on]}>
                    {item.name}
                  </Text>
                  {!!item.value && (
                    <Text selectable style={s.value}>
                      {item.value}
                      {unit}
                    </Text>
                  )}
                </View>
                {bar && (
                  <Measure
                    ratio={Number(item.value) / top}
                    delay={delay + j * 70}
                  />
                )}
                <InlinePhoto entry={item} token={token} />
                {!!item.note && (
                  <Text selectable style={s.sub}>
                    {item.note}
                  </Text>
                )}
              </View>
            </Enter>
          );
        })
      )}
    </Enter>
  );
}

export const Canvas = memo(function CanvasView({
  fresh = false,
  spot,
  blocks,
  token,
  focus,
  choose,
}: {
  fresh?: boolean;
  blocks: CanvasBlock[];
  spot?: { block: number; item: number };
  token: string;
  focus?: string;
  choose: Choose;
}) {
  const focused =
    spot?.block ??
    blocks.findIndex(b => b.items?.some(it => it.name === focus));
  return (
    <View>
      {blocks.map((block, i) => {
        if (block.layout === 'timeline')
          return (
            <Itinerary
              fresh={fresh}
              key={i}
              current={block}
              token={token}
              spot={spot?.block === i ? spot : undefined}
              focus={focused === i ? focus : undefined}
            />
          );
        return (
          <Group
            fresh={fresh}
            key={i}
            block={block}
            token={token}
            focus={focused === i ? focus : undefined}
            indexHint={spot?.block === i ? spot?.item : undefined}
            choose={choose}
            delay={Math.min(720, 180 + i * 140)}
          />
        );
      })}
    </View>
  );
});

const styles = makeStyles(c => ({
  plot: { backgroundColor: c.glass, padding: 13, borderRadius: 21, gap: 5 },
  legend: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 },
  point: {
    fontSize: 21,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    color: c.accent,
  },
  column: { alignItems: 'center', gap: 8 },
  slot: { height: 80, alignItems: 'center', justifyContent: 'flex-end' },
  stem: { borderRadius: 7, width: 14, overflow: 'hidden' },
  tick: { fontWeight: '500', fontSize: 11, color: c.content.muted },
  mosaic: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  square: {
    flexGrow: 1,
    flexBasis: '47%',
    paddingHorizontal: 14,
    paddingVertical: 15,
    borderRadius: 19,
    backgroundColor: c.glass,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.border.strong,
  },
  wide: { flexBasis: '100%' },
  tiles: { gap: 10 },
  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    padding: 9,
    backgroundColor: c.glass,
    borderRadius: 23,
    borderColor: c.rim,
    borderWidth: 1,
  },
  tileOn: { borderColor: c.accent, backgroundColor: c.bg.paper },
  thumb: { borderRadius: 16 },
  inlinePhoto: { width: '100%', marginTop: 8, marginBottom: 6, height: 122 },
  description: { flex: 1, paddingRight: 5, paddingVertical: 4 },
  detail: {
    color: c.content.muted,
    fontSize: 13.5,
    lineHeight: 21,
    marginTop: 3,
  },
  tag: { fontSize: 12, color: c.accent, marginTop: 4, fontWeight: '500' },
  stops: { marginTop: 14 },
  stop: { flexDirection: 'row', alignItems: 'stretch' },
  timeSlot: {
    width: 63,
    paddingRight: 4,
    fontSize: 13,
    lineHeight: 24,
    color: c.content.muted,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  axis: { width: 21, alignItems: 'center' },
  beforeStop: {
    position: 'absolute',
    top: 0,
    height: 12,
    width: 1.5,
    backgroundColor: c.border.strong,
  },
  afterStop: {
    position: 'absolute',
    top: 12,
    bottom: 0,
    width: 1.5,
    backgroundColor: c.border.strong,
  },
  stopDot: {
    marginTop: 7,
    width: 10,
    height: 10,
    backgroundColor: c.bg.paper,
    borderRadius: 5,
    borderColor: c.accent,
    borderWidth: 2,
  },
  activeStop: {
    backgroundColor: c.active,
    borderColor: c.bg.paper,
    width: 14,
    height: 14,
    borderRadius: 7,
    marginTop: 5,
  },
  stopDetail: { flex: 1, paddingLeft: 9, paddingBottom: 17 },
  grow: { flex: 1 },
  ink: { color: c.content.primary },
  line: { flexDirection: 'row', alignItems: 'center' },
  group: { marginTop: 21 },
  title: {
    fontSize: 17,
    lineHeight: 25,
    color: c.content.primary,
    fontWeight: '700',
    marginBottom: 9,
  },
  film: { gap: 10 },
  photo: {
    justifyContent: 'flex-end',
    backgroundColor: c.bg.overlay,
    borderRadius: 23,
    overflow: 'hidden',
  },
  outline: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 2.5,
    borderColor: c.active,
    borderRadius: 23,
  },
  expand: {
    position: 'absolute',
    right: 13,
    top: 13,
    backgroundColor: '#10203D50',
    padding: 8,
    borderRadius: 20,
  },
  pager: { alignSelf: 'center', flexDirection: 'row', gap: 4, marginTop: 10 },
  dot: {
    height: 4,
    width: 4,
    borderRadius: 3,
    backgroundColor: c.border.strong,
  },
  chosen: { width: 15, backgroundColor: c.accent },
  caption: { padding: 17, gap: 4 },
  photoTitle: { fontWeight: '700', fontSize: 20, color: 'white' },
  photoNote: { fontSize: 13, lineHeight: 20, color: '#F5F7FF' },
  header: { backgroundColor: c.bg.overlay },
  grid: { backgroundColor: c.glass, borderRadius: 16 },
  cell: { padding: 12, fontSize: 15, lineHeight: 23, color: c.content.primary },
  bold: { fontWeight: '600' },
  chips: { flexDirection: 'row', gap: 9, flexWrap: 'wrap' },
  chip: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 24,
    backgroundColor: c.glass,
    borderWidth: 1,
    borderColor: c.border.default,
    maxWidth: '100%',
  },
  chipLabel: {
    fontSize: 14,
    color: c.accent,
    fontWeight: '500',
    flexShrink: 1,
  },
  weatherStat: { minWidth: 75, flexBasis: 0, padding: 11 },
  weatherValue: { fontSize: 20 },
  stat: {
    minWidth: 102,
    flexGrow: 1,
    padding: 14,
    gap: 4,
    borderRadius: 18,
    backgroundColor: c.glass,
  },
  figure: { fontSize: 24, fontWeight: '700', color: c.content.primary },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 12,
    paddingHorizontal: 3,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.border.default,
  },
  mark: {
    fontSize: 13,
    lineHeight: 25,
    fontWeight: '600',
    width: 35,
    color: c.accent,
    fontVariant: ['tabular-nums'],
  },
  time: { width: 68, paddingRight: 10 },
  item: {
    fontSize: 17,
    lineHeight: 26,
    color: c.content.primary,
    fontWeight: '600',
  },
  sub: { fontSize: 15, lineHeight: 24, color: c.content.muted, marginTop: 3 },
  on: { color: c.accent },
  focus: { backgroundColor: c.bg.overlay, borderRadius: 15 },
  value: {
    marginLeft: 8,
    maxWidth: '55%',
    fontSize: 17,
    fontWeight: '600',
    color: c.accent,
    fontVariant: ['tabular-nums'],
  },
  track: {
    backgroundColor: c.bg.overlay,
    borderRadius: 6,
    height: 8,
    marginTop: 10,
  },
  fill: {
    transformOrigin: 'left center',
    height: 8,
    borderRadius: 6,
    overflow: 'hidden',
  },
}));
