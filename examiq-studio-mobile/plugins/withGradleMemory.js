const { withAndroidManifest, withGradleProperties } = require('expo/config-plugins');

module.exports = function withGradleMemory(config) {
  config = withGradleProperties(config, (modConfig) => {
    const updates = {
      'org.gradle.jvmargs': '-Xmx3072m -XX:MaxMetaspaceSize=512m',
      'org.gradle.workers.max': '2',
      reactNativeArchitectures: 'arm64-v8a,armeabi-v7a',
    };
    const items = modConfig.modResults.filter(
      (item) => !(item.type === 'property' && Object.prototype.hasOwnProperty.call(updates, item.key))
    );
    for (const [key, value] of Object.entries(updates)) {
      items.push({ type: 'property', key, value });
    }
    modConfig.modResults = items;
    return modConfig;
  });

  config = withAndroidManifest(config, (modConfig) => {
    const app = modConfig.modResults.manifest.application?.[0];
    if (app && app.$) {
      app.$['android:usesCleartextTraffic'] = 'true';
    }
    return modConfig;
  });

  return config;
};
