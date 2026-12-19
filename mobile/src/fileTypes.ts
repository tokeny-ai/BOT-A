export function suffix(name = '') {
  return name.split('.').pop()?.toLowerCase() || 'txt';
}
export function bytesLabel(size = 0) {
  return size < 1024
    ? size + ' B'
    : size < 1048576
    ? (size / 1024).toFixed(1) + ' KB'
    : (size / 1048576).toFixed(1) + ' MB';
}
export function parseSheet(source: string, sep = ',') {
  const rows: string[][] = [];
  let quoted = false,
    value = '',
    row: string[] = [],
    clipped = false;
  const put = () => {
    if (row.length < 40) row.push(value.slice(0, 1024));
    else clipped = true;
    if (value.length > 1024) clipped = true;
    value = '';
  };
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (ch === '"' && sep === ',' && (quoted || !value)) {
      if (quoted && source[i + 1] === '"') {
        value += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && ch === sep) put();
    else if (!quoted && (ch === '\n' || ch === '\r')) {
      if (ch === '\r' && source[i + 1] === '\n') i++;
      put();
      rows.push(row);
      row = [];
      if (rows.length >= 500) {
        clipped = clipped || i < source.length - 1;
        break;
      }
    } else value += ch;
  }
  if (row.length || value) {
    put();
    rows.push(row);
  }
  return { rows, clipped };
}
export function cleanText(text: string, ext: string) {
  const value = text.replace(/^\uFEFF/, '');
  if (ext === 'json')
    try {
      const pretty = JSON.stringify(JSON.parse(value), null, 2);
      if (pretty.length < 160000) return pretty;
    } catch {}
  return value;
}
