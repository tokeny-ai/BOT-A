const { readFileSync, writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { existsSync } = require('node:fs');
if (!existsSync(resolve(__dirname, '../src/endpoint.ts'))) {
  require('./endpoint.cjs');
}

// react-native-keychain 10 generates keys in StrongBox whenever the device has one. StrongBox is
// slower and supports fewer concurrent operations; some secure elements then fail Cipher.init with
// "Keystore operation failed". Keep new keys in the TEE-backed Android Keystore instead.
const file = resolve(
  __dirname,
  '../node_modules/react-native-keychain/android/src/main/java/com/oblador/keychain/cipherStorage/CipherStorageBase.kt',
);
const source = readFileSync(file, 'utf8');
const marker =
  '// Tokeny: generate keys in the TEE; StrongBox is slower and supports fewer concurrent operations.';
if (!source.includes(marker)) {
  const strongBox =
    'val supportsSecureHardware = DeviceAvailability.isStrongboxAvailable(applicationContext)';
  if (source.split(strongBox).length !== 2) {
    throw new Error(
      'react-native-keychain key generation changed; review StrongBox handling',
    );
  }
  writeFileSync(
    file,
    source.replace(
      strongBox,
      `${marker}\n    val supportsSecureHardware = false`,
    ),
  );
}
