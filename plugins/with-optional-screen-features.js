// Keeps the app portrait-only without hiding it from devices on Google Play.
//
// "orientation": "portrait" (app.json) locks the activity to portrait, and Play
// then infers that the app *requires* android.hardware.screen.portrait, so
// tablets, Chromebooks, desktops and Android XR devices can't install it.
// Declaring the screen features as not required keeps the portrait lock while
// letting every device install the app. (android/ is generated, so this is
// done here, at prebuild, not by editing the manifest by hand.)
const { withAndroidManifest } = require('expo/config-plugins');

const OPTIONAL_FEATURES = ['android.hardware.screen.portrait', 'android.hardware.screen.landscape'];

module.exports = function withOptionalScreenFeatures(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    const features = (manifest['uses-feature'] = manifest['uses-feature'] ?? []);
    for (const name of OPTIONAL_FEATURES) {
      const existing = features.find((f) => f.$?.['android:name'] === name);
      if (existing) existing.$['android:required'] = 'false';
      else features.push({ $: { 'android:name': name, 'android:required': 'false' } });
    }
    return cfg;
  });
};
