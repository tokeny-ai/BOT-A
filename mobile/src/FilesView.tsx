import React, { useEffect, useState } from 'react';
import {
  FlatList,
  Image,
  Pressable,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  Download,
  FileText,
  FileSpreadsheet,
  FileCode2,
  Image as ImageIcon,
  Presentation,
  Search,
  X,
} from 'lucide-react-native';
import { Buffer } from 'buffer';
import { fileData } from './files';
import { request, type Page as PageList, type Message } from './api';
import { bytesLabel, suffix } from './fileTypes';
import { makeStyles, useColors } from './theme';
import { Enter } from './Aurora';
import { imageTypes } from './FilePreview';
import { PreviewModal, PreviewSheet, PreviewStatus } from './Preview';
export { FilePreview, type PreviewTarget } from './FilePreview';

type FileItem = { name?: string; size?: number; data?: string };
function appearance(ext: string) {
  if (['csv', 'tsv', 'xlsx'].includes(ext))
    return { Icon: FileSpreadsheet, tint: '#198665' };
  if (imageTypes.includes(ext)) return { Icon: ImageIcon, tint: '#487FCB' };
  if (ext === 'pptx') return { Icon: Presentation, tint: '#D46D39' };
  if (ext === 'json') return { Icon: FileCode2, tint: '#9062CB' };
  return { Icon: FileText, tint: ext === 'pdf' ? '#DC535B' : '#596CDA' };
}
export function FileCard({
  item,
  open,
  action,
  remove = false,
  wide = false,
  thumbnail,
}: {
  item: FileItem;
  open: () => void;
  action: () => void;
  remove?: boolean;
  wide?: boolean;
  thumbnail?: string;
}) {
  const { width } = useWindowDimensions();
  const styles = useStyle(),
    c = useColors(),
    ext = suffix(item.name);
  const { Icon, tint } = appearance(ext);
  return (
    <View
      style={[
        styles.card,
        wide
          ? styles.fillWidth
          : { width: Math.min(316, width * (remove ? 0.91 : 0.86) - 62) },
      ]}
    >
      <Pressable
        style={styles.open}
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={'预览 ' + item.name}
      >
        <View style={[styles.badge, { backgroundColor: tint + '16' }]}>
          {thumbnail ? (
            <Image
              source={{ uri: thumbnail }}
              style={styles.thumb}
              resizeMode="cover"
              resizeMethod="resize"
            />
          ) : (
            <Icon size={23} color={tint} strokeWidth={1.7} />
          )}
        </View>
        <View style={styles.flex}>
          <Text numberOfLines={2} ellipsizeMode="middle" style={styles.title}>
            {wide ? item.name?.replace(/\.[^.]+$/, '') : item.name}
          </Text>
          <Text style={styles.note}>
            {ext.toUpperCase()} ·{' '}
            {bytesLabel(
              item.size ?? Buffer.byteLength(item.data || '', 'base64'),
            )}
          </Text>
        </View>
      </Pressable>
      <Pressable
        onPress={action}
        accessibilityRole="button"
        accessibilityLabel={remove ? '移除附件' : '保存文件'}
        style={[styles.icon, styles.action]}
      >
        {remove ? (
          <X size={17} color={c.content.muted} />
        ) : (
          <Download color={c.content.muted} size={18} strokeWidth={1.7} />
        )}
      </Pressable>
    </View>
  );
}

