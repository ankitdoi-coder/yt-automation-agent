const { withAppBuildGradle, withProjectBuildGradle, withAndroidManifest } = require('expo/config-plugins');

// Official Unity Ads SDK - no npm wrapper needed
const UNITY_ADS_VERSION = '4.12.2';

module.exports = function withUnityAds(config, { gameId } = {}) {
  // 1. Add Unity Maven repo to project-level build.gradle
  config = withProjectBuildGradle(config, (mod) => {
    const contents = mod.modResults.contents;
    if (!contents.includes('unity3d.com/packages/maven')) {
      mod.modResults.contents = contents.replace(
        /allprojects\s*\{[\s\S]*?repositories\s*\{/,
        (match) => `${match}\n        maven { url 'https://storage.googleapis.com/unity3d.com/packages/maven' }`
      );
    }
    return mod;
  });

  // 2. Add Unity Ads dependency to app-level build.gradle
  config = withAppBuildGradle(config, (mod) => {
    const contents = mod.modResults.contents;
    const dep = `implementation 'com.unity3d.ads:unity-ads:${UNITY_ADS_VERSION}'`;
    if (!contents.includes('unity-ads')) {
      mod.modResults.contents = contents.replace(
        /dependencies\s*\{/,
        `dependencies {\n    ${dep}`
      );
    }
    return mod;
  });

  // 3. Add Game ID to AndroidManifest meta-data
  config = withAndroidManifest(config, (mod) => {
    const app = mod.modResults.manifest.application?.[0];
    if (app && gameId) {
      if (!app['meta-data']) app['meta-data'] = [];
      const alreadySet = app['meta-data'].some(
        (m) => m.$?.['android:name'] === 'com.unity3d.ads.game_id'
      );
      if (!alreadySet) {
        app['meta-data'].push({
          $: { 'android:name': 'com.unity3d.ads.game_id', 'android:value': String(gameId) },
        });
      }
    }
    return mod;
  });

  return config;
};
