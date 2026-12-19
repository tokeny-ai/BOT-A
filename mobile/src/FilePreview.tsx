import React, { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  NativeModules,
  Pressable,
  ScrollView,
  Text,
  View,
  StyleSheet,
} from 'react-native';
import { ChevronDown, ChevronUp, TextAlignStart } from 'lucide-react-native';
import { Buffer } from 'buffer';
import FS from 'react-native-fs';
import { type AlbumPhoto, photoSource } from './photos';
import { fileData, saveFile, cancelled } from './files';
import { requestId, type Message } from './api';
import { bytesLabel, cleanText, parseSheet, suffix } from './fileTypes';
import { useColors, makeStyles, font } from './theme';
import { MarkdownContent } from './components/MarkdownContent';
import { Enter } from './Aurora';
import {
  PreviewModal,
  PreviewControls,
  PreviewImage,
  PreviewSheet,
  PreviewStatus,
} from './Preview';

type FileItem = { name?: string; size?: number; data?: string };
export type PreviewTarget = {
  item: FileItem;
  message?: Message;
  album?: AlbumPhoto[];
};
export const imageTypes = ['jpg', 'jpeg', 'png', 'webp'];
const officeTypes = ['docx', 'pptx', 'xlsx'];
type Section = { slide?: number; title: string; body: string };
type Doc = { sections: Section[]; clipped?: boolean };
type Page = { count: number; aspect: number; data: string };
type NativeDoc = {
  slide: (name: string, id: number) => Promise<Page>;
  page: (name: string, index: number) => Promise<Page>;
  office: (name: string, kind: string) => Promise<Doc>;
};
const reader = NativeModules.PersonalPreview as NativeDoc | undefined;
function Table({ body, ext }: { body: string; ext: string }) {
  const s = useStyle();
  const { rows, clipped } = useMemo(
    () => parseSheet(body, ext === 'csv' ? ',' : '\t'),
    [body, ext],
  );
  const cols = Math.max(1, ...rows.map(r => r.length));
  const [width, measure] = useState(0);
  // Fit compact tables to the page. Keep wider sheets readable by scrolling.
  const columnWidth = Math.max(96, Math.floor((width - 6) / cols));
  return (
    <Enter lift={7} style={[s.flex, s.paper, s.table]}>
      {clipped && (
        <Text style={s.note}>只显示部分单元格，完整内容请保存原文件。</Text>
      )}
      <ScrollView
        horizontal
        onLayout={e => measure(e.nativeEvent.layout.width)}
        contentContainerStyle={s.tableWrap}
        showsHorizontalScrollIndicator={false}
      >
        <FlatList
          data={rows}
          style={{ width: cols * columnWidth }}
          keyExtractor={(_, i) => String(i)}
          initialNumToRender={12}
          stickyHeaderIndices={[0]}
          renderItem={({ item, index }) => (
            <View
              style={[s.row, index % 2 === 0 && s.alternate, !index && s.top]}
            >
              {Array.from({ length: cols }).map((_, i) => (
                <Text
                  selectable
                  style={[s.cell, { width: columnWidth }, !index && s.bold]}
                  key={i}
                >
                  {item[i] || ''}
                </Text>
              ))}
            </View>
          )}
        />
      </ScrollView>
    </Enter>
  );
}

function SlidePage({
  name,
  id,
  body,
  large,
  zoom,
}: {
  name: string;
  id: number;
  body: string;
  large: boolean;
  zoom: () => void;
}) {
  const [slide, set] = useState<{
    data: string;
    aspect: number;
    partial?: boolean;
  } | null>();
  const [expanded, expand] = useState(true);
  const c = useColors(),
    s = useStyle();
  useEffect(() => {
    let active = true;
    if (!reader?.slide) {
      set(null);
      return;
    }
    reader
      .slide(name, id)
      .then(result => {
        if (active) set(result);
      })
      .catch(() => {
        if (active) set(null);
      });
    return () => {
      active = false;
    };
  }, [name, id]);
  if (slide === undefined) return <PreviewStatus />;
  const notes = !!body.trim();
  const detail =
    slide === null
      ? '本页仅支持文字预览'
      : slide.partial
      ? '部分版式 · 完整内容请查看原件'
      : '本页文字';
  return (
    <View style={s.flex}>
      {slide && (
        <PreviewImage
          paper
          uri={'data:image/jpeg;base64,' + slide.data}
          aspect={slide.aspect}
          large={large}
          zoom={zoom}
          onError={() => set(null)}
        />
      )}
      {(!slide || (!large && (notes || slide.partial))) && (
        <Enter
          lift={5}
          style={[s.paper, s.notes, slide ? s.notesLimit : s.flex]}
        >
          <Pressable
            disabled={!slide || !notes}
            accessibilityRole="button"
            accessibilityState={{ expanded: expanded || !slide }}
            onPress={() => expand(!expanded)}
            style={s.summary}
          >
            <TextAlignStart color={c.content.muted} size={16} />
            <Text style={[s.note, s.flex]}>{detail}</Text>
            {!!slide &&
              notes &&
              (expanded ? (
                <ChevronDown size={17} color={c.content.muted} />
              ) : (
                <ChevronUp size={17} color={c.content.muted} />
              ))}
          </Pressable>
          {(!slide || expanded) && (
            <ScrollView contentContainerStyle={s.transcript}>
              <Text selectable style={s.body}>
                {body || '本页没有可提取的文字'}
              </Text>
            </ScrollView>
          )}
        </Enter>
      )}
    </View>
  );
}

