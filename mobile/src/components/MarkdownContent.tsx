import React, { memo, useMemo } from 'react';
import { Linking, ScrollView, Text, type View } from 'react-native';
import Markdown, {
  MarkdownIt,
  parser as parseMarkdown,
  type ASTNode,
  type RenderRules,
} from 'react-native-markdown-display';
import { font, makeStyles, radius, textSize, type ThemeColors } from '../theme';

const parser = new MarkdownIt({ html: false, linkify: true, breaks: true });

type Styles = ReturnType<typeof useStyles>;
function buildRules(styles: Styles, selectable: boolean): RenderRules {
  const code = (node: ASTNode) => (
    <ScrollView key={node.key} horizontal style={styles.codeContainer}>
      <Text selectable style={styles.code}>
        {node.content.replace(/\n$/, '')}
      </Text>
    </ScrollView>
  );
  const rules: RenderRules = {
    fence: code,
    code_block: code,
    image: () => null,
  };
  // 同一段落的强调、链接和行内代码共用一个原生选择范围。
  if (selectable)
    rules.textgroup = (node, children, _parent, markdownStyles) => (
      <Text key={node.key} selectable style={markdownStyles.textgroup}>
        {children}
      </Text>
    );
  return rules;
}

/** compact：气泡内使用，段落不留外边距（PC Bot 气泡 prose 紧凑排版） */
export const MarkdownContent = memo(function MarkdownBody({
  content,
  compact = false,
  selectable = false,
}: {
  content: string;
  compact?: boolean;
  selectable?: boolean;
}) {
  const styles = useStyles();
  const compactStyles = useCompactStyles();
  const rules = useMemo(
    () => buildRules(styles, selectable),
    [styles, selectable],
  );
  const tree = useMemo(() => {
    // The library types its renderer as returning a View; we want the raw AST back to assign stable keys.
    const nodes = parseMarkdown(
      content,
      parsed => parsed as unknown as View,
      parser,
    ) as ASTNode[];
    const assignKeys = (items: ASTNode[], path: string) =>
      items.forEach((node, index) => {
        // The library generates random keys; positional keys preserve native views
        // while a streaming paragraph or code block grows.
        node.key = `${path}:${index}:${node.type}`;
        assignKeys(node.children, node.key);
      });
    assignKeys(nodes, 'md');
    return nodes;
  }, [content]);
  return (
    <Markdown
      markdownit={parser}
      style={compact ? compactStyles : styles}
      rules={rules}
      onLinkPress={url => {
        if (/^(https?:\/\/|mailto:)/i.test(url))
          Linking.openURL(url).catch(() => {});
        return false;
      }}
    >
      {tree as unknown as React.ReactNode}
    </Markdown>
  );
});

/** PC .streamdown：琥珀链接与行内代码，代码块中性填充 + 描边，表格描边。 */
const markdownStyles = (c: ThemeColors) => ({
  body: {
    fontSize: textSize(18),
    lineHeight: textSize(29),
    color: c.content.primary,
  },
  heading1: {
    fontSize: textSize(23),
    lineHeight: textSize(33),
    fontWeight: '600' as const,
    color: c.content.primary,
    marginTop: 12,
    marginBottom: 8,
  },
  heading2: {
    fontSize: textSize(20),
    lineHeight: textSize(30),
    fontWeight: '600' as const,
    color: c.content.primary,
    marginTop: 10,
    marginBottom: 6,
  },
  heading3: {
    fontSize: textSize(18),
    lineHeight: textSize(27),
    fontWeight: '600' as const,
    color: c.content.primary,
    marginTop: 8,
  },
  heading4: {
    fontSize: textSize(16),
    lineHeight: textSize(25),
    fontWeight: '600' as const,
    color: c.content.primary,
    marginTop: 6,
  },
  paragraph: { marginTop: 4, marginBottom: 8 },
  link: { color: c.accent, textDecorationLine: 'none' as const },
  blockquote: {
    backgroundColor: 'transparent',
    borderLeftColor: c.border.strong,
    borderLeftWidth: 3,
    paddingHorizontal: 10,
    marginLeft: 0,
  },
  code_inline: {
    ...font.mono,
    fontSize: textSize(14),
    backgroundColor: c.code.bg,
    color: c.code.fg,
    borderRadius: radius.sm,
    borderWidth: 0,
  },
  codeContainer: {
    backgroundColor: c.bg.overlay,
    borderWidth: 1,
    borderColor: c.border.default,
    borderRadius: radius.lg,
    marginVertical: 8,
  },
  code: {
    ...font.mono,
    fontSize: textSize(13),
    lineHeight: textSize(22),
    padding: 12,
    color: c.content.primary,
  },
  hr: { backgroundColor: c.border.default, height: 1, marginVertical: 12 },
  bullet_list_icon: { color: c.content.muted },
  ordered_list_icon: { color: c.content.muted },
  table: {
    borderWidth: 1,
    borderColor: c.border.default,
    borderRadius: radius.md,
    marginVertical: 8,
  },
  thead: { backgroundColor: c.bg.overlay },
  th: { padding: 8, fontWeight: '600' as const },
  tr: { borderBottomWidth: 1, borderColor: c.border.default },
  td: { padding: 8 },
});

const useStyles = makeStyles(markdownStyles);
const useCompactStyles = makeStyles(c => {
  const base = markdownStyles(c);
  return {
    ...base,
    body: { ...base.body, lineHeight: textSize(25) },
    paragraph: { marginTop: 0, marginBottom: 6 },
  };
});
