import { cleanText, parseSheet, suffix, bytesLabel } from '../src/fileTypes';
test('预览 CSV 内嵌换行、双引号和长表格限制', () => {
  expect(parseSheet('a,"b,c","d""e"\r\n"一\n二",,3').rows).toEqual([
    ['a', 'b,c', 'd"e'],
    ['一\n二', '', '3'],
  ]);
  const sheet = parseSheet('a\tb\n'.repeat(501), '\t');
  expect(sheet.rows).toHaveLength(500);
  expect(sheet.clipped).toBe(true);
  expect(cleanText('\uFEFF{"a":1}', 'json')).toContain('"a": 1');
  expect(suffix('资料.PDF')).toBe('pdf');
  expect(bytesLabel(1024)).toBe('1.0 KB');
});
