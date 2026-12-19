const { writeFileSync } = require('node:fs');
const url = new URL(process.argv[2] || 'http://127.0.0.1:8787');
if (
  (url.protocol !== 'https:' && url.origin !== 'http://127.0.0.1:8787') ||
  url.username ||
  url.password ||
  url.search ||
  url.hash ||
  url.pathname !== '/'
) {
  throw new Error('请输入 HTTPS 域名，不要带路径、凭证或查询参数');
}
writeFileSync(
  'src/endpoint.ts',
  'export const ENDPOINT = ' + JSON.stringify(url.origin) + ';\n',
  { flag: process.argv[2] ? 'w' : 'wx' },
);
console.log('App 地址已设为 ' + url.origin);
