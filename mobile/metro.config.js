const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');
const path = require('node:path');
const os = require('node:os');
const { createHash } = require('node:crypto');

// A release build resets Metro's cache. Keep concurrent checkouts separate.
const project = createHash('sha256').update(__dirname).digest('hex').slice(0, 16);

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const config = {
  cacheStores: ({ FileStore }) => [
    new FileStore({ root: path.join(os.tmpdir(), 'bot-a-metro-' + project) }),
  ],
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
