// Run with the workspace's sharp dependency when the native launcher mark changes.
// Keep the Android vector as the source for iOS and pre-adaptive Android sizes.
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('../../server/node_modules/sharp');

const res = path.join(__dirname, '../android/app/src/main/res');
const ios = path.join(
  __dirname,
  '../ios/TokenyPersonal/Images.xcassets/AppIcon.appiconset',
);
const read = file => fs.readFileSync(path.join(res, file), 'utf8');
const vector = read('drawable-v26/bot_a_ring.xml');
const paper = read('values-anydpi-v26/launcher.xml').match(/#[\da-f]{6}/i)[0];
const attr = name =>
  vector.match(new RegExp('android:' + name + '="([^"]+)"'))[1];
const stops = [
  ...vector.matchAll(/android:offset="([^"]+)" android:color="([^"]+)"/g),
]
  .map(
    ([, offset, color]) => `<stop offset="${offset}" stop-color="${color}"/>`,
  )
  .join('');

async function render(file, size, radius = 0) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${
    size * 4
  }" height="${size * 4}" viewBox="18 18 72 72">
    <defs><linearGradient id="ring" gradientUnits="userSpaceOnUse"
      x1="${attr('startX')}" y1="${attr('startY')}" x2="${attr(
    'endX',
  )}" y2="${attr('endY')}">${stops}</linearGradient></defs>
    <rect x="18" y="18" width="72" height="72" rx="${radius}" fill="${paper}"/>
    <path d="${attr(
      'pathData',
    )}" fill="none" stroke="url(#ring)" stroke-width="${attr('strokeWidth')}"/>
  </svg>`;
  const icon = sharp(Buffer.from(svg)).resize(size, size);
  if (!radius) icon.removeAlpha(); // App Store icons must be opaque.
  await icon.png().toFile(file);
}

async function main() {
  const sizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
  for (const [density, size] of Object.entries(sizes)) {
    const dir = path.join(res, 'mipmap-' + density);
    await render(path.join(dir, 'ic_launcher.png'), size, 16);
    await render(path.join(dir, 'ic_launcher_round.png'), size, 36);
  }
  const { images } = require(path.join(ios, 'Contents.json'));
  for (const name of new Set(images.map(item => item.filename))) {
    await render(path.join(ios, name), Number(name.match(/\d+/)[0]));
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
