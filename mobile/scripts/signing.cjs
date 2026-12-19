const { existsSync, writeFileSync } = require('node:fs');
const { randomBytes } = require('node:crypto');
const { execFileSync } = require('node:child_process');
if (
  existsSync('android/personal.properties') ||
  existsSync('android/personal.p12')
) {
  throw new Error('签名文件已存在，请保留原签名用于更新');
}
const password = randomBytes(32).toString('hex');
execFileSync(
  'keytool',
  [
    '-genkeypair',
    '-storetype',
    'PKCS12',
    '-keystore',
    'android/personal.p12',
    '-alias',
    'personal',
    '-keyalg',
    'RSA',
    '-keysize',
    '3072',
    '-validity',
    '10000',
    '-dname',
    'CN=Tokeny Personal',
    '-storepass:env',
    'PERSONAL_STORE_PASS',
  ],
  { env: { ...process.env, PERSONAL_STORE_PASS: password } },
);
writeFileSync('android/personal.properties', 'password=' + password + '\n', {
  flag: 'wx',
  mode: 0o600,
});
