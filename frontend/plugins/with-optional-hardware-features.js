/**
 * Marks hardware that Android infers from our config as optional, so Google Play does not hide the
 * app from devices without it (tablets, Chromebooks, phones without a location chip):
 * - screen.portrait is implied by orientation: 'portrait'.
 * - location and location.network are implied by ACCESS_COARSE_LOCATION, which only fills in a
 *   coach's area and can be typed instead.
 */
const { withAndroidManifest } = require('expo/config-plugins');

const OPTIONAL_FEATURES = [
  'android.hardware.screen.portrait',
  'android.hardware.location',
  'android.hardware.location.network',
];

module.exports = function withOptionalHardwareFeatures(config) {
  return withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    const features = (manifest['uses-feature'] ??= []);
    for (const name of OPTIONAL_FEATURES) {
      const existing = features.find((feature) => feature.$['android:name'] === name);
      if (existing) existing.$['android:required'] = 'false';
      else features.push({ $: { 'android:name': name, 'android:required': 'false' } });
    }
    return mod;
  });
};