type LibraryProps = {
  token: string;
  close: () => void;
  open: (m: Message, data?: string) => void;
  download: (m: Message, data?: string) => void;
};
function LibraryRow({
  item,
  token,
  open,
  download,
}: { item: Message } & Omit<LibraryProps, 'close'>) {
  const [data, set] = useState<string>();
  const { fileId, size, name, mime } = item;
  useEffect(() => {
    // The file service returns originals. Only fetch small pictures in mounted rows.
    if (
      !fileId ||
      !size ||
      size > 1024 * 1024 ||
      !imageTypes.includes(suffix(name))
    )
      return;
    const abort = new AbortController();
    fileData(token, { fileId }, abort)
      .then(bytes => {
        if (!abort.signal.aborted) set(bytes);
      })
      .catch(() => {});
    return () => abort.abort();
  }, [fileId, size, name, token]);
  return (
    <FileCard
      item={item}
      wide
      thumbnail={
        data ? 'data:' + (mime || 'image/jpeg') + ';base64,' + data : undefined
      }
      open={() => open(item, data)}
      action={() => download(item, data)}
    />
  );
}
export function FileLibrary({ token, close, open, download }: LibraryProps) {
  const [list, setList] = useState<Message[]>([]);
  const [query, setQuery] = useState('');
  const [before, setBefore] = useState<number>();
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [retry, again] = useState(0);
  const s = useStyle(),
    c = useColors();
  useEffect(() => {
    const abort = new AbortController();
    setBusy(true);
    setError('');
    const timer = setTimeout(
      () => {
        request<PageList>(
          '/files?q=' +
            encodeURIComponent(query.trim()) +
            (before ? '&before=' + before : ''),
          token,
          undefined,
          abort,
        )
          .then(data => {
            if (abort.signal.aborted) return;
            setList(prev => (before ? [...prev, ...data.items] : data.items));
            setMore(data.more);
          })
          .catch(() => {
            if (!abort.signal.aborted) setError('文件列表加载失败，点此重试');
          })
          .finally(() => {
            if (!abort.signal.aborted) setBusy(false);
          });
      },
      query && !before ? 220 : 0,
    );
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [query, before, token, retry]);
  const search = (value: string) => {
    setList([]);
    setBefore(undefined);
    setQuery(value);
    setBusy(true);
  };
  return (
    <PreviewModal close={close}>
      <PreviewSheet title="我的文件" close={close} label="关闭文件列表">
        <Enter style={s.shelf} lift={7}>
          <View style={s.filter}>
            <Search color={c.content.muted} size={18} strokeWidth={1.7} />
            <TextInput
              accessibilityLabel="搜索文件"
              style={s.input}
              placeholder="搜索文件名或格式"
              placeholderTextColor={c.content.muted}
              maxLength={100}
              autoCapitalize="none"
              autoCorrect={false}
              value={query}
              onChangeText={search}
              returnKeyType="search"
            />
            {!!query && (
              <Pressable
                accessibilityLabel="清空搜索"
                accessibilityRole="button"
                style={s.icon}
                onPress={() => search('')}
              >
                <X size={17} color={c.content.muted} />
              </Pressable>
            )}
          </View>
          {busy && !list.length ? (
            <PreviewStatus />
          ) : (
            <FlatList
              data={list}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              keyExtractor={item => item.fileId!}
              contentContainerStyle={s.library}
              showsVerticalScrollIndicator={false}
              initialNumToRender={6}
              maxToRenderPerBatch={3}
              windowSize={3}
              renderItem={({ item }) => (
                <LibraryRow
                  item={item}
                  token={token}
                  open={open}
                  download={download}
                />
              )}
              ListFooterComponent={
                error ? (
                  <Pressable style={s.center} onPress={() => again(n => n + 1)}>
                    <Text style={s.body}>{error}</Text>
                  </Pressable>
                ) : more ? (
                  <Pressable
                    disabled={busy}
                    style={s.center}
                    onPress={() => setBefore(list.at(-1)?.id)}
                  >
                    <Text style={s.body}>
                      {busy ? '正在加载…' : '更早的文件'}
                    </Text>
                  </Pressable>
                ) : list.length ? null : (
                  <View style={s.center}>
                    <Text style={s.body}>
                      {query ? '没有匹配的文件' : '还没有文件'}
                    </Text>
                  </View>
                )
              }
            />
          )}
        </Enter>
      </PreviewSheet>
    </PreviewModal>
  );
}

const useStyle = makeStyles(c => ({
  flex: { flex: 1 },
  fillWidth: { width: '100%' },
  shelf: { flex: 1, width: '100%', maxWidth: 650, alignSelf: 'center' },
  filter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 17,
    paddingRight: 6,
    marginHorizontal: 17,
    marginVertical: 10,
    borderRadius: 27,
    backgroundColor: c.glass,
    borderWidth: 1,
    borderColor: c.rim,
    boxShadow: '0 6px 20px ' + c.shadow,
  },
  input: {
    flex: 1,
    height: 50,
    padding: 0,
    fontSize: 15,
    color: c.content.primary,
  },
  library: { paddingHorizontal: 17, paddingBottom: 24, paddingTop: 6 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: c.glass,
    borderWidth: 1,
    borderColor: c.rim,
    borderRadius: 22,
    padding: 7,
    marginVertical: 5,
    maxWidth: '100%',
    boxShadow: '0 5px 17px ' + c.shadow,
  },
  open: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    padding: 4,
    flex: 1,
  },
  badge: {
    width: 48,
    height: 48,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumb: { width: 48, height: 48 },
  title: {
    fontWeight: '500',
    fontSize: 15,
    lineHeight: 22,
    color: c.content.primary,
  },
  note: { fontSize: 12, lineHeight: 17, color: c.content.muted, marginTop: 3 },
  icon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  action: { borderRadius: 22 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 26,
  },
  body: { fontSize: 14, lineHeight: 22, color: c.content.muted },
}));
