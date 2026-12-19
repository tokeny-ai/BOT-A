// This is the contract of the headless writer. The desktop skill also describes
// shell commands and planning tools, which are not available to this model.
export const wordGuide =
  '直接撰写可交付的 Word 正文。根据读者需求安排章节。先给结论，再提供具体做法、例子或证据。标题和简介只出现一次。用户需要表格时使用可编辑表格。不要返回任务描述、大纲、执行状态、命令或代码。'
export const wordFormat =
  '唯一输出格式为 JSON 对象 {"title":"文档标题","subtitle":"可选简介","sections":[{"title":"小标题","paragraphs":["第一段完整正文","第二段完整正文"],"table":{"headers":["列名","列名"],"rows":[["值","值"]]},"newPage":false}]}。每节必须有完整正文或表格。table 可省略，表头和每行均为 2 到 6 列，第一行为表头之外的数据。按需在新页开始一节时填 newPage=true。最多 24 节，每节至多 16 段，每段不超过 600 字。不能把段落写成提纲。'

export class DocumentError extends Error {
  constructor(reason, retry = true) {
    super(reason)
    this.name = 'DocumentError'
    this.reason = reason
    this.retry = retry
  }
}

const valid = (v) => typeof v === 'string' && v.trim()
function cells(row) {
  if (
    !Array.isArray(row) ||
    row.some((c) => !['string', 'number'].includes(typeof c) || String(c).length > 600)
  )
    throw new DocumentError('表格的单元格内容不完整')
  return row.map(String)
}

export function wordDraft(raw) {
  const sections = raw?.sections ?? raw?.pages
  if (!valid(raw?.title) || !Array.isArray(sections) || !sections.length || sections.length > 24)
    throw new DocumentError('未收到有效的文档标题和正文分节')
  const pages = sections.map((s, i) => {
    if (!valid(s?.title)) throw new DocumentError('第' + (i + 1) + '节缺少标题')
    const body = s.paragraphs ?? s.points ?? []
    if (!Array.isArray(body) || body.length > 16 || body.some((p) => !valid(p) || p.length > 900))
      throw new DocumentError('第' + (i + 1) + '节正文段落格式不正确')
    const points = [s.key, ...body, s.notes].filter(valid)
    let table
    if (s.table) {
      const headers = cells(s.table.headers)
      const rows = Array.isArray(s.table.rows) ? s.table.rows.map(cells) : []
      if (
        headers.length < 2 ||
        headers.length > 6 ||
        !rows.length ||
        rows.length > 100 ||
        rows.some((r) => r.length !== headers.length)
      )
        throw new DocumentError('第' + (i + 1) + '节表格行列不完整')
      table = { headers, rows }
    }
    if (!points.length && !table) throw new DocumentError('第' + (i + 1) + '节只有标题，缺少正文')
    return { title: s.title, points, table, newPage: s.newPage === true }
  })
  return { title: raw.title, subtitle: valid(raw.subtitle) ? raw.subtitle : '', pages }
}

export function wordBody(parts, xml) {
  const par = (text, size, color, bold = false, keep = false, page = false) =>
    '<w:p><w:pPr>' +
    (keep ? '<w:keepNext/>' : '') +
    '<w:keepLines/>' +
    (page ? '<w:pageBreakBefore/>' : '') +
    '<w:spacing w:before="' +
    (size === 30 ? 220 : 0) +
    '" w:after="150" w:line="340" w:lineRule="auto"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:eastAsia="Microsoft YaHei"/>' +
    (bold ? '<w:b/>' : '') +
    '<w:color w:val="' +
    color +
    '"/><w:sz w:val="' +
    size +
    '"/></w:rPr><w:t xml:space="preserve">' +
    xml(text) +
    '</w:t></w:r></w:p>'
  const table = ({ headers, rows }) => {
    const width = Math.floor(9026 / headers.length)
    return (
      '<w:tbl><w:tblPr><w:tblW w:w="9026" w:type="dxa"/><w:tblCellMar><w:top w:w="100" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>' +
      headers.map(() => '<w:gridCol w:w="' + width + '"/>').join('') +
      '</w:tblGrid>' +
      [headers, ...rows]
        .map(
          (row, i) =>
            '<w:tr><w:trPr><w:cantSplit/>' +
            (i ? '' : '<w:tblHeader/>') +
            '</w:trPr>' +
            row
              .map(
                (v) =>
                  '<w:tc><w:tcPr><w:tcW w:w="' +
                  width +
                  '" w:type="dxa"/><w:shd w:fill="' +
                  (!i ? '155A64' : i % 2 ? 'ECF4F4' : 'F7FAFA') +
                  '"/></w:tcPr>' +
                  par(v, 20, i ? '203648' : 'FFFFFF', !i, !i) +
                  '</w:tc>'
              )
              .join('') +
            '</w:tr>'
        )
        .join('') +
      '</w:tbl>'
    )
  }
  return (
    par(parts.title, 42, '000000', true, true) +
    (parts.subtitle ? par(parts.subtitle, 24, '435B65', false, true) : '') +
    parts.pages
      .map(
        (p, i) =>
          par(p.title, 30, '155A64', true, true, i > 0 && p.newPage) +
          p.points.map((v) => par(v, 22, '203648')).join('') +
          (p.table ? table(p.table) : '')
      )
      .join('')
  )
}
