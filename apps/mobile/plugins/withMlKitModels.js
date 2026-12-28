const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

const name = 'com.google.mlkit.vision.DEPENDENCIES';
const models = 'barcode_ui,subject_segment';

const declareMlKitModels = (manifest) => {
  AndroidConfig.Manifest.ensureToolsAvailable(manifest);
  const application = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
  AndroidConfig.Manifest.addMetaDataItemToMainApplication(application, name, models);
  const item = application['meta-data'].find((entry) => entry.$['android:name'] === name);
  item.$['tools:replace'] = 'android:value';
  return manifest;
};

const withMlKitModels = (config) =>
  withAndroidManifest(config, (manifestConfig) => {
    manifestConfig.modResults = declareMlKitModels(manifestConfig.modResults);
    return manifestConfig;
  });

module.exports = withMlKitModels;
module.exports.declareMlKitModels = declareMlKitModels;
