// Marks the camera as an optional hardware feature on Android. Without this
// the CAMERA permission makes Google Play require a camera, which would hide
// the app from devices that can only use the gallery fallback.
const { withAndroidManifest } = require('expo/config-plugins');

module.exports = function withCameraFeature(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    const features = manifest['uses-feature'] ?? [];
    for (const name of ['android.hardware.camera', 'android.hardware.camera.autofocus']) {
      if (!features.some((f) => f.$?.['android:name'] === name)) {
        features.push({ $: { 'android:name': name, 'android:required': 'false' } });
      }
    }
    manifest['uses-feature'] = features;
    return cfg;
  });
};