type FileProps = { target: PreviewTarget; token: string; close: () => void };
export function FilePreview({ target, token, close }: FileProps) {
  const { album, message } = target;
  const [index, select] = useState(() =>
    Math.max(
      0,
      album?.findIndex(p => p.message.fileId === message?.fileId) ?? 0,
    ),
  );
  const [attempt, retry] = useState(0);
  const current = album?.[index];
  const active = useMemo(
    () =>
      current
        ? {
            message: current.message,
            item: { ...current.message, data: current.data },
          }
        : target,
    [current, target],
  );
  return (
    <PreviewModal close={close}>
      <FileContent
        key={index + '-' + attempt}
        target={active}
        token={token}
        close={close}
        retry={() => retry(n => n + 1)}
        album={
          album && album.length > 1
            ? { index, count: album.length, select }
            : undefined
        }
      />
    </PreviewModal>
  );
}

function FileContent({
  target,
  token,
  close,
  album,
  retry,
}: FileProps & {
  album?: { index: number; count: number; select: (index: number) => void };
  retry: () => void;
}) {
  const { item, message } = target;
  const source = message && photoSource(message);
  const s = useStyle();
  const ext = suffix(item.name);
  const [blob, setBlob] = useState<string | undefined>(item.data);
  const [doc, setDoc] = useState<Doc>();
  const [slides, setSlides] = useState('');
  const [path, setPath] = useState('');
  const [pdf, setPdf] = useState<Page>();
  const [page, setPage] = useState(0);
  const [large, zoom] = useState(false);
  const [error, fail] = useState('');
  const [saved, setSaved] = useState('');
  const [loading, saveBusy] = useState(false);
  const [pageCount, pages] = useState(1);
  useEffect(() => {
    let alive = true,
      tmp = '';
    const abort = new AbortController();
    async function open() {
      const bytes = item.data ?? (await fileData(token, message!, abort));
      if (!alive) return;
      setBlob(bytes);
      if (imageTypes.includes(ext)) return;
      if (officeTypes.includes(ext) || ext === 'pdf') {
        if (!reader) throw Error('此设备请保存后打开。');
        const name = 'bota-' + requestId();
        tmp = FS.CachesDirectoryPath + '/' + name;
        await FS.writeFile(tmp, bytes, 'base64');
        if (!alive) {
          await FS.unlink(tmp).catch(() => {});
          return;
        }
        if (ext === 'pdf') {
          setPath(name);
          return;
        }
        const office = await reader.office(name, ext);
        if (alive) {
          if (ext === 'pptx') setSlides(name);
          setDoc(office);
        }
        return;
      }
      const body = cleanText(
        Buffer.from(bytes, 'base64').toString('utf8'),
        ext,
      );
      setDoc({ sections: [{ body, title: '' }] });
    }
    open().catch(e => {
      if (alive) fail(e?.message || '无法预览文件');
    });
    return () => {
      alive = false;
      abort.abort();
      if (tmp) FS.unlink(tmp).catch(() => {});
    };
  }, [ext, item, message, token]);
  useEffect(() => {
    if (!path || !reader) return;
    let alive = true;
    setPdf(undefined);
    reader
      .page(path, page)
      .then(result => {
        if (alive) {
          pages(result.count);
          setPdf(result);
        }
      })
      .catch(e => {
        if (alive) fail(e.message || '页面加载失败');
      });
    return () => {
      alive = false;
    };
  }, [path, page]);
  const count = doc?.sections.length || pageCount;
  const part = doc?.sections[page];
  const picture = pdf
    ? 'data:image/jpeg;base64,' + pdf.data
    : blob && imageTypes.includes(ext)
    ? 'data:image/' + (ext === 'jpg' ? 'jpeg' : ext) + ';base64,' + blob
    : undefined;
  const save = async () => {
    if (!message || loading) return;
    saveBusy(true);
    try {
      await saveFile(token, message, blob);
      setSaved('已保存');
    } catch (e) {
      if (!cancelled(e)) setSaved('未能保存文件');
    } finally {
      saveBusy(false);
    }
  };
  const title = item.name?.replace(/\.[^.]+$/, '') || item.name || '文件';
  const bytes =
    item.size ?? (blob != null ? Buffer.byteLength(blob, 'base64') : undefined);
  const info = [
    ext.toUpperCase(),
    bytes != null ? bytesLabel(bytes) : '',
    doc?.clipped ? '部分内容' : '',
  ]
    .filter(Boolean)
    .join('  ·  ');
  const toggle = () => zoom(v => !v);
  const pager =
    album ??
    (count > 1
      ? {
          index: page,
          count,
          unit: ext === 'xlsx' ? '工作表  ' : '',
          select: (i: number) => {
            fail('');
            setPdf(undefined);
            zoom(false);
            setPage(i);
          },
        }
      : undefined);
  return (
    <PreviewSheet
      title={title}
      detail={loading ? '正在保存…' : saved || info}
      close={close}
      backdrop={imageTypes.includes(ext) && !error ? picture : undefined}
      save={
        message
          ? { run: save, busy: loading, done: saved === '已保存' }
          : undefined
      }
      controls={
        <PreviewControls
          source={source}
          onError={setSaved}
          pager={pager}
          large={large}
          zoom={!error && (picture || part?.slide) ? toggle : undefined}
        />
      }
    >
      {error ? (
        <PreviewStatus error={error} retry={retry} />
      ) : picture ? (
        <PreviewImage
          key={page}
          uri={picture}
          aspect={pdf?.aspect}
          large={large}
          zoom={toggle}
          pager={pager}
          onError={() => fail('图片无法打开')}
          paper={!!pdf}
        />
      ) : !part ? (
        <PreviewStatus />
      ) : part.slide && slides ? (
        <SlidePage
          key={page}
          id={part.slide}
          name={slides}
          body={part.body}
          large={large}
          zoom={toggle}
        />
      ) : ['csv', 'tsv', 'xlsx'].includes(ext) ? (
        <Table key={page} ext={ext} body={part.body} />
      ) : (
        <Enter key={page} lift={8} style={[s.paper, s.flex]}>
          <ScrollView
            contentContainerStyle={s.content}
            showsVerticalScrollIndicator={false}
          >
            {ext === 'md' ? (
              <MarkdownContent content={part.body} selectable />
            ) : (
              <Text
                selectable
                style={[s.body, ['json', 'log'].includes(ext) && s.code]}
              >
                {part.body || '空文件'}
              </Text>
            )}
          </ScrollView>
        </Enter>
      )}
    </PreviewSheet>
  );
}

