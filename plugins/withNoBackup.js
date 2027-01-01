// Config plugin: no app data leaves the phone through Android backup (docs/AUDIT.md S3).
// `allowBackup: false` stops cloud and adb backup; since Android 12, phone-to-phone transfer needs
// its own exclude rules. Everything worth keeping is in Firestore already.
const fs = require('fs');
const path = require('path');
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const DOMAINS = ['root', 'file', 'database', 'sharedpref', 'external'];
const excludes = DOMAINS.map((d) => `    <exclude domain="${d}" path="." />`).join('\n');
const RULES = `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
  <cloud-backup>
${excludes}
  </cloud-backup>
  <device-transfer>
${excludes}
  </device-transfer>
</data-extraction-rules>
`;

const withRulesAttribute = (config) =>
  withAndroidManifest(config, (c) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults);
    app.$['android:dataExtractionRules'] = '@xml/no_backup_rules';
    return c;
  });

const withRulesFile = (config) =>
  withDangerousMod(config, [
    'android',
    async (c) => {
      const dir = path.join(c.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'xml');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'no_backup_rules.xml'), RULES);
      return c;
    },
  ]);

module.exports = (config) => withRulesFile(withRulesAttribute(config));
