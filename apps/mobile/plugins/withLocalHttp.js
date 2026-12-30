const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

const allowLocalHttp = (manifest) => {
  const application = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
  application.$['android:usesCleartextTraffic'] = 'true';
  return manifest;
};

const wantsLocalHttp = (environment) => environment.WARDROBE_LOCAL_HTTP === 'true';

const withLocalHttp = (config) => {
  if (!wantsLocalHttp(process.env)) return config;
  return withAndroidManifest(config, (manifestConfig) => {
    manifestConfig.modResults = allowLocalHttp(manifestConfig.modResults);
    return manifestConfig;
  });
};

module.exports = withLocalHttp;
module.exports.allowLocalHttp = allowLocalHttp;
module.exports.wantsLocalHttp = wantsLocalHttp;