const useStyle = makeStyles(c => ({
  flex: { flex: 1 },
  paper: {
    width: '92%',
    maxWidth: 760,
    alignSelf: 'center',
    marginTop: 8,
    marginBottom: 6,
    borderRadius: 24,
    backgroundColor: c.glass,
    borderWidth: 1,
    borderColor: c.rim,
    boxShadow: '0 8px 24px ' + c.shadow,
    overflow: 'hidden',
  },
  content: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 44 },
  body: { fontSize: 16, lineHeight: 28, color: c.content.primary },
  note: { fontSize: 13, lineHeight: 20, color: c.content.muted },
  code: { ...font.mono, fontSize: 14, lineHeight: 23 },
  notes: { borderRadius: 21, marginBottom: 10 },
  notesLimit: { maxHeight: '44%' },
  summary: {
    paddingHorizontal: 17,
    minHeight: 48,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  transcript: { paddingHorizontal: 18, paddingBottom: 20 },
  table: { paddingVertical: 3 },
  tableWrap: { paddingHorizontal: 3, flexGrow: 1 },
  row: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: c.border.default,
  },
  top: { backgroundColor: c.bg.overlay },
  alternate: { backgroundColor: c.glass },
  cell: {
    paddingHorizontal: 13,
    paddingVertical: 12,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderColor: c.border.default,
    fontSize: 14,
    lineHeight: 21,
    color: c.content.primary,
  },
  bold: { fontWeight: '600', color: c.accent },
}));
