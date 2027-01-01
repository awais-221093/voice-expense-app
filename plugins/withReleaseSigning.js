// Config plugin: sign release builds with a private keystore (docs/AUDIT.md S1).
// The template signs them with React Native's public debug key, so anyone could build a modified APK
// that installs over the real one. The keystore and passwords live outside the repo, in
// ~/.gradle/gradle.properties (COMMANDS.md §10). Without them the build falls back to the debug key
// and says so, so local builds keep working.
const { withAppBuildGradle } = require('expo/config-plugins');

const SIGNING_CONFIG = `    signingConfigs {
        release {
            if (project.hasProperty('VOICE_EXPENSE_STORE_FILE')) {
                storeFile file(VOICE_EXPENSE_STORE_FILE)
                storePassword VOICE_EXPENSE_STORE_PASSWORD
                keyAlias VOICE_EXPENSE_KEY_ALIAS
                keyPassword VOICE_EXPENSE_KEY_PASSWORD
            } else {
                logger.warn('WARNING: no release keystore configured, signing with the public debug key (COMMANDS.md section 10).')
            }
        }
`;
const RELEASE_LINE = /(\n\s+release \{\n(?:\s*\/\/[^\n]*\n)*\s+signingConfig )signingConfigs\.debug\n/;

/** Exported for testing. */
function addReleaseSigning(gradle) {
  if (gradle.includes('VOICE_EXPENSE_STORE_FILE')) return gradle;
  // Fail the prebuild rather than silently shipping debug-signed APKs if the template changes.
  if (!gradle.includes('    signingConfigs {\n') || !RELEASE_LINE.test(gradle))
    throw new Error('withReleaseSigning: app/build.gradle has changed, update the plugin.');
  return gradle
    .replace('    signingConfigs {\n', SIGNING_CONFIG)
    .replace(
      RELEASE_LINE,
      "$1project.hasProperty('VOICE_EXPENSE_STORE_FILE') ? signingConfigs.release : signingConfigs.debug\n",
    );
}

module.exports = (config) =>
  withAppBuildGradle(config, (c) => {
    c.modResults.contents = addReleaseSigning(c.modResults.contents.replace(/\r\n/g, '\n'));
    return c;
  });
module.exports.addReleaseSigning = addReleaseSigning;
