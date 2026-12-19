import { ArrowUpRight, ChevronDown, Globe2 } from 'lucide-react-native';
import { Enter } from './Aurora';
import React, { useState } from 'react';
import { Linking, Pressable, Text, TextInput, View } from 'react-native';
import { makeStyles, useColors } from './theme';

type Node = {
  id: string;
  component: string;
  child?: string;
  children?: string[];
  text?: string;
  variant?: string;
  label?: string;
  placeholder?: string;
  required?: boolean;
  options?: string[];
  action?: { event?: { name: string; context?: { value?: string } } };
};
export type SurfaceMessage = {
  version: string;
  createSurface?: { surfaceId: string; catalogId: string };
  updateComponents?: { surfaceId: string; components: Node[] };
};

type Citation = { title: string; url: string; host: string };
export function sourceList(nodes: Map<string, Node>): Citation[] | undefined {
  const root = nodes.get('root');
  const column = nodes.get(root?.child || '');
  if (root?.component !== 'Card' || column?.component !== 'Column') return;
  const [heading, ...keys] = column.children || [];
  if (!heading || nodes.get(heading)?.variant !== 'h3') return;
  const sources: Citation[] = [];
  for (const key of keys) {
    const button = nodes.get(key),
      action = button?.action?.event;
    if (button?.component !== 'Button' || action?.name !== 'source') return;
    const url = action.context?.value;
    const host = url?.match(/^https:\/\/([^\s/?#@]+)(?:[/?#]|$)/i)?.[1];
    if (!url || !host || sources.some(x => x.url === url)) continue;
    sources.push({
      url,
      host: host.replace(/^www\./i, ''),
      title: nodes.get(button.child || '')?.text || host,
    });
  }
  // Preserve ordinary informational cards, including title-only status cards.
  return keys.length ? sources : undefined;
}

function Sources({ items }: { items: Citation[] }) {
  const [open, set] = useState(false);
  const c = useColors(),
    s = useStyles();
  if (!items.length) return null;
  return (
    <View style={s.sources}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={'来源 ' + items.length}
        accessibilityState={{ expanded: open }}
        style={s.summary}
        onPress={() => set(!open)}
      >
        <Globe2 size={15} strokeWidth={1.65} color={c.content.muted} />
        <Text style={s.sourceLabel}>{items.length} 个来源</Text>
        <ChevronDown
          size={14}
          color={c.content.muted}
          style={open ? s.up : undefined}
        />
      </Pressable>
      {open && (
        <Enter lift={4} style={s.references}>
          {items.map(({ title, url, host }) => (
            <Pressable
              key={url}
              accessibilityRole="link"
              style={s.reference}
              onPress={() => Linking.openURL(url).catch(() => {})}
            >
              <View style={s.referenceText}>
                <Text style={s.sourceTitle}>{title}</Text>
                <Text style={s.host}>{host}</Text>
              </View>
              <ArrowUpRight size={16} color={c.accent} />
            </Pressable>
          ))}
        </Enter>
      )}
    </View>
  );
}

// Only declarative, local components. Actions require a tap and may fill a draft
// or open an HTTPS source. There is no arbitrary navigation or script bridge.
export function Surface({
  messages,
  choose,
}: {
  messages: SurfaceMessage[];
  choose: (s: string) => void;
}) {
  const s = useStyles();
  const c = useColors();
  const [fields, setFields] = useState<Record<string, string>>({});
  const [invalid, setInvalid] = useState('');
  const id = messages[0]?.createSurface?.surfaceId;
  const update = messages.find(
    m => m.version === 'v0.9.1' && m.updateComponents?.surfaceId === id,
  )?.updateComponents;
  if (!id || !update || update.components.length > 64) return null;
  const nodes = new Map(update.components.map(n => [n.id, n]));
  const citations = sourceList(nodes);
  if (citations) return <Sources items={citations} />;
  const visited = new Set<string>();
  function render(key: string, depth = 0): React.ReactNode {
    const n = nodes.get(key);
    if (!n || depth > 6 || visited.has(key)) return null;
    visited.add(key);
    switch (n.component) {
      case 'Card':
        return (
          <View key={key} style={s.card}>
            {render(n.child || '', depth + 1)}
          </View>
        );
      case 'Column':
      case 'Row':
        return (
          <View key={key} style={n.component === 'Row' ? s.row : s.column}>
            {n.children?.map(k => render(k, depth + 1))}
          </View>
        );
      case 'Text':
        return (
          <Text
            key={key}
            selectable
            style={[
              s.text,
              n.variant === 'h3' && s.heading,
              n.variant === 'caption' && s.caption,
            ]}
          >
            {n.text}
          </Text>
        );
      case 'Divider':
        return <View key={key} style={s.divider} />;
      case 'TextField':
      case 'ChoicePicker':
      case 'CheckBox': {
        const set = (v: string) => {
          setInvalid('');
          setFields(old => ({ ...old, [key]: v }));
        };
        return (
          <View key={key} style={s.field}>
            <Text style={s.label}>
              {n.label}
              {n.required ? ' *' : ''}
            </Text>
            {n.component === 'TextField' ? (
              <TextInput
                style={s.input}
                value={fields[key] || ''}
                accessibilityLabel={n.label}
                placeholder={n.placeholder || '请输入'}
                maxLength={450}
                placeholderTextColor={c.content.muted}
                onChangeText={set}
                multiline={n.variant === 'longText'}
              />
            ) : (
              <View style={s.choices}>
                {(n.options || ['是', '否']).map((v, i) => (
                  <Pressable
                    key={i}
                    onPress={() => set(fields[key] === v ? '' : v)}
                    style={[s.chip, fields[key] === v && s.chosen]}
                  >
                    <Text style={s.text}>
                      {fields[key] === v ? '✓ ' : ''}
                      {v}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        );
      }
      case 'Button': {
        const action = n.action?.event;
        const value = action?.context?.value;
        if (action?.name === 'form') {
          return (
            <View key={key}>
              {!!invalid && <Text style={s.issue}>{invalid}</Text>}
              <Pressable
                style={s.apply}
                accessibilityRole="button"
                onPress={() => {
                  const inputs = Array.from(nodes.values()).filter(
                    x => !!x.label,
                  );
                  const absent = inputs.find(
                    x => x.required && !fields[x.id]?.trim(),
                  );
                  if (absent) {
                    setInvalid('请填写' + absent.label);
                    return;
                  }
                  const entries = inputs
                    .filter(x => fields[x.id]?.trim())
                    .map(x => x.label + ' · ' + fields[x.id].trim());
                  if (!entries.length) {
                    setInvalid('请先填写一项');
                    return;
                  }
                  choose(
                    '【' + (value || '表单') + '】\n' + entries.join('\n'),
                  );
                }}
              >
                <Text style={s.applyLabel}>填入消息</Text>
              </Pressable>
            </View>
          );
        }
        if (!value || !['draft', 'source'].includes(action?.name || ''))
          return null;
        return (
          <Pressable
            key={key}
            accessibilityRole="button"
            style={({ pressed }) => [s.button, pressed && s.dim]}
            onPress={() => {
              if (action?.name === 'draft') choose(value);
              else if (/^https:\/\//i.test(value))
                Linking.openURL(value).catch(() => {});
            }}
          >
            {render(n.child || '', depth + 1)}
          </Pressable>
        );
      }
      default:
        return null;
    }
  }
  return <>{render('root')}</>;
}
const useStyles = makeStyles(c => ({
  sources: { marginTop: 9, gap: 4 },
  summary: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: c.glass,
  },
  up: { transform: [{ rotate: '180deg' }] },
  sourceLabel: { fontSize: 13, color: c.content.muted },
  references: {
    gap: 4,
    marginTop: 4,
    borderRadius: 18,
    padding: 12,
    backgroundColor: c.glass,
  },
  reference: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 6,
  },
  referenceText: { flex: 1, gap: 3 },
  sourceTitle: { color: c.content.primary, fontSize: 14, lineHeight: 21 },
  host: { color: c.content.muted, fontSize: 12 },
  field: { gap: 7, marginTop: 6 },
  label: { fontSize: 14, fontWeight: '500', color: c.content.primary },
  input: {
    backgroundColor: c.bg.base,
    borderColor: c.border.default,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: c.content.primary,
    minHeight: 44,
    fontSize: 15,
  },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: 15,
    borderColor: c.border.default,
    borderWidth: 1,
  },
  chosen: { borderColor: c.accent, backgroundColor: c.bg.overlay },
  issue: { color: c.error, marginVertical: 6 },
  apply: {
    marginTop: 10,
    padding: 13,
    borderRadius: 14,
    backgroundColor: c.button,
    alignItems: 'center',
  },
  applyLabel: { color: '#FFF', fontWeight: '600', fontSize: 15 },
  card: {
    borderWidth: 1,
    borderColor: c.border.default,
    backgroundColor: c.bg.paper,
    borderRadius: 16,
    padding: 14,
    marginTop: 9,
  },
  text: { fontSize: 15, lineHeight: 22, color: c.content.primary },
  heading: { fontSize: 16, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  column: { gap: 9 },
  caption: { fontSize: 13, color: c.content.muted, lineHeight: 18 },
  button: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: c.bg.overlay,
  },
  divider: { height: 1, backgroundColor: c.border.default },
  dim: { opacity: 0.62 },
}));
